import type { ParsedAudioChapter, ParsedAudioTags } from './audio-tag-parser.utils';
import { isValidPublicationYear } from './temporal-bounds.utils';

const MAX_TAG_SLICE_BYTES = 16 * 1024 * 1024;
const MAX_CHAPTERS = 2000;
const MAX_COVER_BYTES = 10 * 1024 * 1024;
const MAX_MP4_DEPTH = 10;

const UTF8_DECODER = new TextDecoder('utf-8', { fatal: false });

export interface Mp4Box {
  type: string;
  dataStart: number;
  end: number;
}

/**
 * Walks top-level MP4 boxes via `Blob.slice()` and returns only the `moov` atom bytes
 * so multi-hundred-MB `.m4b` files parse without loading the `mdat` audio stream.
 */
export async function extractMp4MoovBuffer(file: Blob): Promise<ArrayBuffer | null> {
  let offset = 0;
  const limit = file.size;
  let guard = 0;

  while (offset + 8 <= limit && guard < 128) {
    guard++;
    const headBuf = await file.slice(offset, Math.min(limit, offset + 16)).arrayBuffer();
    if (headBuf.byteLength < 8) return null;
    const view = new DataView(headBuf);
    let boxSize = view.getUint32(0, false);
    const type = readFourCC(new Uint8Array(headBuf), 4);
    let headerLen = 8;

    if (boxSize === 1) {
      if (headBuf.byteLength < 16) return null;
      boxSize = view.getUint32(8, false) * 0x100000000 + view.getUint32(12, false);
      headerLen = 16;
    } else if (boxSize === 0) {
      boxSize = limit - offset;
    }

    if (boxSize < headerLen || offset + boxSize > limit) return null;

    if (type === 'moov') {
      if (boxSize > MAX_TAG_SLICE_BYTES) return null;
      return file.slice(offset, offset + boxSize).arrayBuffer();
    }

    offset += boxSize;
  }

  return null;
}

/**
 * Extracts QuickTime text chapter track entries directly from a `Blob` using the `moov` atom's
 * `tref -> chap` reference and `stbl` sample tables, slicing only the tiny text samples from `mdat`.
 */
export async function extractQuickTimeChaptersFromBlob(
  file: Blob,
  moovBuffer: ArrayBuffer
): Promise<ParsedAudioChapter[]> {
  const bytes = new Uint8Array(moovBuffer);
  const view = new DataView(moovBuffer);
  const moov = findChildBox(bytes, view, 0, bytes.byteLength, 'moov');
  const rootStart = moov ? moov.dataStart : 0;
  const rootEnd = moov ? moov.end : bytes.byteLength;

  const tracks = Array.from(iterateBoxes(bytes, view, rootStart, rootEnd)).filter(
    (box) => box.type === 'trak'
  );
  if (tracks.length === 0) return [];

  const chapTrackIds = new Set<number>();
  for (const trak of tracks) {
    const tref = findChildBox(bytes, view, trak.dataStart, trak.end, 'tref');
    if (!tref) continue;
    const chap = findChildBox(bytes, view, tref.dataStart, tref.end, 'chap');
    if (!chap) continue;
    for (let pos = chap.dataStart; pos + 4 <= chap.end; pos += 4) {
      chapTrackIds.add(view.getUint32(pos, false));
    }
  }
  if (chapTrackIds.size === 0) return [];

  for (const trak of tracks) {
    const tkhd = findChildBox(bytes, view, trak.dataStart, trak.end, 'tkhd');
    if (!tkhd) continue;
    const trackId = readTkhdTrackId(bytes, view, tkhd);
    if (!trackId || !chapTrackIds.has(trackId)) continue;

    const chapters = await readTextTrackChapters(file, bytes, view, trak);
    if (chapters.length > 0) return chapters;
  }

  return [];
}

/**
 * Parses MP4/M4B/M4A `moov` atom (`udta/meta/ilst`, Nero `chpl`).
 */
