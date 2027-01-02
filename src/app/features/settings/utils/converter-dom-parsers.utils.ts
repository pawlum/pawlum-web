import { stripFileExtension } from '@features/books/utils/ebook-text-document.utils';
import { sanitizeEbookDocumentMarkup } from '@features/reader/utils/foliate-sanitizer.utils';
import {
  ConvertedDocument,
  ConvertedImage,
  ConvertedSection,
  EbookConversionError,
} from '../models/ebook-converter.model';
import { stripHtmlToPlainText } from './converter-parsers.utils';
import { readZipArchive, ZipArchiveError } from './zip-archive.utils';

const FORBIDDEN_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'applet',
  'base',
  'link',
  'form',
  'noscript',
]);
const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster', 'data']);
const DANGEROUS_URI_RE = /^(?:javascript|vbscript):|^data:text\/html/i;

export function sanitizeBodyElement(body: Element): string {
  for (const tag of FORBIDDEN_TAGS) {
    for (const el of Array.from(body.getElementsByTagName(tag))) {
      el.remove();
    }
  }
  for (const el of Array.from(body.getElementsByTagName('*'))) {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || name === 'srcdoc') {
        el.removeAttribute(attr.name);
        continue;
      }
      if (URL_ATTRS.has(name)) {
        const collapsed = attr.value.replace(/[\s\u0000-\u001f\u007f]+/g, '');
        if (DANGEROUS_URI_RE.test(collapsed)) {
          el.removeAttribute(attr.name);
        }
      }
    }
  }
  return body.innerHTML.trim();
}

function decodeXmlBytesWithDeclaredEncoding(bytes: Uint8Array): string {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(256, bytes.byteLength)));
  const match = /encoding\s*=\s*["']([^"']+)["']/i.exec(head);
  const label = match?.[1]?.trim().toLowerCase() || 'utf-8';
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

