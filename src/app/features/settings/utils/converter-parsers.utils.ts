import {
  splitPureMarkdownSections,
  splitPureTxtSections,
  stripTextExtension,
} from './converter-text.utils';
import {
  ConvertedDocument,
  ConvertedImage,
  ConvertedSection,
  EbookConversionError,
  EbookConversionProgress,
  MAX_CONVERTER_INPUT_BYTES,
} from '../models/ebook-converter.model';
import { readZipArchive, ZipArchiveError } from './zip-archive.utils';

const ALLOWED_FONT_OBFUSCATION_ALGORITHMS = new Set<string>([
  'http://www.idpf.org/2008/embedding',
  'http://ns.adobe.com/pdf/enc#RC',
]);

const UTF8_DECODER = new TextDecoder('utf-8');
const IMAGE_EXT_MIME_MAP: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};
const NATURAL_COLLATOR = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const MAX_CBZ_IMAGES = 2_000;

export function assertFileSizeWithinLimit(sizeBytes: number): void {
  if (sizeBytes > MAX_CONVERTER_INPUT_BYTES) {
    const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(1);
    throw new EbookConversionError(
      'FILE_TOO_LARGE',
      `File size (${sizeMb} MB) exceeds the 100 MB local converter limit.`
    );
  }
}

export function assertMobiBytesDrmFree(bytes: Uint8Array): void {
  if (bytes.byteLength < 84) {
    return;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const numRecords = view.getUint16(76, false);
  if (numRecords < 1 || bytes.byteLength < 82) {
    return;
  }
  const record0Offset = view.getUint32(78, false);
  if (record0Offset + 14 > bytes.byteLength) {
    return;
  }
  const encryptionFlag = view.getUint16(record0Offset + 12, false);
  if (encryptionFlag !== 0) {
    throw new EbookConversionError(
      'DRM_PROTECTED',
      'This MOBI/AZW3 file is protected by DRM. Only DRM-free eBooks can be converted.'
    );
  }
}

export function assertEpubEntriesDrmFree(entries: ReadonlyMap<string, Uint8Array>): void {
  for (const [rawPath, data] of entries.entries()) {
    const lower = rawPath.toLowerCase();
    if (lower === 'meta-inf/rights.xml') {
      const xml = UTF8_DECODER.decode(data);
      if (/adept|encryptedkey|license|rights/i.test(xml)) {
        throw new EbookConversionError(
          'DRM_PROTECTED',
          'This EPUB file is protected by DRM. Only DRM-free eBooks can be converted.'
        );
      }
    }
    if (lower === 'meta-inf/encryption.xml') {
      const xml = UTF8_DECODER.decode(data);
      const encryptedBlocks = xml.match(
        /<(?:\w+:)?EncryptedData\b[\s\S]*?<\/(?:\w+:)?EncryptedData>/gi
      );
      if (!encryptedBlocks) {
        continue;
      }
      for (const block of encryptedBlocks) {
        const algoMatch =
          /<(?:\w+:)?EncryptionMethod\b[^>]*\bAlgorithm\s*=\s*["']([^"']+)["']/i.exec(block);
        const algorithm = algoMatch?.[1]?.trim() ?? '';
        if (!ALLOWED_FONT_OBFUSCATION_ALGORITHMS.has(algorithm)) {
          throw new EbookConversionError(
            'DRM_PROTECTED',
            'This EPUB file contains encrypted content (DRM). Only DRM-free eBooks can be converted.'
          );
        }
      }
    }
  }
}

export function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&');
}

