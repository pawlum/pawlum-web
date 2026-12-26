import { describe, expect, it } from 'vitest';
import {
  buildConvertedFileName,
  CONVERSION_MATRIX,
  EbookConversionError,
  isConversionSupported,
  isReaderSupportedTargetFormat,
  MAX_CONVERTER_INPUT_BYTES,
  TARGET_FORMAT_MIME_TYPES,
} from '../models/ebook-converter.model';
import {
  parseEpubToDocument,
  parseFb2ToDocument,
  parseHtmlToDocument,
} from './converter-dom-parsers.utils';
import { writeFb2Document, writeRtfDocument } from './converter-fb2-rtf-writers.utils';
import { writeMobiDocument } from './converter-mobi-writer.utils';
import {
  assertEpubEntriesDrmFree,
  assertFileSizeWithinLimit,
  assertMobiBytesDrmFree,
  parseCbzToDocument,
  parseMarkdownToDocument,
  parseTxtToDocument,
} from './converter-parsers.utils';
import { writePdfDocument } from './converter-pdf-writer.utils';
import {
  writeEpub3,
  writeHtmlDocument,
  writeMarkdownDocument,
  writePlainTextDocument,
} from './converter-writers.utils';
import { createZipArchive, readZipArchive } from './zip-archive.utils';

const UTF8_DECODER = new TextDecoder('utf-8');
const UTF8_ENCODER = new TextEncoder();

function createMinimalJpegBytes(width = 2, height = 2): Uint8Array {
  // Valid minimal baseline JPEG (SOI, APP0, DQT, SOF0, DHT, SOS, EOI)
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe0,
    0x00,
    0x10,
    0x4a,
    0x46,
    0x49,
    0x46,
    0x00,
    0x01,
    0x01,
    0x00,
    0x00,
    0x01,
    0x00,
    0x01,
    0x00,
    0x00,
    0xff,
    0xc0,
    0x00,
    0x0b,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x01,
    0x01,
    0x11,
    0x00,
    0xff,
    0xd9,
  ]);
}

async function createMinimalPngBytes(width = 2, height = 2): Promise<Uint8Array> {
  // Build raw scanlines (filter 0 + RGB pixels)
  const stride = width * 3;
  const raw = new Uint8Array(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const idx = y * (stride + 1) + 1 + x * 3;
      raw[idx] = 200;
      raw[idx + 1] = 100;
      raw[idx + 2] = 50;
    }
  }

  const cs = new CompressionStream('deflate');
  const writer = cs.writable.getWriter();
  await writer.write(raw);
  await writer.close();
  const reader = cs.readable.getReader();
  const idatChunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    if (value) {
      idatChunks.push(value);
      total += value.byteLength;
    }
  }
  const idat = new Uint8Array(total);
  let pos = 0;
  for (const chunk of idatChunks) {
    idat.set(chunk, pos);
    pos += chunk.byteLength;
  }

  const chunk = (type: string, data: Uint8Array): Uint8Array => {
    const out = new Uint8Array(12 + data.byteLength);
    const v = new DataView(out.buffer);
    v.setUint32(0, data.byteLength, false);
    for (let i = 0; i < 4; i++) {
      out[4 + i] = type.charCodeAt(i);
    }
    out.set(data, 8);
    v.setUint32(8 + data.byteLength, 0, false);
    return out;
  };

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrChunk = chunk('IHDR', ihdr);
  const idatChunk = chunk('IDAT', idat);
  const iendChunk = chunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(
    sig.byteLength + ihdrChunk.byteLength + idatChunk.byteLength + iendChunk.byteLength
  );
  let offset = 0;
  for (const part of [sig, ihdrChunk, idatChunk, iendChunk]) {
    png.set(part, offset);
    offset += part.byteLength;
  }
  return png;
}