export function parseMp4AudioTags(buffer: ArrayBuffer): ParsedAudioTags {
  const result: ParsedAudioTags = { chapters: [] };
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  const moov = findChildBox(bytes, view, 0, bytes.byteLength, 'moov');
  const rootStart = moov ? moov.dataStart : 0;
  const rootEnd = moov ? moov.end : bytes.byteLength;

  const udta = findChildBox(bytes, view, rootStart, rootEnd, 'udta');
  if (udta) {
    const chpl = findChildBox(bytes, view, udta.dataStart, udta.end, 'chpl');
    if (chpl) {
      result.chapters = parseNeroChpl(bytes, view, chpl.dataStart, chpl.end);
    }

    const meta = findChildBox(bytes, view, udta.dataStart, udta.end, 'meta');
    if (meta && meta.dataStart + 4 <= meta.end) {
      const ilst = findChildBox(bytes, view, meta.dataStart + 4, meta.end, 'ilst');
      if (ilst) parseMp4Ilst(bytes, view, ilst.dataStart, ilst.end, result);
    }
  }

  if (!result.title && !result.artist && !result.album && !result.coverBlob) {
    const metaDirect = findChildBox(bytes, view, rootStart, rootEnd, 'meta');
    if (metaDirect && metaDirect.dataStart + 4 <= metaDirect.end) {
      const ilst = findChildBox(bytes, view, metaDirect.dataStart + 4, metaDirect.end, 'ilst');
      if (ilst) parseMp4Ilst(bytes, view, ilst.dataStart, ilst.end, result);
    }
  }

  result.chapters = sortAndFinalizeChapters(result.chapters);
  return result;
}

function parseMp4Ilst(
  bytes: Uint8Array,
  view: DataView,
  start: number,
  end: number,
  result: ParsedAudioTags,
  depth = 0
): void {
  if (depth > MAX_MP4_DEPTH) return;
  for (const item of iterateBoxes(bytes, view, start, end)) {
    const dataBox = findChildBox(bytes, view, item.dataStart, item.end, 'data');
    if (!dataBox || dataBox.dataStart + 8 > dataBox.end) continue;

    const typeIndicator = view.getUint32(dataBox.dataStart, false);
    const payloadStart = dataBox.dataStart + 8;
    const payloadEnd = dataBox.end;

    if (item.type === 'covr' && !result.coverBlob) {
      const size = payloadEnd - payloadStart;
      if (size > 0 && size <= MAX_COVER_BYTES) {
        const mime =
          typeIndicator === 14
            ? 'image/png'
            : typeIndicator === 13
              ? 'image/jpeg'
              : detectImageMime(bytes.subarray(payloadStart, payloadEnd));
        if (mime) {
          result.coverBlob = new Blob([bytes.slice(payloadStart, payloadEnd)], { type: mime });
        }
      }
      continue;
    }

    if (typeIndicator !== 1) continue;
    const text = cleanText(UTF8_DECODER.decode(bytes.subarray(payloadStart, payloadEnd)));
    if (!text) continue;

    if (item.type === '\u00a9nam' && !result.title) result.title = text;
    else if (item.type === '\u00a9ART' && !result.artist) result.artist = text;
    else if (item.type === 'aART' && !result.albumArtist) result.albumArtist = text;
    else if (item.type === '\u00a9alb' && !result.album) result.album = text;
    else if (item.type === '\u00a9day') {
      const year = parseYear(text);
      if (year !== undefined) result.publicationYear = year;
    }
  }
}

function parseNeroChpl(
  bytes: Uint8Array,
  view: DataView,
  start: number,
  end: number
): ParsedAudioChapter[] {
  if (start + 5 > end) return [];
  const version = bytes[start];
  let offset = version === 1 ? start + 8 : start + 4;
  if (offset + 1 > end) return [];

  const count = Math.min(bytes[offset], MAX_CHAPTERS);
  offset += 1;
  const chapters: ParsedAudioChapter[] = [];

  for (let i = 0; i < count; i++) {
    if (offset + 9 > end) break;
    const start100ns =
      view.getUint32(offset, false) * 0x100000000 + view.getUint32(offset + 4, false);
    const titleLen = bytes[offset + 8];
    offset += 9;
    if (offset + titleLen > end) break;
    const title = cleanText(UTF8_DECODER.decode(bytes.subarray(offset, offset + titleLen)));
    offset += titleLen;
    chapters.push({
      title: title || `Chapter ${i + 1}`,
      startSeconds: Math.round((start100ns / 10_000_000) * 100) / 100,
    });
  }

  return chapters;
}

