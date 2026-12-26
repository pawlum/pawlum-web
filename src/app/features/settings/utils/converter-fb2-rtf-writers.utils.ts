import { ConvertedDocument, EbookConversionOptions } from '../models/ebook-converter.model';
import { stripHtmlToPlainText } from './converter-parsers.utils';
import { escapeConverterHtml as escapeXml } from './converter-text.utils';
import { binaryToDataUrl } from './zip-archive.utils';

const UTF8_ENCODER = new TextEncoder();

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

function splitAuthorName(author: string): { firstName: string; lastName?: string } {
  const parts = author.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { firstName: parts[0] ?? author.trim() };
  }
  const lastName = parts.pop() as string;
  return { firstName: parts.join(' '), lastName };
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

function extractBase64FromBytes(bytes: Uint8Array, mediaType: string): string {
  const dataUrl = binaryToDataUrl(bytes, mediaType);
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
}

function escapeRtfText(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code === 0x5c) {
      out += '\\\\';
    } else if (code === 0x7b) {
      out += '\\{';
    } else if (code === 0x7d) {
      out += '\\}';
    } else if (code === 0x0d) {
      if (i + 1 < raw.length && raw.charCodeAt(i + 1) === 0x0a) {
        i++;
      }
      out += '\\line ';
    } else if (code === 0x0a) {
      out += '\\line ';
    } else if (code === 0x09) {
      out += '\\tab ';
    } else if (code >= 0x20 && code <= 0x7e) {
      out += raw[i];
    } else if (code > 0x7e) {
      const signed = code > 0x7fff ? code - 0x10000 : code;
      out += `\\u${signed}?`;
    }
  }
  return out;
}

/**
 * Generates a valid UTF-8 FictionBook 2.0 (`.fb2`) XML document from a normalized `ConvertedDocument`.
 * Zero external dependencies; embeds cover binary when present.
 */
export function writeFb2Document(
  doc: ConvertedDocument,
  options?: EbookConversionOptions
): Uint8Array {
  const title = resolveTitle(doc, options);
  const author = resolveAuthor(doc, options);
  const language = doc.language?.trim() || 'es';
  const hasCover = Boolean(doc.cover && doc.cover.bytes.byteLength > 0);
  const coverMime = hasCover ? doc.cover!.mediaType || 'image/jpeg' : 'image/jpeg';

  const authorXml = author
    ? (() => {
        const { firstName, lastName } = splitAuthorName(author);
        return lastName
          ? `\n      <author>\n        <first-name>${escapeXml(firstName)}</first-name>\n        <last-name>${escapeXml(lastName)}</last-name>\n      </author>`
          : `\n      <author>\n        <first-name>${escapeXml(firstName)}</first-name>\n      </author>`;
      })()
    : '';

  const descriptionParagraphs = doc.description
    ? extractParagraphs(doc.description, '').map((p) => `        <p>${escapeXml(p)}</p>`)
    : [];
  const annotationXml =
    descriptionParagraphs.length > 0
      ? `\n      <annotation>\n${descriptionParagraphs.join('\n')}\n      </annotation>`
      : '';

  const coverpageXml = hasCover
    ? `\n      <coverpage>\n        <image l:href="#cover.img"/>\n      </coverpage>`
    : '';

  const sections =
    doc.sections.length > 0
      ? doc.sections
      : [
          {
            id: 'section-1',
            title,
            level: 1,
            html: `<p>${escapeXml(doc.description || '')}</p>`,
            plainText: doc.description || '',
          },
        ];

  const sectionBlocks = sections.map((sec, idx) => {
    const secTitle = sec.title.trim() || `Section ${idx + 1}`;
    const rawParagraphs = extractParagraphs(sec.plainText, sec.html);
    const bodyParagraphs =
      rawParagraphs.length > 0 && rawParagraphs[0] === secTitle
        ? rawParagraphs.slice(1)
        : rawParagraphs;

    const pXml =
      bodyParagraphs.length > 0
        ? bodyParagraphs.map((p) => `      <p>${escapeXml(p)}</p>`).join('\n')
        : '      <p></p>';

    return `    <section>\n      <title>\n        <p>${escapeXml(secTitle)}</p>\n      </title>\n${pXml}\n    </section>`;
  });

  const binaryXml = hasCover
    ? `\n  <binary id="cover.img" content-type="${escapeXml(coverMime)}">${extractBase64FromBytes(doc.cover!.bytes, coverMime)}</binary>`
    : '';

  const fb2 = `<?xml version="1.0" encoding="utf-8"?>
<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink">
  <description>
    <title-info>${authorXml}
      <book-title>${escapeXml(title)}</book-title>${annotationXml}${coverpageXml}
      <lang>${escapeXml(language)}</lang>
    </title-info>
  </description>
  <body>
    <title>
      <p>${escapeXml(title)}</p>
    </title>
${sectionBlocks.join('\n')}
  </body>${binaryXml}
</FictionBook>
`;

  return UTF8_ENCODER.encode(fb2);
}

/**
 * Generates a clean RTF 1.9 document with UTF-8 Unicode escape encoding (`\uN?`)
 * for accented and non-ASCII characters (Spanish, typographic quotes, dashes, etc.).
 */
export function writeRtfDocument(
  doc: ConvertedDocument,
  options?: EbookConversionOptions
): Uint8Array {
  const title = resolveTitle(doc, options);
  const author = resolveAuthor(doc, options);
  const parts: string[] = [
    '{\\rtf1\\ansi\\ansicpg1252\\deff0\\uc1',
    '{\\fonttbl{\\f0\\froman\\fcharset0 Georgia;}{\\f1\\fswiss\\fcharset0 Arial;}}',
    `{\\info{\\title ${escapeRtfText(title)}}${author ? `{\\author ${escapeRtfText(author)}}` : ''}}`,
    '\\viewkind4\\paperw12240\\paperh15840\\margl1440\\margr1440\\margt1440\\margb1440\\f0\\fs24',
    `\\pard\\qc\\sb240\\sa120\\b\\fs40 ${escapeRtfText(title)}\\b0\\par`,
  ];

  if (author) {
    parts.push(`\\pard\\qc\\sa360\\i\\fs26 ${escapeRtfText(author)}\\i0\\par`);
  }

  for (const sec of doc.sections) {
    const secTitle = sec.title.trim();
    const rawParagraphs = extractParagraphs(sec.plainText, sec.html);
    const bodyParagraphs =
      secTitle && rawParagraphs.length > 0 && rawParagraphs[0] === secTitle
        ? rawParagraphs.slice(1)
        : rawParagraphs;

    if (secTitle && secTitle !== title) {
      parts.push(`\\pard\\sb320\\sa140\\b\\fs30 ${escapeRtfText(secTitle)}\\b0\\par`);
    }

    for (const para of bodyParagraphs) {
      parts.push(`\\pard\\sa180\\sl276\\slmult1\\fs24 ${escapeRtfText(para)}\\par`);
    }
  }

  if (doc.sections.length === 0 && doc.description) {
    for (const para of extractParagraphs(doc.description, '')) {
      parts.push(`\\pard\\sa180\\sl276\\slmult1\\fs24 ${escapeRtfText(para)}\\par`);
    }
  }

  parts.push('}');
  return UTF8_ENCODER.encode(parts.join('\n'));
}