describe('ebook-converter utils', () => {
  it('enforces CONVERSION_MATRIX SSOT including empty pdf targets and extended writers', () => {
    expect(CONVERSION_MATRIX.pdf).toEqual([]);
    expect(isConversionSupported('pdf', 'epub')).toBe(false);
    expect(isConversionSupported('pdf', 'txt')).toBe(false);
    expect(isConversionSupported('cbz', 'pdf')).toBe(true);
    expect(isConversionSupported('cbz', 'epub')).toBe(false);
    expect(CONVERSION_MATRIX.txt).toEqual(['epub', 'fb2', 'mobi', 'html', 'md', 'rtf', 'pdf']);
    expect(CONVERSION_MATRIX.md).toEqual(['epub', 'fb2', 'mobi', 'html', 'txt', 'rtf', 'pdf']);
    expect(CONVERSION_MATRIX.html).toEqual(['epub', 'fb2', 'mobi', 'md', 'txt', 'rtf', 'pdf']);
    expect(CONVERSION_MATRIX.fb2).toEqual(['epub', 'mobi', 'html', 'md', 'txt', 'rtf', 'pdf']);
    expect(CONVERSION_MATRIX.epub).toEqual(['fb2', 'mobi', 'html', 'md', 'txt', 'rtf', 'pdf']);
    expect(CONVERSION_MATRIX.mobi).toEqual(['epub', 'fb2', 'html', 'md', 'txt', 'rtf', 'pdf']);
    expect(CONVERSION_MATRIX.azw3).toEqual(['epub', 'fb2', 'html', 'md', 'txt', 'rtf', 'pdf']);
    expect(CONVERSION_MATRIX.kf8).toEqual(['epub', 'fb2', 'html', 'md', 'txt', 'rtf', 'pdf']);
    expect(CONVERSION_MATRIX.azw).toEqual(['epub', 'fb2', 'html', 'md', 'txt', 'rtf', 'pdf']);

    expect(TARGET_FORMAT_MIME_TYPES.fb2).toBe('application/x-fictionbook+xml');
    expect(TARGET_FORMAT_MIME_TYPES.mobi).toBe('application/x-mobipocket-ebook');
    expect(TARGET_FORMAT_MIME_TYPES.rtf).toBe('application/rtf');
    expect(isReaderSupportedTargetFormat('fb2')).toBe(true);
    expect(isReaderSupportedTargetFormat('mobi')).toBe(true);
    expect(isReaderSupportedTargetFormat('rtf')).toBe(false);
  });

  it('builds safe converted file names', () => {
    expect(buildConvertedFileName('Mi Libro.txt', 'epub')).toBe('Mi Libro.epub');
    expect(buildConvertedFileName('story.fb2.zip', 'pdf')).toBe('story.pdf');
    expect(buildConvertedFileName('bad:name?.html', 'md')).toBe('bad-name-.md');
  });

  it('rejects files exceeding 100 MB', () => {
    expect(() => assertFileSizeWithinLimit(MAX_CONVERTER_INPUT_BYTES)).not.toThrow();
    expect(() => assertFileSizeWithinLimit(MAX_CONVERTER_INPUT_BYTES + 1)).toThrowError(
      EbookConversionError
    );
    try {
      assertFileSizeWithinLimit(MAX_CONVERTER_INPUT_BYTES + 1);
    } catch (err) {
      expect((err as EbookConversionError).code).toBe('FILE_TOO_LARGE');
    }
  });

  it('detects DRM in MOBI headers and EPUB XML manifests', () => {
    const mobi = new Uint8Array(128);
    const view = new DataView(mobi.buffer);
    view.setUint16(76, 1, false);
    view.setUint32(78, 84, false);
    view.setUint16(84 + 12, 2, false);
    expect(() => assertMobiBytesDrmFree(mobi)).toThrowError(EbookConversionError);

    view.setUint16(84 + 12, 0, false);
    expect(() => assertMobiBytesDrmFree(mobi)).not.toThrow();

    const drmRights = new Map<string, Uint8Array>([
      ['META-INF/rights.xml', UTF8_ENCODER.encode('<adept:rights></adept:rights>')],
    ]);
    expect(() => assertEpubEntriesDrmFree(drmRights)).toThrowError(EbookConversionError);

    const drmEnc = new Map<string, Uint8Array>([
      [
        'META-INF/encryption.xml',
        UTF8_ENCODER.encode(
          '<encryption><EncryptedData><EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/></EncryptedData></encryption>'
        ),
      ],
    ]);
    expect(() => assertEpubEntriesDrmFree(drmEnc)).toThrowError(EbookConversionError);

    const fontObfuscation = new Map<string, Uint8Array>([
      [
        'META-INF/encryption.xml',
        UTF8_ENCODER.encode(
          '<encryption><EncryptedData><EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/></EncryptedData></encryption>'
        ),
      ],
    ]);
    expect(() => assertEpubEntriesDrmFree(fontObfuscation)).not.toThrow();
  });

  it('converts TXT to EPUB, HTML, MD, and PDF', async () => {
    const doc = parseTxtToDocument(
      'Chapter 1\n\nHola mundo desde Pawlum con eñe y acentos: áéíóú.\n\nChapter 2\n\nSecond paragraph.',
      'novela.txt'
    );
    expect(doc.sections.length).toBeGreaterThanOrEqual(2);

    const epubBytes = writeEpub3(doc, { targetFormat: 'epub', author: 'Aitor' });
    const epubEntries = await readZipArchive(epubBytes);
    expect(UTF8_DECODER.decode(epubEntries.get('mimetype')!)).toBe('application/epub+zip');
    expect(epubEntries.has('META-INF/container.xml')).toBe(true);
    expect(epubEntries.has('OEBPS/content.opf')).toBe(true);
    expect(epubEntries.has('OEBPS/nav.xhtml')).toBe(true);
    expect(UTF8_DECODER.decode(epubEntries.get('OEBPS/content.opf')!)).toContain('Aitor');
    // Ensure mimetype is uncompressed first entry in ZIP header
    expect(UTF8_DECODER.decode(epubBytes.subarray(30, 38))).toBe('mimetype');
    expect(new DataView(epubBytes.buffer).getUint16(8, true)).toBe(0);

    const html = UTF8_DECODER.decode(writeHtmlDocument(doc));
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('script-src &#39;none&#39;'.replace(/&#39;/g, "'"));

    const md = UTF8_DECODER.decode(writeMarkdownDocument(doc));
    expect(md).toContain('# novela');
    expect(md).toContain('Hola mundo desde Pawlum');

    const pdf = await writePdfDocument(doc, {
      targetFormat: 'pdf',
      pdfPageSize: 'letter',
      pdfFontSize: 12,
    });
    const pdfText = new TextDecoder('latin1').decode(pdf);
    expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfText).toContain('/Type /Catalog');
    expect(pdfText).toContain('/MediaBox [0 0 612.00 792.00]');
    expect(pdfText).toContain('xref');
    expect(pdfText.trim().endsWith('%%EOF')).toBe(true);
  });

  it('converts MD to EPUB, HTML, TXT, and PDF preserving structure', async () => {
    const doc = parseMarkdownToDocument(
      '# Title Book\n\nIntro **bold** text.\n\n## Chapter One\n\n- Item A\n- Item B\n\n> A wise quote',
      'guide.md'
    );
    expect(doc.title).toBe('Title Book');
    expect(doc.sections.length).toBe(2);

    const html = UTF8_DECODER.decode(writeHtmlDocument(doc));
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<blockquote>');

    const txt = UTF8_DECODER.decode(writePlainTextDocument(doc));
    expect(txt).toContain('Title Book');
    expect(txt).toContain('Item A');

    const epubEntries = await readZipArchive(writeEpub3(doc));
    expect(epubEntries.has('OEBPS/chapter-1.xhtml')).toBe(true);
    expect(epubEntries.has('OEBPS/chapter-2.xhtml')).toBe(true);

    const pdf = await writePdfDocument(doc, { targetFormat: 'pdf', pdfPageSize: 'a4' });
    expect(new TextDecoder('latin1').decode(pdf).startsWith('%PDF-1.4')).toBe(true);
  });

  it('sanitizes HTML before converting to EPUB, MD, TXT, and PDF', async () => {
    const doc = parseHtmlToDocument(
      '<html lang="en"><head><title>Safe Page</title><meta name="author" content="Ada"/></head><body><h1>Hello</h1><p onclick="alert(1)">Safe <a href="javascript:alert(2)">link</a></p><script>evil()</script><iframe src="https://x.test"></iframe></body></html>',
      'page.html'
    );
    expect(doc.title).toBe('Safe Page');
    expect(doc.author).toBe('Ada');
    expect(doc.sections[0].html).not.toContain('<script');
    expect(doc.sections[0].html).not.toContain('<iframe');
    expect(doc.sections[0].html).not.toContain('onclick');
    expect(doc.sections[0].html).not.toContain('javascript:');

    const md = UTF8_DECODER.decode(writeMarkdownDocument(doc));
    expect(md).toContain('# Safe Page');
    expect(md).toContain('Safe link');
    expect(md).not.toContain('evil()');

    const txt = UTF8_DECODER.decode(writePlainTextDocument(doc));
    expect(txt).toContain('Hello');

    const epub = writeEpub3(doc);
    expect(epub.byteLength).toBeGreaterThan(200);

    const pdf = await writePdfDocument(doc);
    expect(new TextDecoder('latin1').decode(pdf).startsWith('%PDF-1.4')).toBe(true);
  });

  it('parses FB2 with metadata, sections, and cover then round-trips EPUB', async () => {
    const jpegBase64 = btoa(String.fromCharCode(...createMinimalJpegBytes(4, 4)));
    const fb2Xml = `<?xml version="1.0" encoding="utf-8"?>
<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink">
  <description>
    <title-info>
      <author><first-name>Elena</first-name><last-name>Vargas</last-name></author>
      <book-title>Crónicas del Bosque</book-title>
      <lang>es</lang>
      <annotation><p>Un cuento breve.</p></annotation>
      <coverpage><image l:href="#cover.jpg"/></coverpage>
    </title-info>
  </description>
  <body>
    <section>
      <title><p>Capítulo 1</p></title>
      <p>Había una vez un gato lector.</p>
    </section>
  </body>
  <binary id="cover.jpg" content-type="image/jpeg">${jpegBase64}</binary>
</FictionBook>`;

    const fb2Doc = await parseFb2ToDocument(UTF8_ENCODER.encode(fb2Xml), 'cronicas.fb2');
    expect(fb2Doc.title).toBe('Crónicas del Bosque');
    expect(fb2Doc.author).toBe('Elena Vargas');
    expect(fb2Doc.cover).toBeDefined();
    expect(fb2Doc.sections).toHaveLength(1);

    const epubBytes = writeEpub3(fb2Doc);
    const reparsedEpub = await parseEpubToDocument(epubBytes, 'cronicas.epub');
    expect(reparsedEpub.title).toBe('Crónicas del Bosque');
    expect(reparsedEpub.author).toBe('Elena Vargas');
    expect(reparsedEpub.cover).toBeDefined();
    expect(reparsedEpub.sections.length).toBeGreaterThanOrEqual(1);
    expect(reparsedEpub.sections.some((s) => s.plainText.includes('gato lector'))).toBe(true);

    const pdfBytes = await writePdfDocument(fb2Doc);
    const pdfStr = new TextDecoder('latin1').decode(pdfBytes);
    expect(pdfStr).toContain('/Subtype /Image');
    expect(pdfStr).toContain('/Filter /DCTDecode');
  });

  it('converts CBZ containing JPEG and PNG pages into a multi-page PDF', async () => {
    const jpeg = createMinimalJpegBytes(10, 12);
    const png = await createMinimalPngBytes(8, 8);
    const cbzBytes = createZipArchive([
      { path: 'page_2.png', data: png },
      { path: 'page_1.jpg', data: jpeg },
      { path: '__MACOSX/._page_1.jpg', data: new Uint8Array([1, 2, 3]) },
    ]);

    const doc = await parseCbzToDocument(cbzBytes, 'comic_issue_1.cbz');
    expect(doc.comicPages?.length).toBe(2);
    expect(doc.comicPages?.[0].mediaType).toBe('image/jpeg');
    expect(doc.comicPages?.[1].mediaType).toBe('image/png');

    const pdfBytes = await writePdfDocument(doc, { targetFormat: 'pdf', pdfPageSize: 'a4' });
    const pdfStr = new TextDecoder('latin1').decode(pdfBytes);
    expect(pdfStr.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfStr).toContain('/Count 2');
    expect(pdfStr).toContain('/Filter /DCTDecode');
    expect(pdfStr).toContain('/ColorSpace /DeviceRGB');
    expect(pdfStr.trim().endsWith('%%EOF')).toBe(true);
  });

  it('rejects empty CBZ archives', async () => {
    const emptyZip = createZipArchive([{ path: 'notes.txt', data: 'no images' }]);
    await expect(parseCbzToDocument(emptyZip, 'empty.cbz')).rejects.toThrowError(
      EbookConversionError
    );
  });

  it('writes valid FictionBook 2.0 XML with cover and round-trips through parseFb2ToDocument', async () => {
    const coverBytes = createMinimalJpegBytes(4, 4);
    const doc = {
      sourceFormat: 'txt' as const,
      title: 'Cuentos & Sueños',
      author: 'Elena Vargas Soto',
      language: 'es',
      description: 'Una antología con eñe y acentos: áéíóú.',
      cover: { id: 'cover', mediaType: 'image/jpeg', bytes: coverBytes },
      sections: [
        {
          id: 'section-1',
          title: 'Prólogo',
          level: 1,
          html: '<p>Había una vez un gato &amp; un ratón.</p><p>Segunda línea.</p>',
          plainText: 'Había una vez un gato & un ratón.\n\nSegunda línea.',
        },
      ],
    };

    const fb2Bytes = writeFb2Document(doc);
    const fb2Xml = UTF8_DECODER.decode(fb2Bytes);
    expect(fb2Xml).toContain('<?xml version="1.0" encoding="utf-8"?>');
    expect(fb2Xml).toContain('xmlns="http://www.gribuser.ru/xml/fictionbook/2.0"');
    expect(fb2Xml).toContain('xmlns:l="http://www.w3.org/1999/xlink"');
    expect(fb2Xml).toContain('<first-name>Elena Vargas</first-name>');
    expect(fb2Xml).toContain('<last-name>Soto</last-name>');
    expect(fb2Xml).toContain('<book-title>Cuentos &amp; Sueños</book-title>');
    expect(fb2Xml).toContain('<coverpage>');
    expect(fb2Xml).toContain('l:href="#cover.img"');
    expect(fb2Xml).toContain('<binary id="cover.img" content-type="image/jpeg">');

    const reparsed = await parseFb2ToDocument(fb2Bytes, 'cuentos.fb2');
    expect(reparsed.title).toBe('Cuentos & Sueños');
    expect(reparsed.author).toBe('Elena Vargas Soto');
    expect(reparsed.language).toBe('es');
    expect(reparsed.cover).toBeDefined();
    expect(reparsed.sections[0].plainText).toContain('Había una vez un gato & un ratón.');
  });

  it('writes valid RTF document with Unicode escapes for Spanish accents and special chars', () => {
    const doc = parseTxtToDocument(
      'Capítulo 1\n\n¿Qué tal, niño? ¡Maullido! {llave} \\barra\\ — dijo el águila.',
      'prueba.txt'
    );
    const rtfBytes = writeRtfDocument(doc, {
      targetFormat: 'rtf',
      title: 'Título con ñ',
      author: 'Sofía Pérez',
    });
    const rtf = UTF8_DECODER.decode(rtfBytes);

    expect(rtf.startsWith('{\\rtf1\\ansi')).toBe(true);
    expect(rtf).toContain('\\uc1');
    expect(rtf).toContain('\\b\\fs40');
    expect(rtf).toContain('\\par');
    // Escaped braces & backslashes
    expect(rtf).toContain('\\{llave\\}');
    expect(rtf).toContain('\\\\barra\\\\');
    // Unicode escapes for accented chars (í = 237, ñ = 241, ¿ = 191, ¡ = 161, — = 8212)
    expect(rtf).toContain(`\\u${'í'.charCodeAt(0)}?`);
    expect(rtf).toContain(`\\u${'ñ'.charCodeAt(0)}?`);
    expect(rtf).toContain(`\\u${'¿'.charCodeAt(0)}?`);
    expect(rtf).toContain(`\\u${'—'.charCodeAt(0)}?`);
    expect(rtf.endsWith('}')).toBe(true);
    // Pure 7-bit ASCII safe output
    for (const byte of rtfBytes) {
      expect(byte).toBeLessThan(128);
    }
  });

  it('writes valid DRM-free uncompressed PalmDOC / MOBI 6 binary with EXTH, multi-record UTF-8 safety, and FLIS/FCIS/EOF', () => {
    const longSpanishPara = 'Ñandú áéíóú — '.repeat(450); // > 6 KB UTF-8 multibyte text
    const doc = {
      sourceFormat: 'txt' as const,
      title: 'Crónicas de Ñ',
      author: 'Isabel Allende',
      language: 'es',
      sections: [
        {
          id: 'section-1',
          title: 'Capítulo 1',
          level: 1,
          html: `<p>${longSpanishPara}</p>`,
          plainText: longSpanishPara,
        },
        {
          id: 'section-2',
          title: 'Capítulo 2',
          level: 1,
          html: '<p>Final del viaje.</p>',
          plainText: 'Final del viaje.',
        },
      ],
    };

    const mobiBytes = writeMobiDocument(doc, { targetFormat: 'mobi' });
    expect(() => assertMobiBytesDrmFree(mobiBytes)).not.toThrow();

    const view = new DataView(mobiBytes.buffer, mobiBytes.byteOffset, mobiBytes.byteLength);
    // PalmDB type/creator magic
    expect(new TextDecoder('ascii').decode(mobiBytes.subarray(60, 68))).toBe('BOOKMOBI');
    const totalRecords = view.getUint16(76, false);
    expect(totalRecords).toBeGreaterThanOrEqual(6); // record0 + >=2 text + FLIS + FCIS + EOF

    const getRecord = (index: number): Uint8Array => {
      const start = view.getUint32(78 + index * 8, false);
      const end =
        index + 1 < totalRecords
          ? view.getUint32(78 + (index + 1) * 8, false)
          : mobiBytes.byteLength;
      return mobiBytes.subarray(start, end);
    };

    const rec0 = getRecord(0);
    const r0View = new DataView(rec0.buffer, rec0.byteOffset, rec0.byteLength);
    // PalmDOC header: uncompressed (1), DRM-free (0), record size 4096
    expect(r0View.getUint16(0, false)).toBe(1);
    const textLength = r0View.getUint32(4, false);
    const textRecordCount = r0View.getUint16(8, false);
    expect(r0View.getUint16(10, false)).toBe(4096);
    expect(r0View.getUint16(12, false)).toBe(0);
    expect(textRecordCount).toBeGreaterThanOrEqual(2);
    expect(totalRecords).toBe(textRecordCount + 4);

    // MOBI header magic, encoding UTF-8 (65001), version 6
    expect(new TextDecoder('ascii').decode(rec0.subarray(16, 20))).toBe('MOBI');
    expect(r0View.getUint32(16 + 4, false)).toBe(232);
    expect(r0View.getUint32(16 + 12, false)).toBe(65001);
    expect(r0View.getUint32(16 + 20, false)).toBe(6);
    expect(r0View.getUint32(16 + 112, false) & 0x40).toBe(0x40);

    // Full name offset/length inside Record 0
    const fullNameOffset = r0View.getUint32(16 + 68, false);
    const fullNameLength = r0View.getUint32(16 + 72, false);
    expect(
      UTF8_DECODER.decode(rec0.subarray(fullNameOffset, fullNameOffset + fullNameLength))
    ).toBe('Crónicas de Ñ');

    // EXTH header magic & Author (100) / Updated Title (503) records
    const exthOffset = 16 + 232;
    expect(new TextDecoder('ascii').decode(rec0.subarray(exthOffset, exthOffset + 4))).toBe('EXTH');
    const exthCount = r0View.getUint32(exthOffset + 8, false);
    const exthMap = new Map<number, string>();
    let cursor = exthOffset + 12;
    for (let i = 0; i < exthCount; i++) {
      const recType = r0View.getUint32(cursor, false);
      const recLen = r0View.getUint32(cursor + 4, false);
      exthMap.set(recType, UTF8_DECODER.decode(rec0.subarray(cursor + 8, cursor + recLen)));
      cursor += recLen;
    }
    expect(exthMap.get(100)).toBe('Isabel Allende');
    expect(exthMap.get(503)).toBe('Crónicas de Ñ');
    expect(exthMap.get(524)).toBe('es');

    // Text records <= 4096 bytes and valid UTF-8 chunks (no split multibyte sequences)
    const strictDecoder = new TextDecoder('utf-8', { fatal: true });
    let combinedHtml = '';
    let combinedBytes = 0;
    for (let i = 1; i <= textRecordCount; i++) {
      const chunk = getRecord(i);
      expect(chunk.byteLength).toBeLessThanOrEqual(4096);
      combinedBytes += chunk.byteLength;
      combinedHtml += strictDecoder.decode(chunk);
    }
    expect(combinedBytes).toBe(textLength);
    expect(combinedHtml).toContain('<html>');
    expect(combinedHtml).toContain('<h1>Crónicas de Ñ</h1>');
    expect(combinedHtml).toContain('<mbp:pagebreak/>');
    expect(combinedHtml).toContain('Final del viaje.');

    // Trailing FLIS / FCIS / EOF records
    expect(new TextDecoder('ascii').decode(getRecord(textRecordCount + 1).subarray(0, 4))).toBe(
      'FLIS'
    );
    expect(new TextDecoder('ascii').decode(getRecord(textRecordCount + 2).subarray(0, 4))).toBe(
      'FCIS'
    );
    expect(Array.from(getRecord(textRecordCount + 3))).toEqual([0xe9, 0x8e, 0x0d, 0x0a]);
  });
});
