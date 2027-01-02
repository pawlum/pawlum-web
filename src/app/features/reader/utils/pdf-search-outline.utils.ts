import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { ReaderSearchMatch } from '../models/reader.model';
import { encodePdfPageCfi } from './pdf-reader-helpers.utils';

const PDF_SEARCH_MAX_MATCHES_PER_PAGE = 5;
const PDF_SEARCH_EXCERPT_RADIUS = 42;

interface RawPdfTextItem {
  str?: string;
}

/**
 * Builds a concise match excerpt around a character offset inside normalized page text.
 */
export function buildPdfSearchExcerpt(
  text: string,
  matchStart: number,
  matchLength: number,
  radius = PDF_SEARCH_EXCERPT_RADIUS
): string {
  const start = Math.max(0, matchStart - radius);
  const end = Math.min(text.length, matchStart + matchLength + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).trim()}${suffix}`;
}

/**
 * Streams case-insensitive text search matches across all PDF pages with cancellation support.
 */
export async function* searchPdfDocument(
  pdf: PDFDocumentProxy,
  query: string,
  signal?: AbortSignal,
  pageLabelPrefix = 'p.'
): AsyncGenerator<ReaderSearchMatch[]> {
  const trimmed = query.trim();
  if (!trimmed || pdf.numPages < 1) {
    return;
  }
  const needle = trimmed.toLowerCase();

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    if (signal?.aborted) {
      return;
    }
    let pageText = '';
    try {
      const page = await pdf.getPage(pageNum);
      if (signal?.aborted) {
        return;
      }
      const content = await page.getTextContent();
      const rawItems = (content?.items ?? []) as RawPdfTextItem[];
      pageText = rawItems
        .map((item) => (typeof item?.str === 'string' ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    } catch {
      continue;
    }

    if (!pageText) {
      continue;
    }

    const haystack = pageText.toLowerCase();
    const matches: ReaderSearchMatch[] = [];
    let searchFrom = 0;

    while (matches.length < PDF_SEARCH_MAX_MATCHES_PER_PAGE) {
      const idx = haystack.indexOf(needle, searchFrom);
      if (idx === -1) {
        break;
      }
      matches.push({
        cfi: encodePdfPageCfi(pageNum),
        excerpt: buildPdfSearchExcerpt(pageText, idx, needle.length),
        chapterLabel: `${pageLabelPrefix} ${pageNum}`,
      });
      searchFrom = idx + needle.length;
    }

    if (matches.length > 0) {
      yield matches;
    }
  }
}

export { flattenPdfOutline } from './pdf-outline.utils';
