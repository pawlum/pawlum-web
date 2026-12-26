import type { FoliateBook } from 'foliate-js/view.js';
import { sanitizeEbookDocumentMarkup } from '@features/reader/utils/foliate-sanitizer.utils';
import {
  ConvertedDocument,
  ConvertedImage,
  ConvertedSection,
  EbookConversionError,
} from '../models/ebook-converter.model';
import { sanitizeBodyElement } from './converter-dom-parsers.utils';
import {
  assertEpubEntriesDrmFree,
  assertMobiBytesDrmFree,
  stripHtmlToPlainText,
} from './converter-parsers.utils';
import { readZipArchive, ZipArchiveError } from './zip-archive.utils';

function resolveRelativePath(baseDir: string, relativePath: string): string {
  const cleanRel = relativePath.split('#', 1)[0].split('?', 1)[0];
  let decoded = cleanRel;
  try {
    decoded = decodeURIComponent(cleanRel);
  } catch {
    decoded = cleanRel;
  }
  if (!baseDir) {
    return decoded.replace(/^\/+/, '');
  }
  const resolved: string[] = [];
  for (const part of `${baseDir}/${decoded}`.replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') {
      continue;
    }
    if (part === '..') {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return resolved.join('/');
}

function findEntryByPath(
  entries: ReadonlyMap<string, Uint8Array>,
  targetPath: string
): Uint8Array | undefined {
  const exact = entries.get(targetPath);
  if (exact) {
    return exact;
  }
  const lower = targetPath.toLowerCase();
  for (const [key, value] of entries.entries()) {
    if (key.toLowerCase() === lower) {
      return value;
    }
  }
  return undefined;
}

/**
 * Parses a DRM-free `.epub` archive into a normalized `ConvertedDocument` using `readZipArchive` bounds.
 */
export async function parseEpubToDocument(
  bytes: Uint8Array,
  fileName: string
): Promise<ConvertedDocument> {
  let entries: Map<string, Uint8Array>;
  try {
    entries = await readZipArchive(bytes);
  } catch (err: unknown) {
    throw new EbookConversionError(
      'CONVERSION_FAILED',
      err instanceof ZipArchiveError ? err.message : 'Failed to read EPUB archive.'
    );
  }

  assertEpubEntriesDrmFree(entries);

  const containerBytes = findEntryByPath(entries, 'META-INF/container.xml');
  if (!containerBytes) {
    throw new EbookConversionError('CONVERSION_FAILED', 'Invalid EPUB: missing container.xml.');
  }
  const utf8 = new TextDecoder('utf-8');
  const containerXml = new DOMParser().parseFromString(
    utf8.decode(containerBytes),
    'application/xml'
  );
  const opfPath = containerXml.querySelector('rootfile')?.getAttribute('full-path')?.trim();
  if (!opfPath) {
    throw new EbookConversionError('CONVERSION_FAILED', 'Invalid EPUB: missing OPF rootfile path.');
  }

  const opfBytes = findEntryByPath(entries, opfPath);
  if (!opfBytes) {
    throw new EbookConversionError(
      'CONVERSION_FAILED',
      `Invalid EPUB: OPF not found at ${opfPath}.`
    );
  }
  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';
  const opfDoc = new DOMParser().parseFromString(utf8.decode(opfBytes), 'application/xml');

  const getDc = (localName: string): string | undefined => {
    const el = Array.from(opfDoc.getElementsByTagName('*')).find((n) => n.localName === localName);
    return el?.textContent?.trim() || undefined;
  };
  const fallbackTitle = fileName
    .replace(/\.epub$/i, '')
    .replace(/[_]+/g, ' ')
    .trim();
  const title = getDc('title') || fallbackTitle || 'Book';
  const author = getDc('creator');
  const language = getDc('language') || 'es';
  const description = getDc('description');

  const manifest = new Map<string, { href: string; mediaType: string; properties: string }>();
  for (const item of Array.from(opfDoc.getElementsByTagName('*'))) {
    if (item.localName !== 'item') {
      continue;
    }
    const id = item.getAttribute('id')?.trim();
    const href = item.getAttribute('href')?.trim();
    const mediaType = item.getAttribute('media-type')?.trim() ?? '';
    const properties = item.getAttribute('properties')?.trim() ?? '';
    if (id && href) {
      manifest.set(id, { href, mediaType, properties });
    }
  }

  let cover: ConvertedImage | undefined;
  const coverMeta = Array.from(opfDoc.getElementsByTagName('*')).find(
    (el) => el.localName === 'meta' && el.getAttribute('name') === 'cover'
  );
  const coverId = coverMeta?.getAttribute('content');
  const coverManifestEntry =
    (coverId ? manifest.get(coverId) : undefined) ??
    Array.from(manifest.values()).find((m) => m.properties.split(/\s+/).includes('cover-image'));
  if (coverManifestEntry) {
    const coverBytes = findEntryByPath(
      entries,
      resolveRelativePath(opfDir, coverManifestEntry.href)
    );
    if (coverBytes && coverBytes.byteLength > 0) {
      cover = {
        id: 'cover',
        mediaType: coverManifestEntry.mediaType || 'image/jpeg',
        bytes: coverBytes,
      };
    }
  }

  const spineIds = Array.from(opfDoc.getElementsByTagName('*'))
    .filter((el) => el.localName === 'itemref')
    .map((el) => el.getAttribute('idref')?.trim() ?? '')
    .filter(Boolean);

  const sections: ConvertedSection[] = [];
  for (const idref of spineIds) {
    const entry = manifest.get(idref);
    if (!entry || !/html|xml/i.test(entry.mediaType)) {
      continue;
    }
    const rawChapterBytes = findEntryByPath(entries, resolveRelativePath(opfDir, entry.href));
    if (!rawChapterBytes) {
      continue;
    }
    const sanitized = sanitizeEbookDocumentMarkup(utf8.decode(rawChapterBytes), 'text/html');
    const chapterDoc = new DOMParser().parseFromString(sanitized, 'text/html');
    const chapterTitle =
      chapterDoc.querySelector('h1, h2, title')?.textContent?.replace(/\s+/g, ' ').trim() ||
      `Chapter ${sections.length + 1}`;
    const bodyHtml = chapterDoc.body ? sanitizeBodyElement(chapterDoc.body) : '';
    if (!bodyHtml) {
      continue;
    }
    sections.push({
      id: `section-${sections.length + 1}`,
      title: chapterTitle,
      level: 1,
      html: bodyHtml,
      plainText: stripHtmlToPlainText(bodyHtml),
    });
  }

  return {
    sourceFormat: 'epub',
    title,
    ...(author ? { author } : {}),
    language,
    ...(description ? { description } : {}),
    ...(cover ? { cover } : {}),
    sections,
  };
}

/**
 * Parses a DRM-free `.mobi`, `.azw3`, `.kf8`, or `.azw` file via lazy `foliate-js` `makeBook`.
 */
export async function parseMobiLikeToDocument(
  file: File,
  format: 'mobi' | 'azw3' | 'kf8' | 'azw'
): Promise<ConvertedDocument> {
  const headerSlice = new Uint8Array(await file.slice(0, Math.min(file.size, 4096)).arrayBuffer());
  assertMobiBytesDrmFree(headerSlice);

  let book: FoliateBook | undefined;
  try {
    const { makeBook } = await import('foliate-js/view.js');
    book = await makeBook(file);
    const meta = book.metadata ?? {};
    const title =
      (typeof meta.title === 'string' ? meta.title : Object.values(meta.title ?? {})[0])?.trim() ||
      file.name
        .replace(/\.(?:mobi|prc|azw3|kf8|azw)$/i, '')
        .replace(/[_]+/g, ' ')
        .trim() ||
      'Book';
    const rawAuthor = Array.isArray(meta.author) ? meta.author[0] : meta.author;
    const authorName =
      typeof rawAuthor === 'string'
        ? rawAuthor
        : typeof rawAuthor?.name === 'string'
          ? rawAuthor.name
          : undefined;
    const language =
      (Array.isArray(meta.language) ? meta.language[0] : meta.language)?.trim() || 'es';

    let cover: ConvertedImage | undefined;
    if (typeof book.getCover === 'function') {
      const coverBlob = await book.getCover().catch(() => null);
      if (coverBlob && coverBlob.size > 0) {
        cover = {
          id: 'cover',
          mediaType: coverBlob.type || 'image/jpeg',
          bytes: new Uint8Array(await coverBlob.arrayBuffer()),
        };
      }
    }

    const sections: ConvertedSection[] = [];
    for (const sec of book.sections ?? []) {
      if (!sec || typeof sec.load !== 'function') {
        continue;
      }
      const loadedUrl = await sec.load();
      if (typeof loadedUrl !== 'string') {
        continue;
      }
      try {
        const rawMarkup = await (await fetch(loadedUrl)).text();
        const sanitized = sanitizeEbookDocumentMarkup(rawMarkup, 'text/html');
        const doc = new DOMParser().parseFromString(sanitized, 'text/html');
        const bodyHtml = doc.body ? sanitizeBodyElement(doc.body) : '';
        if (!bodyHtml) {
          continue;
        }
        const heading =
          doc.querySelector('h1, h2, title')?.textContent?.replace(/\s+/g, ' ').trim() ||
          `Chapter ${sections.length + 1}`;
        sections.push({
          id: `section-${sections.length + 1}`,
          title: heading,
          level: 1,
          html: bodyHtml,
          plainText: stripHtmlToPlainText(bodyHtml),
        });
      } finally {
        if (loadedUrl.startsWith('blob:')) {
          URL.revokeObjectURL(loadedUrl);
        }
      }
    }

    return {
      sourceFormat: format,
      title,
      ...(authorName ? { author: authorName } : {}),
      language,
      ...(cover ? { cover } : {}),
      sections,
    };
  } catch (err: unknown) {
    if (err instanceof EbookConversionError) {
      throw err;
    }
    throw new EbookConversionError(
      'CONVERSION_FAILED',
      err instanceof Error ? err.message : 'Failed to parse MOBI/AZW3 file.'
    );
  } finally {
    book?.destroy?.();
  }
}