function decodeBase64ToBytes(rawBase64: string): Uint8Array | null {
  try {
    const clean = rawBase64.replace(/\s+/g, '');
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function escapeXmlText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function extractNestedFb2SectionHtml(secEl: Element): string {
  const parts: string[] = [];
  for (const child of Array.from(secEl.children)) {
    const tag = child.localName;
    const text = (child.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (tag === 'title' && text) {
      parts.push(`<h2>${escapeXmlText(text)}</h2>`);
    } else if (tag === 'p' && text) {
      parts.push(`<p>${escapeXmlText(text)}</p>`);
    } else if (tag === 'subtitle' && text) {
      parts.push(`<h3>${escapeXmlText(text)}</h3>`);
    } else if ((tag === 'epigraph' || tag === 'cite' || tag === 'poem') && text) {
      parts.push(`<blockquote><p>${escapeXmlText(text)}</p></blockquote>`);
    }
  }
  return parts.join('\n');
}

/**
 * Strictly sanitizes an HTML document using `DOMParser` into a normalized `ConvertedDocument`.
 */
export function parseHtmlToDocument(rawHtml: string, fileName: string): ConvertedDocument {
  const safeMarkup = sanitizeEbookDocumentMarkup(rawHtml, 'text/html');
  const doc = new DOMParser().parseFromString(safeMarkup, 'text/html');
  const fallbackTitle = stripFileExtension(fileName) || 'Document';
  const title = doc.querySelector('title')?.textContent?.trim() || fallbackTitle;
  const author =
    doc.querySelector('meta[name="author" i]')?.getAttribute('content')?.trim() || undefined;
  const description =
    doc.querySelector('meta[name="description" i]')?.getAttribute('content')?.trim() || undefined;
  const language = doc.documentElement?.getAttribute('lang')?.trim() || 'es';

  const bodyHtml = doc.body ? sanitizeBodyElement(doc.body) : '';
  return {
    sourceFormat: 'html',
    title,
    ...(author ? { author } : {}),
    language,
    ...(description ? { description } : {}),
    sections: [
      {
        id: 'section-1',
        title,
        level: 1,
        html: bodyHtml || '<p></p>',
        plainText: stripHtmlToPlainText(bodyHtml),
      },
    ],
  };
}

/**
 * Parses a raw `.fb2` or zipped `.fb2.zip`/`.fbz` FictionBook into a normalized `ConvertedDocument`.
 */
export async function parseFb2ToDocument(
  bytes: Uint8Array,
  fileName: string
): Promise<ConvertedDocument> {
  let xmlBytes = bytes;
  const isZip = bytes.byteLength >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (isZip) {
    try {
      const entries = await readZipArchive(bytes, { maxEntries: 50 });
      const fb2Entry = Array.from(entries.entries()).find(([path]) =>
        path.toLowerCase().endsWith('.fb2')
      );
      if (!fb2Entry) {
        throw new EbookConversionError('CONVERSION_FAILED', 'No .fb2 document found in archive.');
      }
      xmlBytes = fb2Entry[1];
    } catch (err: unknown) {
      if (err instanceof EbookConversionError) {
        throw err;
      }
      throw new EbookConversionError(
        'CONVERSION_FAILED',
        err instanceof ZipArchiveError ? err.message : 'Failed to unpack zipped FB2 archive.'
      );
    }
  }

  const xmlDoc = new DOMParser().parseFromString(
    decodeXmlBytesWithDeclaredEncoding(xmlBytes),
    'application/xml'
  );
  if (xmlDoc.querySelector('parsererror')) {
    throw new EbookConversionError('CONVERSION_FAILED', 'Invalid FictionBook XML document.');
  }

  const titleInfo = xmlDoc.querySelector('title-info');
  const fallbackTitle = fileName
    .replace(/\.(?:fb2\.zip|fb2|fbz)$/i, '')
    .replace(/[_]+/g, ' ')
    .trim();
  const title =
    titleInfo?.querySelector('book-title')?.textContent?.trim() || fallbackTitle || 'Book';
  const language = titleInfo?.querySelector('lang')?.textContent?.trim() || 'es';
  const description =
    titleInfo?.querySelector('annotation')?.textContent?.replace(/\s+/g, ' ').trim() || undefined;

  const authors = Array.from(titleInfo?.querySelectorAll('author') ?? [])
    .map((el) => {
      const full = [
        el.querySelector('first-name')?.textContent?.trim() ?? '',
        el.querySelector('middle-name')?.textContent?.trim() ?? '',
        el.querySelector('last-name')?.textContent?.trim() ?? '',
      ]
        .filter(Boolean)
        .join(' ');
      return full || el.querySelector('nickname')?.textContent?.trim() || '';
    })
    .filter(Boolean);
  const author = authors.length > 0 ? authors.join(', ') : undefined;

  let cover: ConvertedImage | undefined;
  const coverImageEl = titleInfo?.querySelector('coverpage image');
  const coverHref =
    coverImageEl?.getAttribute('l:href') ||
    coverImageEl?.getAttribute('xlink:href') ||
    coverImageEl?.getAttribute('href') ||
    '';
  const coverId = coverHref.replace(/^#/, '').trim();
  if (coverId) {
    const binaryEl = Array.from(xmlDoc.getElementsByTagName('binary')).find(
      (el) => el.getAttribute('id') === coverId
    );
    const decoded = binaryEl?.textContent ? decodeBase64ToBytes(binaryEl.textContent) : null;
    if (decoded && decoded.byteLength > 0) {
      cover = {
        id: 'cover',
        mediaType: binaryEl?.getAttribute('content-type')?.trim() || 'image/jpeg',
        bytes: decoded,
      };
    }
  }

  const mainBody = xmlDoc.querySelector('body');
  const fb2Sections = mainBody
    ? Array.from(mainBody.children).filter((el) => el.localName === 'section')
    : [];
  const nodes = fb2Sections.length > 0 ? fb2Sections : mainBody ? [mainBody] : [];

  const sections: ConvertedSection[] = nodes.map((secEl, idx) => {
    const titleEl = Array.from(secEl.children).find((el) => el.localName === 'title');
    const secTitle = titleEl?.textContent?.replace(/\s+/g, ' ').trim() || `Section ${idx + 1}`;
    const htmlParts: string[] = titleEl ? [`<h1>${escapeXmlText(secTitle)}</h1>`] : [];
    for (const child of Array.from(secEl.children)) {
      if (child === titleEl) {
        continue;
      }
      const tag = child.localName;
      const text = (child.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (tag === 'p' && text) {
        htmlParts.push(`<p>${escapeXmlText(text)}</p>`);
      } else if (tag === 'subtitle' && text) {
        htmlParts.push(`<h2>${escapeXmlText(text)}</h2>`);
      } else if ((tag === 'epigraph' || tag === 'cite' || tag === 'poem') && text) {
        htmlParts.push(`<blockquote><p>${escapeXmlText(text)}</p></blockquote>`);
      } else if (tag === 'empty-line') {
        htmlParts.push('<br />');
      } else if (tag === 'section') {
        const subHtml = extractNestedFb2SectionHtml(child);
        if (subHtml) {
          htmlParts.push(subHtml);
        }
      }
    }
    const html = htmlParts.join('\n') || '<p></p>';
    return {
      id: `section-${idx + 1}`,
      title: secTitle,
      level: 1,
      html,
      plainText: stripHtmlToPlainText(html),
    };
  });

  return {
    sourceFormat: 'fb2',
    title,
    ...(author ? { author } : {}),
    language,
    ...(description ? { description } : {}),
    ...(cover ? { cover } : {}),
    sections,
  };
}

export { parseEpubToDocument, parseMobiLikeToDocument } from './converter-package-parsers.utils';