export function stripHtmlToPlainText(html: string): string {
  const normalized = html
    .replace(
      /<\s*(?:script|style|noscript|iframe|object|embed)\b[^>]*>[\s\S]*?<\s*\/\s*(?:script|style|noscript|iframe|object|embed)\s*>/gi,
      ''
    )
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(
      /<\s*\/\s*(?:p|div|li|h[1-6]|blockquote|tr|section|article|header|footer|pre)\s*>/gi,
      '\n\n'
    )
    .replace(/<\s*li\b[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '');

  return decodeHtmlEntities(normalized)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function htmlToMarkdown(html: string): string {
  let md = html.replace(
    /<\s*(?:script|style|noscript|iframe|object|embed)\b[^>]*>[\s\S]*?<\s*\/\s*(?:script|style|noscript|iframe|object|embed)\s*>/gi,
    ''
  );

  md = md.replace(
    /<pre\b[^>]*>\s*<code\b[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi,
    (_m, code: string) => {
      return `\n\n\`\`\`\n${decodeHtmlEntities(code.replace(/<[^>]+>/g, '')).trim()}\n\`\`\`\n\n`;
    }
  );
  md = md.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, level: string, inner: string) => {
    const hashes = '#'.repeat(Math.min(6, Math.max(1, Number.parseInt(level, 10))));
    const text = stripHtmlToPlainText(inner).replace(/\s+/g, ' ').trim();
    return text ? `\n\n${hashes} ${text}\n\n` : '\n\n';
  });
  md = md.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, inner: string) => {
    const lines = stripHtmlToPlainText(inner).split('\n');
    return `\n\n${lines.map((line) => `> ${line}`).join('\n')}\n\n`;
  });
  md = md.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_m, inner: string) => {
    const text = inner
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return `\n- ${decodeHtmlEntities(text)}`;
  });
  md = md.replace(
    /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    (_m, href: string, inner: string) => {
      const label = decodeHtmlEntities(inner.replace(/<[^>]+>/g, '')).trim();
      const safeHref = href.trim();
      if (/^(?:https?:\/\/|#|mailto:)/i.test(safeHref) && label) {
        return `[${label}](${safeHref})`;
      }
      return label;
    }
  );
  md = md.replace(/<(?:strong|b)\b[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, '**$1**');
  md = md.replace(/<(?:em|i)\b[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, '*$1*');
  md = md.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, '`$1`');
  md = md.replace(/<hr\s*\/?>/gi, '\n\n---\n\n');
  md = md.replace(/<br\s*\/?>/gi, '  \n');
  md = md.replace(/<\/(?:p|div|section|article|tr)>/gi, '\n\n');
  md = md.replace(/<[^>]+>/g, '');

  return decodeHtmlEntities(md)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function parseImageDimensions(
  bytes: Uint8Array,
  mediaType: string
): { width: number; height: number } | null {
  if (mediaType === 'image/png' && bytes.byteLength >= 24) {
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    if (isPng) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const width = view.getUint32(16, false);
      const height = view.getUint32(20, false);
      if (width > 0 && height > 0) {
        return { width, height };
      }
    }
  }

  if (
    mediaType === 'image/jpeg' &&
    bytes.byteLength >= 4 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 2;
    while (offset + 9 < bytes.byteLength) {
      if (bytes[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = bytes[offset + 1];
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      const segLen = view.getUint16(offset + 2, false);
      if (segLen < 2 || offset + 2 + segLen > bytes.byteLength) {
        break;
      }
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 9 <= bytes.byteLength) {
        const height = view.getUint16(offset + 5, false);
        const width = view.getUint16(offset + 7, false);
        if (width > 0 && height > 0) {
          return { width, height };
        }
      }
      offset += 2 + segLen;
    }
  }

  return null;
}

export function parseTxtToDocument(
  rawText: string,
  fileName: string,
  language = 'es'
): ConvertedDocument {
  const title = stripTextExtension(fileName) || 'Document';
  const sections: ConvertedSection[] = splitPureTxtSections(rawText, title).map((sec) => ({
    id: sec.id,
    title: sec.title,
    level: 1,
    html: sec.bodyXhtml,
    plainText: stripHtmlToPlainText(sec.bodyXhtml),
  }));

  return {
    sourceFormat: 'txt',
    title,
    language,
    sections,
  };
}

export function parseMarkdownToDocument(
  rawMarkdown: string,
  fileName: string,
  language = 'es'
): ConvertedDocument {
  const fallbackTitle = stripTextExtension(fileName) || 'Document';
  const adapted = splitPureMarkdownSections(rawMarkdown, fallbackTitle);

  const sections: ConvertedSection[] = adapted.sections.map((sec, idx) => ({
    id: sec.id,
    title: sec.title,
    level: 1,
    html: sec.bodyXhtml,
    plainText: stripHtmlToPlainText(sec.bodyXhtml),
    ...(adapted.rawChunks[idx] ? { markdown: adapted.rawChunks[idx] } : {}),
  }));

  return {
    sourceFormat: 'md',
    title: adapted.title || fallbackTitle,
    language,
    sections,
  };
}

export async function parseCbzToDocument(
  bytes: Uint8Array,
  fileName: string
): Promise<ConvertedDocument> {
  let entries: Map<string, Uint8Array>;
  try {
    entries = await readZipArchive(bytes, { maxEntries: MAX_CBZ_IMAGES + 50 });
  } catch (err: unknown) {
    if (err instanceof ZipArchiveError) {
      throw new EbookConversionError('CONVERSION_FAILED', err.message);
    }
    throw new EbookConversionError('CONVERSION_FAILED', 'Failed to read CBZ archive.');
  }

  const imagePaths = Array.from(entries.keys())
    .filter((entryPath) => {
      if (entryPath.includes('__MACOSX/')) {
        return false;
      }
      const ext = entryPath.split('.').pop()?.toLowerCase() ?? '';
      return ext in IMAGE_EXT_MIME_MAP;
    })
    .sort((a, b) => NATURAL_COLLATOR.compare(a, b));

  if (imagePaths.length === 0) {
    throw new EbookConversionError(
      'CONVERSION_FAILED',
      'No supported comic page images (JPEG/PNG) were found in this CBZ archive.'
    );
  }

  if (imagePaths.length > MAX_CBZ_IMAGES) {
    throw new EbookConversionError(
      'FILE_TOO_LARGE',
      `CBZ archive contains too many pages (${imagePaths.length} > ${MAX_CBZ_IMAGES}).`
    );
  }

  const comicPages: ConvertedImage[] = imagePaths.map((entryPath, index) => {
    const ext = entryPath.split('.').pop()?.toLowerCase() ?? 'jpg';
    const mediaType = IMAGE_EXT_MIME_MAP[ext] ?? 'image/jpeg';
    const imgBytes = entries.get(entryPath) ?? new Uint8Array(0);
    const dims = parseImageDimensions(imgBytes, mediaType);
    return {
      id: `page-${index + 1}`,
      mediaType,
      bytes: imgBytes,
      ...(dims ? { width: dims.width, height: dims.height } : {}),
      alt: `Page ${index + 1}`,
    };
  });

  const title =
    fileName
      .replace(/\.(?:cbz|zip)$/i, '')
      .replace(/[_]+/g, ' ')
      .trim() || 'Comic';
  return {
    sourceFormat: 'cbz',
    title,
    language: 'es',
    cover: comicPages[0],
    sections: [],
    comicPages,
  };
}

export async function parseWorkerSafeSource(
  sourceFormat: 'txt' | 'md' | 'cbz',
  bytes: Uint8Array,
  fileName: string,
  onProgress?: (progress: EbookConversionProgress) => void
): Promise<ConvertedDocument> {
  onProgress?.({ stage: 'parsing', percent: 20 });

  if (sourceFormat === 'cbz') {
    const doc = await parseCbzToDocument(bytes, fileName);
    onProgress?.({ stage: 'parsing', percent: 45 });
    return doc;
  }

  const text = UTF8_DECODER.decode(bytes);
  const doc =
    sourceFormat === 'md'
      ? parseMarkdownToDocument(text, fileName)
      : parseTxtToDocument(text, fileName);
  onProgress?.({ stage: 'parsing', percent: 45 });
  return doc;
}
