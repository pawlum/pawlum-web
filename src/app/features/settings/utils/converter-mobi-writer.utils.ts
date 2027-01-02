import { ConvertedDocument, EbookConversionOptions } from '../models/ebook-converter.model';
import { stripHtmlToPlainText } from './converter-parsers.utils';
import { escapeConverterHtml as escapeHtml } from './converter-text.utils';

const UTF8_ENCODER = new TextEncoder();

const PALMDB_HEADER_SIZE = 78;
const RECORD_INFO_SIZE = 8;
const PALMDOC_HEADER_SIZE = 16;
const MOBI_HEADER_SIZE = 232;
const MOBI_RECORD_SIZE = 4096;
const MOBI_COMPRESSION_NONE = 1;
const MOBI_ENCODING_UTF8 = 65001;
const MOBI_VERSION_6 = 6;
const MOBI_TYPE_BOOK = 2;
const MOBI_EXTH_FLAG = 0x40;
const MOBI_UNUSED_OFFSET = 0xffffffff;
const EXTH_AUTHOR = 100;
const EXTH_UPDATED_TITLE = 503;
const EXTH_LANGUAGE = 524;

const PALM_LOCALE_MAP: Readonly<Record<string, number>> = {
  es: 0x040a,
  en: 0x0409,
  fr: 0x040c,
  de: 0x0407,
  it: 0x0410,
  pt: 0x0416,
  ca: 0x0403,
  gl: 0x0456,
  eu: 0x042d,
};

function resolveTitle(doc: ConvertedDocument, options?: EbookConversionOptions): string {
  return options?.title?.trim() || doc.title.trim() || 'Untitled Book';
}

function resolveAuthor(
  doc: ConvertedDocument,
  options?: EbookConversionOptions
): string | undefined {
  const candidate = options?.author?.trim() || doc.author?.trim();
  return candidate || undefined;
}

function writeAscii(target: Uint8Array, offset: number, text: string, maxLength?: number): void {
  const limit = maxLength !== undefined ? Math.min(text.length, maxLength) : text.length;
  for (let i = 0; i < limit; i++) {
    const code = text.charCodeAt(i);
    target[offset + i] = code >= 0x20 && code <= 0x7e ? code : 0x5f;
  }
}

function resolvePalmLocale(language: string): number {
  const base = language.trim().toLowerCase().split(/[-_]/)[0] || 'es';
  return PALM_LOCALE_MAP[base] ?? 0x0409;
}

