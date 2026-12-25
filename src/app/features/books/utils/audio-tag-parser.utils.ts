import { AudiobookFormat } from '@domain/books/models/audiobook.model';
import {
  cleanText,
  detectImageMime,
  extractMp4MoovBuffer,
  extractQuickTimeChaptersFromBlob,
  parseMp4AudioTags,
  parseYear,
  readFourCC,
  sortAndFinalizeChapters,
} from './audio-mp4-parser.utils';

export { extractMp4MoovBuffer, extractQuickTimeChaptersFromBlob, parseMp4AudioTags };

export interface ParsedAudioChapter {
  title: string;
  startSeconds: number;
  endSeconds?: number;
}

export interface ParsedAudioTags {
  title?: string;
  artist?: string;
  albumArtist?: string;
  album?: string;
  publicationYear?: number;
  coverBlob?: Blob;
  chapters: ParsedAudioChapter[];
}

export type AudioParserErrorCode = 'UNSUPPORTED_FORMAT';

export class AudioFormatError extends Error {
  readonly code: AudioParserErrorCode;

  constructor(code: AudioParserErrorCode, message: string) {
    super(message);
    this.name = 'AudioFormatError';
    this.code = code;
  }
}

const MAX_TAG_SLICE_BYTES = 16 * 1024 * 1024;
const MAX_CHAPTERS = 2000;
const MAX_COVER_BYTES = 10 * 1024 * 1024;

const AUDIO_EXTENSION_MAP: ReadonlyArray<readonly [string, AudiobookFormat]> = [
  ['.mp3', 'mp3'],
  ['.m4b', 'm4b'],
  ['.m4a', 'm4a'],
  ['.ogg', 'ogg'],
  ['.oga', 'ogg'],
  ['.opus', 'opus'],
  ['.wav', 'wav'],
  ['.flac', 'flac'],
];

const AUDIO_MIME_MAP: Readonly<Record<string, AudiobookFormat>> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/x-m4b': 'm4b',
  'audio/m4b': 'm4b',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a',
  'audio/aac': 'm4a',
  'audio/ogg': 'ogg',
  'application/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
};

const UTF8_DECODER = new TextDecoder('utf-8', { fatal: false });
const LATIN1_DECODER = new TextDecoder('iso-8859-1', { fatal: false });

/**
 * Detects canonical audiobook format from filename extension or MIME type.
 */
export function detectAudioFormat(file: Pick<File, 'name' | 'type'> | string): AudiobookFormat {
  const fileName = (typeof file === 'string' ? file : file.name).trim().toLowerCase();
  const mimeType = typeof file === 'string' ? '' : (file.type ?? '').trim().toLowerCase();

  for (const [ext, format] of AUDIO_EXTENSION_MAP) {
    if (fileName.endsWith(ext)) {
      return format;
    }
  }

  if (mimeType && AUDIO_MIME_MAP[mimeType]) {
    return AUDIO_MIME_MAP[mimeType];
  }

  throw new AudioFormatError(
    'UNSUPPORTED_FORMAT',
    `Unsupported audio format for "${typeof file === 'string' ? file : file.name}".`
  );
}

/**
 * Slices only the ID3v2 header + tag body from a `Blob` (capped to avoid large reads).
 */
export async function extractId3v2Buffer(file: Blob): Promise<ArrayBuffer | null> {
  if (file.size < 10) return null;
  const header = await file.slice(0, 10).arrayBuffer();
  const bytes = new Uint8Array(header);
  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return null;
  const tagSize = readSynchsafe32(bytes, 6);
  const totalSize = Math.min(file.size, 10 + tagSize, MAX_TAG_SLICE_BYTES);
  if (totalSize <= 10) return null;
  return file.slice(0, totalSize).arrayBuffer();
}

/**
 * Parses ID3v2.3 / ID3v2.4 metadata frames (`TIT2`, `TPE1`, `TPE2`, `TALB`, `TYER`/`TDRC`, `APIC`, `CHAP`).
 */
