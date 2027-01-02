import { parseMp4Ilst, parseNeroChpl } from './audio-mp4-atoms.utils';
import { cleanText } from './audio-mp4-text.utils';
export { detectImageMime, cleanText, parseYear } from './audio-mp4-text.utils';
import {
  readTkhdTrackId,
  readMdhdTimescale,
  readSttsDurations,
  readStszSizes,
  readStcoOffsets,
  readCo64Offsets,
  iterateBoxes,
  findChildBox,
  readFourCC,
} from './audio-mp4-atoms.utils';
import type { Mp4Box } from './audio-mp4-atoms.utils';
export { readFourCC } from './audio-mp4-atoms.utils';
export type { Mp4Box } from './audio-mp4-atoms.utils';
import type { ParsedAudioChapter, ParsedAudioTags } from './audio-tag-parser.utils';

const MAX_TAG_SLICE_BYTES = 16 * 1024 * 1024;
const MAX_CHAPTERS = 2000;

const UTF8_DECODER = new TextDecoder('utf-8', { fatal: false });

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