async function readTextTrackChapters(
  file: Blob,
  bytes: Uint8Array,
  view: DataView,
  trak: Mp4Box
): Promise<ParsedAudioChapter[]> {
  const mdia = findChildBox(bytes, view, trak.dataStart, trak.end, 'mdia');
  if (!mdia) return [];

  const hdlr = findChildBox(bytes, view, mdia.dataStart, mdia.end, 'hdlr');
  if (!hdlr || hdlr.dataStart + 12 > hdlr.end) return [];
  const handlerType = readFourCC(bytes, hdlr.dataStart + 8);
  if (handlerType !== 'text' && handlerType !== 'sbtl') return [];

  const mdhd = findChildBox(bytes, view, mdia.dataStart, mdia.end, 'mdhd');
  const minf = findChildBox(bytes, view, mdia.dataStart, mdia.end, 'minf');
  if (!mdhd || !minf) return [];

  const timescale = readMdhdTimescale(bytes, view, mdhd);
  if (!timescale || timescale <= 0) return [];

  const stbl = findChildBox(bytes, view, minf.dataStart, minf.end, 'stbl');
  if (!stbl) return [];

  const stts = findChildBox(bytes, view, stbl.dataStart, stbl.end, 'stts');
  const stsz = findChildBox(bytes, view, stbl.dataStart, stbl.end, 'stsz');
  const stco = findChildBox(bytes, view, stbl.dataStart, stbl.end, 'stco');
  const co64 = findChildBox(bytes, view, stbl.dataStart, stbl.end, 'co64');
  if (!stts || !stsz || (!stco && !co64)) return [];

  const durations = readSttsDurations(view, stts);
  const sampleSizes = readStszSizes(view, stsz);
  const chunkOffsets = stco ? readStcoOffsets(view, stco) : readCo64Offsets(view, co64!);
  const count = Math.min(durations.length, sampleSizes.length, chunkOffsets.length, MAX_CHAPTERS);

  const chapters: ParsedAudioChapter[] = [];
  let cursorTicks = 0;

  for (let i = 0; i < count; i++) {
    const startSeconds = Math.round((cursorTicks / timescale) * 100) / 100;
    cursorTicks += durations[i];
    const endSeconds = Math.round((cursorTicks / timescale) * 100) / 100;
    const offset = chunkOffsets[i];
    const size = sampleSizes[i];
    let title = `Chapter ${i + 1}`;

    if (size >= 2 && size <= 1024 && offset + size <= file.size) {
      const sampleBuf = await file.slice(offset, offset + size).arrayBuffer();
      const sampleView = new DataView(sampleBuf);
      const textLen = sampleView.getUint16(0, false);
      if (textLen > 0 && 2 + textLen <= sampleBuf.byteLength) {
        const decoded = cleanText(UTF8_DECODER.decode(new Uint8Array(sampleBuf, 2, textLen)));
        if (decoded) title = decoded;
      }
    }

    chapters.push({
      title,
      startSeconds,
      ...(endSeconds > startSeconds ? { endSeconds } : {}),
    });
  }

  return sortAndFinalizeChapters(chapters);
}

function readTkhdTrackId(bytes: Uint8Array, view: DataView, tkhd: Mp4Box): number | null {
  if (tkhd.dataStart >= tkhd.end) return null;
  const version = bytes[tkhd.dataStart];
  const offset = version === 1 ? tkhd.dataStart + 20 : tkhd.dataStart + 12;
  return offset + 4 <= tkhd.end ? view.getUint32(offset, false) : null;
}

function readMdhdTimescale(bytes: Uint8Array, view: DataView, mdhd: Mp4Box): number | null {
  if (mdhd.dataStart >= mdhd.end) return null;
  const version = bytes[mdhd.dataStart];
  const offset = version === 1 ? mdhd.dataStart + 20 : mdhd.dataStart + 12;
  return offset + 4 <= mdhd.end ? view.getUint32(offset, false) : null;
}

function readSttsDurations(view: DataView, stts: Mp4Box): number[] {
  if (stts.dataStart + 8 > stts.end) return [];
  const entryCount = Math.min(view.getUint32(stts.dataStart + 4, false), MAX_CHAPTERS);
  const result: number[] = [];
  let pos = stts.dataStart + 8;
  for (let i = 0; i < entryCount && result.length < MAX_CHAPTERS; i++) {
    if (pos + 8 > stts.end) break;
    const sampleCount = view.getUint32(pos, false);
    const delta = view.getUint32(pos + 4, false);
    pos += 8;
    for (let j = 0; j < sampleCount && result.length < MAX_CHAPTERS; j++) {
      result.push(delta);
    }
  }
  return result;
}