export function parseId3v2Tags(buffer: ArrayBuffer): ParsedAudioTags {
  const result: ParsedAudioTags = { chapters: [] };
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) {
    return result;
  }

  const version = bytes[3];
  if (version !== 3 && version !== 4) return result;
  const flags = bytes[5];
  const tagSize = readSynchsafe32(bytes, 6);
  const tagEnd = Math.min(bytes.byteLength, 10 + tagSize);

  let offset = 10;
  if ((flags & 0x40) !== 0) {
    if (offset + 4 > tagEnd) return result;
    const extSize =
      version === 4 ? readSynchsafe32(bytes, offset) : readUint32BE(bytes, offset) + 4;
    offset += Math.max(4, extSize);
  }

  const view = new DataView(buffer);
  while (offset + 10 <= tagEnd) {
    if (bytes[offset] === 0) break;
    const frameId = readFourCC(bytes, offset);
    const frameSize =
      version === 4 ? readSynchsafe32(bytes, offset + 4) : view.getUint32(offset + 4, false);
    if (frameSize <= 0 || offset + 10 + frameSize > tagEnd) break;

    const frameStart = offset + 10;
    const frameEnd = frameStart + frameSize;
    offset = frameEnd;

    if (frameId === 'TIT2') {
      const v = decodeId3TextFrame(bytes, frameStart, frameEnd);
      if (v && !result.title) result.title = v;
    } else if (frameId === 'TPE1') {
      const v = decodeId3TextFrame(bytes, frameStart, frameEnd);
      if (v && !result.artist) result.artist = v;
    } else if (frameId === 'TPE2') {
      const v = decodeId3TextFrame(bytes, frameStart, frameEnd);
      if (v && !result.albumArtist) result.albumArtist = v;
    } else if (frameId === 'TALB') {
      const v = decodeId3TextFrame(bytes, frameStart, frameEnd);
      if (v && !result.album) result.album = v;
    } else if (frameId === 'TYER' || frameId === 'TDRC') {
      const year = parseYear(decodeId3TextFrame(bytes, frameStart, frameEnd));
      if (year !== undefined) result.publicationYear = year;
    } else if (frameId === 'APIC' && !result.coverBlob) {
      const cover = parseApicFrame(bytes, frameStart, frameEnd);
      if (cover) result.coverBlob = cover;
    } else if (frameId === 'CHAP' && result.chapters.length < MAX_CHAPTERS) {
      const chapter = parseChapFrame(bytes, view, version, frameStart, frameEnd);
      if (chapter) result.chapters.push(chapter);
    }
  }

  result.chapters = sortAndFinalizeChapters(result.chapters);
  return result;
}

/**
 * Probes audio duration using `HTMLAudioElement` (`loadedmetadata`) with safe timeout & cleanup.
 */
export function probeAudioDuration(file: Blob, timeoutMs = 4000): Promise<number> {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return Promise.resolve(0);
  }

  return new Promise<number>((resolve) => {
    let settled = false;
    let objectUrl: string | null = null;
    let audio: HTMLAudioElement | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const cleanup = (value: number) => {
      if (settled) return;
      settled = true;
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      if (audio) {
        audio.removeEventListener('loadedmetadata', onLoaded);
        audio.removeEventListener('error', onError);
        audio.src = '';
        audio = null;
      }
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
      }
      resolve(Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 0);
    };

    const onLoaded = () => cleanup(audio?.duration ?? 0);
    const onError = () => cleanup(0);

    try {
      objectUrl = URL.createObjectURL(file);
      audio = document.createElement('audio');
      audio.preload = 'metadata';
      audio.addEventListener('loadedmetadata', onLoaded, { once: true });
      audio.addEventListener('error', onError, { once: true });
      timerId = setTimeout(() => cleanup(0), timeoutMs);
      audio.src = objectUrl;
    } catch {
      cleanup(0);
    }
  });
}

