import { detectImageMime, cleanText, parseYear } from './audio-mp4-text.utils';
import type { ParsedAudioChapter, ParsedAudioTags } from './audio-tag-parser.utils';
const MAX_COVER_BYTES = 10 * 1024 * 1024;
const MAX_MP4_DEPTH = 10;
const UTF8_DECODER = new TextDecoder('utf-8', { fatal: false });
const MAX_CHAPTERS = 2000;

export interface Mp4Box {
  type: string;
  dataStart: number;
  end: number;
}

export function readTkhdTrackId(bytes: Uint8Array, view: DataView, tkhd: Mp4Box): number | null {
  if (tkhd.dataStart >= tkhd.end) return null;
  const version = bytes[tkhd.dataStart];
  const offset = version === 1 ? tkhd.dataStart + 20 : tkhd.dataStart + 12;
  return offset + 4 <= tkhd.end ? view.getUint32(offset, false) : null;
}

export function readMdhdTimescale(bytes: Uint8Array, view: DataView, mdhd: Mp4Box): number | null {
  if (mdhd.dataStart >= mdhd.end) return null;
  const version = bytes[mdhd.dataStart];
  const offset = version === 1 ? mdhd.dataStart + 20 : mdhd.dataStart + 12;
  return offset + 4 <= mdhd.end ? view.getUint32(offset, false) : null;
}

export function readSttsDurations(view: DataView, stts: Mp4Box): number[] {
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

export function readStszSizes(view: DataView, stsz: Mp4Box): number[] {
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

export function readStcoOffsets(view: DataView, stco: Mp4Box): number[] {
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

export function readCo64Offsets(view: DataView, co64: Mp4Box): number[] {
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

export function* iterateBoxes(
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

export function findChildBox(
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

export function readFourCC(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3]
  );
}

export function parseMp4Ilst(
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

export function parseNeroChpl(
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