function readStszSizes(view: DataView, stsz: Mp4Box): number[] {
  if (stsz.dataStart + 12 > stsz.end) return [];
  const fixedSize = view.getUint32(stsz.dataStart + 4, false);
  const sampleCount = Math.min(view.getUint32(stsz.dataStart + 8, false), MAX_CHAPTERS);
  const result: number[] = [];
  if (fixedSize > 0) {
    for (let i = 0; i < sampleCount; i++) result.push(fixedSize);
    return result;
  }
  let pos = stsz.dataStart + 12;
  for (let i = 0; i < sampleCount; i++) {
    if (pos + 4 > stsz.end) break;
    result.push(view.getUint32(pos, false));
    pos += 4;
  }
  return result;
}

function readStcoOffsets(view: DataView, stco: Mp4Box): number[] {
  if (stco.dataStart + 8 > stco.end) return [];
  const count = Math.min(view.getUint32(stco.dataStart + 4, false), MAX_CHAPTERS);
  const result: number[] = [];
  let pos = stco.dataStart + 8;
  for (let i = 0; i < count; i++) {
    if (pos + 4 > stco.end) break;
    result.push(view.getUint32(pos, false));
    pos += 4;
  }
  return result;
}

function readCo64Offsets(view: DataView, co64: Mp4Box): number[] {
  if (co64.dataStart + 8 > co64.end) return [];
  const count = Math.min(view.getUint32(co64.dataStart + 4, false), MAX_CHAPTERS);
  const result: number[] = [];
  let pos = co64.dataStart + 8;
  for (let i = 0; i < count; i++) {
    if (pos + 8 > co64.end) break;
    result.push(view.getUint32(pos, false) * 0x100000000 + view.getUint32(pos + 4, false));
    pos += 8;
  }
  return result;
}

function* iterateBoxes(
  bytes: Uint8Array,
  view: DataView,
  start: number,
  end: number
): Generator<Mp4Box> {
  let offset = start;
  while (offset + 8 <= end) {
    let size = view.getUint32(offset, false);
    const type = readFourCC(bytes, offset + 4);
    let headerLen = 8;
    if (size === 1) {
      if (offset + 16 > end) return;
      size = view.getUint32(offset + 8, false) * 0x100000000 + view.getUint32(offset + 12, false);
      headerLen = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < headerLen || offset + size > end) return;
    yield { type, dataStart: offset + headerLen, end: offset + size };
    offset += size;
  }
}

function findChildBox(
  bytes: Uint8Array,
  view: DataView,
  start: number,
  end: number,
  targetType: string
): Mp4Box | null {
  for (const box of iterateBoxes(bytes, view, start, end)) {
    if (box.type === targetType) return box;
  }
  return null;
}

export function sortAndFinalizeChapters(chapters: ParsedAudioChapter[]): ParsedAudioChapter[] {
  if (chapters.length === 0) return [];
  const sorted = [...chapters].sort((a, b) => a.startSeconds - b.startSeconds);
  return sorted.map((chapter, index) => {
    const next = sorted[index + 1];
    const endSeconds =
      chapter.endSeconds !== undefined
        ? chapter.endSeconds
        : next && next.startSeconds > chapter.startSeconds
          ? next.startSeconds
          : undefined;
    return {
      title: chapter.title,
      startSeconds: chapter.startSeconds,
      ...(endSeconds !== undefined ? { endSeconds } : {}),
    };
  });
}

export function readFourCC(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3]
  );
}

export function detectImageMime(data: Uint8Array): string | null {
  if (data.byteLength < 4) return null;
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) {
    return 'image/png';
  }
  if (
    data.byteLength >= 12 &&
    data[0] === 0x52 &&
    data[1] === 0x49 &&
    data[2] === 0x46 &&
    data[3] === 0x46 &&
    data[8] === 0x57 &&
    data[9] === 0x45 &&
    data[10] === 0x42 &&
    data[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function cleanText(raw: string): string {
  return raw.replace(/\0/g, '').trim();
}

export function parseYear(raw?: string): number | undefined {
  if (!raw) return undefined;
  const match = raw.match(/\b(\d{4})\b/);
  if (!match) return undefined;
  const year = Number.parseInt(match[1], 10);
  return isValidPublicationYear(year) ? year : undefined;
}