function parseApicFrame(bytes: Uint8Array, start: number, end: number): Blob | null {
  if (start + 4 > end) return null;
  const encoding = bytes[start];
  let offset = start + 1;
  const mimeEnd = findNullByte(bytes, offset, end);
  if (mimeEnd < 0) return null;
  const rawMime = LATIN1_DECODER.decode(bytes.subarray(offset, mimeEnd)).trim().toLowerCase();
  offset = mimeEnd + 2;
  if (offset >= end) return null;

  const descEnd = findTextTerminator(bytes, offset, end, encoding);
  offset = descEnd < 0 ? offset : descEnd;
  const imgSize = end - offset;
  if (imgSize <= 0 || imgSize > MAX_COVER_BYTES) return null;

  const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const allowed =
    normalizedMime === 'image/jpeg' ||
    normalizedMime === 'image/png' ||
    normalizedMime === 'image/webp' ||
    normalizedMime === 'image/avif'
      ? normalizedMime
      : detectImageMime(bytes.subarray(offset, end));

  if (!allowed) return null;
  return new Blob([bytes.slice(offset, end)], { type: allowed });
}

function parseChapFrame(
  bytes: Uint8Array,
  view: DataView,
  version: number,
  start: number,
  end: number
): ParsedAudioChapter | null {
  const idEnd = findNullByte(bytes, start, end);
  if (idEnd < 0 || idEnd + 17 > end) return null;

  const startMs = view.getUint32(idEnd + 1, false);
  const endMs = view.getUint32(idEnd + 5, false);
  let subOffset = idEnd + 17;
  let title: string | undefined;

  while (subOffset + 10 <= end) {
    if (bytes[subOffset] === 0) break;
    const subId = readFourCC(bytes, subOffset);
    const subSize =
      version === 4 ? readSynchsafe32(bytes, subOffset + 4) : view.getUint32(subOffset + 4, false);
    if (subSize <= 0 || subOffset + 10 + subSize > end) break;
    if (subId === 'TIT2') {
      title = decodeId3TextFrame(bytes, subOffset + 10, subOffset + 10 + subSize);
      break;
    }
    subOffset += 10 + subSize;
  }

  const startSeconds = Math.round((startMs / 1000) * 100) / 100;
  const endSeconds = endMs > startMs ? Math.round((endMs / 1000) * 100) / 100 : undefined;

  return {
    title: title || 'Chapter',
    startSeconds,
    ...(endSeconds !== undefined ? { endSeconds } : {}),
  };
}

function decodeId3TextFrame(bytes: Uint8Array, start: number, end: number): string | undefined {
  if (start >= end) return undefined;
  const encoding = bytes[start];
  const data = bytes.subarray(start + 1, end);
  let decoded = '';

  if (encoding === 0) {
    decoded = LATIN1_DECODER.decode(data);
  } else if (encoding === 3) {
    decoded = UTF8_DECODER.decode(data);
  } else if (encoding === 1 && data.byteLength >= 2) {
    const isLe = data[0] === 0xff && data[1] === 0xfe;
    const isBe = data[0] === 0xfe && data[1] === 0xff;
    const body = isLe || isBe ? data.subarray(2) : data;
    decoded = new TextDecoder(isBe ? 'utf-16be' : 'utf-16le', { fatal: false }).decode(body);
  } else if (encoding === 2) {
    decoded = new TextDecoder('utf-16be', { fatal: false }).decode(data);
  }

  return cleanText(decoded) || undefined;
}

function readSynchsafe32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  );
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function findNullByte(bytes: Uint8Array, start: number, end: number): number {
  for (let i = start; i < end; i++) {
    if (bytes[i] === 0) return i;
  }
  return -1;
}

function findTextTerminator(
  bytes: Uint8Array,
  start: number,
  end: number,
  encoding: number
): number {
  if (encoding === 1 || encoding === 2) {
    for (let i = start; i + 1 < end; i += 2) {
      if (bytes[i] === 0 && bytes[i + 1] === 0) return i + 2;
    }
    return -1;
  }
  const pos = findNullByte(bytes, start, end);
  return pos >= 0 ? pos + 1 : -1;
}