function extractParagraphs(plainText: string, html: string): string[] {
  const source = (plainText || stripHtmlToPlainText(html)).replace(/\r\n?/g, '\n').trim();
  if (!source) {
    return [];
  }
  return source
    .split(/\n{2,}/)
    .map((block) => block.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function buildMobiHtmlBody(doc: ConvertedDocument, title: string, author?: string): string {
  const parts: string[] = [
    `<html><head><title>${escapeHtml(title)}</title></head><body>`,
    `<h1>${escapeHtml(title)}</h1>`,
  ];
  if (author) {
    parts.push(`<p><em>${escapeHtml(author)}</em></p>`);
  }

  const sections =
    doc.sections.length > 0
      ? doc.sections
      : [
          {
            id: 'section-1',
            title,
            level: 1,
            html: '',
            plainText: doc.description || '',
          },
        ];

  sections.forEach((sec, idx) => {
    if (idx > 0) {
      parts.push('<mbp:pagebreak/>');
    }
    const secTitle = sec.title.trim();
    const rawParagraphs = extractParagraphs(sec.plainText, sec.html);
    const bodyParagraphs =
      secTitle && rawParagraphs.length > 0 && rawParagraphs[0] === secTitle
        ? rawParagraphs.slice(1)
        : rawParagraphs;

    if (secTitle && secTitle !== title) {
      parts.push(`<h2>${escapeHtml(secTitle)}</h2>`);
    }
    for (const para of bodyParagraphs) {
      parts.push(`<p>${escapeHtml(para)}</p>`);
    }
  });

  parts.push('</body></html>');
  return parts.join('');
}

/**
 * Splits UTF-8 bytes into chunks `<= maxChunkBytes` strictly along UTF-8 character boundaries
 * so no multibyte sequence is ever cut between PalmDOC records.
 */
function splitUtf8IntoRecords(utf8Bytes: Uint8Array, maxChunkBytes: number): Uint8Array[] {
  if (utf8Bytes.byteLength === 0) {
    return [new Uint8Array(0)];
  }
  const records: Uint8Array[] = [];
  let offset = 0;

  while (offset < utf8Bytes.byteLength) {
    let end = Math.min(offset + maxChunkBytes, utf8Bytes.byteLength);
    if (end < utf8Bytes.byteLength) {
      // Back up while pointing at a UTF-8 continuation byte (10xxxxxx)
      while (end > offset && (utf8Bytes[end] & 0xc0) === 0x80) {
        end--;
      }
      if (end === offset) {
        end = Math.min(offset + maxChunkBytes, utf8Bytes.byteLength);
      }
    }
    records.push(utf8Bytes.subarray(offset, end));
    offset = end;
  }

  return records;
}

function buildExthRecord(type: number, value: string): Uint8Array {
  const valueBytes = UTF8_ENCODER.encode(value);
  const recordLength = 8 + valueBytes.byteLength;
  const buf = new Uint8Array(recordLength);
  const view = new DataView(buf.buffer);
  view.setUint32(0, type, false);
  view.setUint32(4, recordLength, false);
  buf.set(valueBytes, 8);
  return buf;
}

function buildExthHeader(title: string, language: string, author?: string): Uint8Array {
  const exthRecords: Uint8Array[] = [];
  if (author) {
    exthRecords.push(buildExthRecord(EXTH_AUTHOR, author));
  }
  exthRecords.push(buildExthRecord(EXTH_UPDATED_TITLE, title));
  if (language) {
    exthRecords.push(buildExthRecord(EXTH_LANGUAGE, language));
  }

  const rawLength = 12 + exthRecords.reduce((sum, rec) => sum + rec.byteLength, 0);
  const padBytes = (4 - (rawLength % 4)) % 4;
  const totalLength = rawLength + padBytes;

  const exth = new Uint8Array(totalLength);
  const view = new DataView(exth.buffer);
  writeAscii(exth, 0, 'EXTH');
  view.setUint32(4, totalLength, false);
  view.setUint32(8, exthRecords.length, false);

  let cursor = 12;
  for (const rec of exthRecords) {
    exth.set(rec, cursor);
    cursor += rec.byteLength;
  }
  return exth;
}

function buildFlisRecord(): Uint8Array {
  const flis = new Uint8Array(36);
  const view = new DataView(flis.buffer);
  writeAscii(flis, 0, 'FLIS');
  view.setUint32(4, 8, false);
  view.setUint16(8, 65, false);
  view.setUint16(10, 0, false);
  view.setUint32(12, 0, false);
  view.setUint32(16, MOBI_UNUSED_OFFSET, false);
  view.setUint16(20, 1, false);
  view.setUint16(22, 3, false);
  view.setUint32(24, 3, false);
  view.setUint32(28, 1, false);
  view.setUint32(32, MOBI_UNUSED_OFFSET, false);
  return flis;
}

function buildFcisRecord(textLength: number): Uint8Array {
  const fcis = new Uint8Array(44);
  const view = new DataView(fcis.buffer);
  writeAscii(fcis, 0, 'FCIS');
  view.setUint32(4, 20, false);
  view.setUint32(8, 16, false);
  view.setUint32(12, 1, false);
  view.setUint32(16, 0, false);
  view.setUint32(20, textLength, false);
  view.setUint32(24, 0, false);
  view.setUint32(28, 32, false);
  view.setUint32(32, 8, false);
  view.setUint16(36, 1, false);
  view.setUint16(38, 1, false);
  view.setUint32(40, 0, false);
  return fcis;
}

function buildRecord0(
  title: string,
  language: string,
  textLength: number,
  textRecordCount: number,
  author?: string
): Uint8Array {
  const exth = buildExthHeader(title, language, author);
  const fullNameBytes = UTF8_ENCODER.encode(title);
  const fullNameOffset = PALMDOC_HEADER_SIZE + MOBI_HEADER_SIZE + exth.byteLength;
  const rawRecord0Len = fullNameOffset + fullNameBytes.byteLength + 2;
  const record0Len = rawRecord0Len + ((4 - (rawRecord0Len % 4)) % 4);

  const record0 = new Uint8Array(record0Len);
  const view = new DataView(record0.buffer);

  // PalmDOC header (16 bytes)
  view.setUint16(0, MOBI_COMPRESSION_NONE, false);
  view.setUint16(2, 0, false);
  view.setUint32(4, textLength, false);
  view.setUint16(8, textRecordCount, false);
  view.setUint16(10, MOBI_RECORD_SIZE, false);
  view.setUint16(12, 0, false); // DRM-free (encryption type = 0)
  view.setUint16(14, 0, false);

  // MOBI header (232 bytes, starting at offset 16)
  const m = PALMDOC_HEADER_SIZE;
  const firstNonBookIndex = 1 + textRecordCount;
  const flisIndex = firstNonBookIndex;
  const fcisIndex = flisIndex + 1;
  const uniqueId = Math.max(1, (Math.floor(Date.now() / 1000) ^ textLength) >>> 0);

  writeAscii(record0, m, 'MOBI');
  view.setUint32(m + 4, MOBI_HEADER_SIZE, false);
  view.setUint32(m + 8, MOBI_TYPE_BOOK, false);
  view.setUint32(m + 12, MOBI_ENCODING_UTF8, false);
  view.setUint32(m + 16, uniqueId, false);
  view.setUint32(m + 20, MOBI_VERSION_6, false);
  for (let i = 24; i < 64; i += 4) {
    view.setUint32(m + i, MOBI_UNUSED_OFFSET, false);
  }
  view.setUint32(m + 64, firstNonBookIndex, false);
  view.setUint32(m + 68, fullNameOffset, false);
  view.setUint32(m + 72, fullNameBytes.byteLength, false);
  view.setUint32(m + 76, resolvePalmLocale(language), false);
  view.setUint32(m + 80, 0, false);
  view.setUint32(m + 84, 0, false);
  view.setUint32(m + 88, MOBI_VERSION_6, false);
  view.setUint32(m + 92, MOBI_UNUSED_OFFSET, false);
  view.setUint32(m + 112, MOBI_EXTH_FLAG, false);
  view.setUint32(m + 148, MOBI_UNUSED_OFFSET, false);
  view.setUint32(m + 152, MOBI_UNUSED_OFFSET, false);
  view.setUint16(m + 172, 1, false);
  view.setUint16(m + 174, textRecordCount, false);
  view.setUint32(m + 176, 1, false);
  view.setUint32(m + 180, fcisIndex, false);
  view.setUint32(m + 184, 1, false);
  view.setUint32(m + 188, flisIndex, false);
  view.setUint32(m + 192, 1, false);
  view.setUint32(m + 204, MOBI_UNUSED_OFFSET, false);
  view.setUint32(m + 208, 0, false);
  view.setUint32(m + 212, MOBI_UNUSED_OFFSET, false);
  view.setUint32(m + 216, 0, false);
  view.setUint32(m + 220, MOBI_UNUSED_OFFSET, false);

  record0.set(exth, PALMDOC_HEADER_SIZE + MOBI_HEADER_SIZE);
  record0.set(fullNameBytes, fullNameOffset);
  return record0;
}

/**
 * Generates a pure-TypeScript, DRM-free, uncompressed PalmDOC / MOBI 6 binary (`.mobi`)
 * with UTF-8 encoding, EXTH metadata, 4096-byte UTF-8-aligned text records, and FLIS/FCIS/EOF records.
 */
export function writeMobiDocument(
  doc: ConvertedDocument,
  options?: EbookConversionOptions
): Uint8Array {
  const title = resolveTitle(doc, options);
  const author = resolveAuthor(doc, options);
  const language = doc.language?.trim() || 'es';

  const html = buildMobiHtmlBody(doc, title, author);
  const htmlBytes = UTF8_ENCODER.encode(html);
  const textRecords = splitUtf8IntoRecords(htmlBytes, MOBI_RECORD_SIZE);

  const record0 = buildRecord0(title, language, htmlBytes.byteLength, textRecords.length, author);
  const flisRecord = buildFlisRecord();
  const fcisRecord = buildFcisRecord(htmlBytes.byteLength);
  const eofRecord = new Uint8Array([0xe9, 0x8e, 0x0d, 0x0a]);

  const allRecords: Uint8Array[] = [record0, ...textRecords, flisRecord, fcisRecord, eofRecord];
  const recordInfoTableSize = allRecords.length * RECORD_INFO_SIZE;
  const headerTotalSize = PALMDB_HEADER_SIZE + recordInfoTableSize + 2;
  const dataTotalSize = allRecords.reduce((sum, rec) => sum + rec.byteLength, 0);

  const output = new Uint8Array(headerTotalSize + dataTotalSize);
  const view = new DataView(output.buffer);

  // PalmDB header (78 bytes)
  const dbName = title.slice(0, 31) || 'PawlumBook';
  writeAscii(output, 0, dbName, 31);
  const unixNow = Math.floor(Date.now() / 1000) >>> 0;
  view.setUint32(36, unixNow, false);
  view.setUint32(40, unixNow, false);
  writeAscii(output, 60, 'BOOKMOBI');
  view.setUint32(68, allRecords.length * 2 + 1, false);
  view.setUint16(76, allRecords.length, false);

  // Record Info List + 2-byte zero gap
  let recordOffset = headerTotalSize;
  for (let i = 0; i < allRecords.length; i++) {
    const infoOffset = PALMDB_HEADER_SIZE + i * RECORD_INFO_SIZE;
    const uniqueId = i * 2;
    view.setUint32(infoOffset, recordOffset, false);
    output[infoOffset + 4] = 0;
    output[infoOffset + 5] = (uniqueId >>> 16) & 0xff;
    output[infoOffset + 6] = (uniqueId >>> 8) & 0xff;
    output[infoOffset + 7] = uniqueId & 0xff;
    output.set(allRecords[i], recordOffset);
    recordOffset += allRecords[i].byteLength;
  }

  return output;
}
