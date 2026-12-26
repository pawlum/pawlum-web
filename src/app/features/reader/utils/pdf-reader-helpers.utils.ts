import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist';
import type { EbookReaderTheme } from '@core/models/app-preferences.model';
import {
  PdfZoomMode,
  ReaderLoadError,
  ReaderSearchMatch,
  ReaderTocItem,
} from '../models/reader.model';
import { resolveReaderThemePalette } from './reader-stylesheet.utils';

export const PDF_WORKER_SRC = './assets/pdfjs/pdf.worker.min.mjs';
export const PDF_PAGE_CFI_PREFIX = 'pdf-page:';
export const PDF_ZOOM_MIN = 0.5;
export const PDF_ZOOM_MAX = 2.5;
export const PDF_ZOOM_STEP = 0.25;
const PDF_AUTO_SCALE_MIN = 0.25;
const PDF_AUTO_SCALE_MAX = 4;
const PDF_OUTLINE_MAX_ITEMS = 150;
const PDF_SEARCH_MAX_MATCHES_PER_PAGE = 5;
const PDF_SEARCH_EXCERPT_RADIUS = 42;

export interface LoadedPdfHandle {
  pdfjs: typeof import('pdfjs-dist');
  loadingTask: PDFDocumentLoadingTask;
  pdf: PDFDocumentProxy;
}

interface RawPdfOutlineNode {
  title?: string;
  dest?: string | Array<unknown> | null;
  items?: RawPdfOutlineNode[];
}

interface RawPdfTextItem {
  str?: string;
}

/**
 * Returns true when the active reader file represents a PDF document.
 */
export function isPdfDocument(
  fileName: string,
  mimeType?: string | null,
  format?: string | null
): boolean {
  if (format?.toLowerCase() === 'pdf') {
    return true;
  }
  if (mimeType?.toLowerCase() === 'application/pdf') {
    return true;
  }
  return /\.pdf$/i.test((fileName ?? '').trim());
}

/**
 * Encodes a 1-based PDF page number into a stable CFI-compatible string token.
 */
export function encodePdfPageCfi(pageNumber: number): string {
  const safe = Number.isFinite(pageNumber) ? Math.max(1, Math.round(pageNumber)) : 1;
  return `${PDF_PAGE_CFI_PREFIX}${safe}`;
}

/**
 * Parses a `pdf-page:<N>` CFI token or numeric string into a 1-based page number.
 */
export function parsePdfPageCfi(target: string | number | null | undefined): number | null {
  if (typeof target === 'number') {
    return Number.isFinite(target) && target >= 1 ? Math.round(target) : null;
  }
  if (typeof target !== 'string') {
    return null;
  }
  const trimmed = target.trim();
  if (!trimmed) {
    return null;
  }
  const match = /^pdf-page:(\d+)$/i.exec(trimmed) ?? /^(\d+)$/.exec(trimmed);
  if (!match) {
    return null;
  }
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : null;
}

/**
 * Clamps a 1-based PDF page number inside `[1, max(1, totalPages)]`.
 */
export function clampPdfPage(pageNumber: number, totalPages: number): number {
  const maxPage = Number.isFinite(totalPages) && totalPages >= 1 ? Math.round(totalPages) : 1;
  if (!Number.isFinite(pageNumber)) {
    return 1;
  }
  return Math.min(maxPage, Math.max(1, Math.round(pageNumber)));
}

/**
 * Maps a 1-based PDF page number to a normalized `[0, 1]` progress fraction.
 */
export function computePdfProgressFraction(pageNumber: number, totalPages: number): number {
  const maxPage = Number.isFinite(totalPages) && totalPages >= 1 ? Math.round(totalPages) : 1;
  if (maxPage <= 1) {
    return 0;
  }
  const safePage = clampPdfPage(pageNumber, maxPage);
  return Math.min(1, Math.max(0, (safePage - 1) / (maxPage - 1)));
}

/**
 * Maps a normalized `[0, 1]` reading fraction back to a 1-based PDF page number.
 */
export function pdfPageFromFraction(fraction: number, totalPages: number): number {
  const maxPage = Number.isFinite(totalPages) && totalPages >= 1 ? Math.round(totalPages) : 1;
  if (maxPage <= 1 || !Number.isFinite(fraction)) {
    return 1;
  }
  const clamped = Math.min(1, Math.max(0, fraction));
  return clampPdfPage(Math.round(clamped * (maxPage - 1)) + 1, maxPage);
}

/**
 * Clamps a custom PDF zoom factor to `[PDF_ZOOM_MIN, PDF_ZOOM_MAX]`.
 */
export function clampPdfZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) {
    return 1;
  }
  return Math.round(Math.min(PDF_ZOOM_MAX, Math.max(PDF_ZOOM_MIN, zoom)) * 100) / 100;
}

/**
 * Computes the rendering scale factor for a PDF page given zoom mode and viewport size.
 */
export function computePdfScale(params: {
  mode: PdfZoomMode;
  customZoom: number;
  baseWidth: number;
  baseHeight: number;
  containerWidth: number;
  containerHeight: number;
  paddingX?: number;
  paddingY?: number;
}): number {
  if (params.mode === 'custom') {
    return clampPdfZoom(params.customZoom);
  }
  const safeBaseW = Math.max(1, params.baseWidth);
  const safeBaseH = Math.max(1, params.baseHeight);
  const availW = Math.max(80, params.containerWidth - (params.paddingX ?? 24));
  const availH = Math.max(80, params.containerHeight - (params.paddingY ?? 24));

  const fitWidth = availW / safeBaseW;
  const raw = params.mode === 'fit-page' ? Math.min(fitWidth, availH / safeBaseH) : fitWidth;
  return Math.round(Math.min(PDF_AUTO_SCALE_MAX, Math.max(PDF_AUTO_SCALE_MIN, raw)) * 100) / 100;
}

/**
 * Maps reader theme preferences to non-destructive CSS canvas filters for PDF pages.
 */
export function resolvePdfThemeFilter(theme: EbookReaderTheme, appIsDark: boolean): string {
  const palette = resolveReaderThemePalette(theme, appIsDark);
  switch (palette.id) {
    case 'sepia':
      return 'sepia(0.32) brightness(0.97) contrast(0.96)';
    case 'night':
      return 'invert(0.88) hue-rotate(180deg) brightness(0.95) contrast(0.96)';
    case 'midnight':
      return 'invert(0.96) hue-rotate(180deg) brightness(0.92) contrast(1.06)';
    default:
      return 'none';
  }
}

/**
 * Lazily imports `pdfjs-dist` with local same-origin worker configuration and loads a Blob/File.
 */
export async function loadPdfDocument(file: Blob | File): Promise<LoadedPdfHandle> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;

  const loadingTask = pdfjs.getDocument({
    data: bytes,
    useSystemFonts: false,
  });

  try {
    const pdf = await loadingTask.promise;
    return { pdfjs, loadingTask, pdf };
  } catch (error) {
    await loadingTask.destroy?.().catch(() => undefined);
    throw error;
  }
}

/**
 * Classifies PDF loading failures into the reader's standard error taxonomy.
 */
export function classifyPdfLoadError(error: unknown): ReaderLoadError {
  const message = error instanceof Error ? error.message : 'Failed to load PDF file.';
  const name =
    error && typeof error === 'object' && 'name' in error && typeof error.name === 'string'
      ? error.name
      : '';
  if (name === 'PasswordException' || /password|drm|encrypt/i.test(message)) {
    return { code: 'DRM_PROTECTED', message };
  }
  return { code: 'RENDER_FAILED', message };
}

async function resolveOutlineDestPage(
  pdf: PDFDocumentProxy,
  dest: string | Array<unknown> | null | undefined
): Promise<number | null> {
  if (!dest) {
    return null;
  }
  try {
    const resolved = typeof dest === 'string' ? await pdf.getDestination(dest) : dest;
    if (!Array.isArray(resolved) || resolved.length === 0) {
      return null;
    }
    const target = resolved[0];
    if (typeof target === 'number' && Number.isFinite(target)) {
      return clampPdfPage(target + 1, pdf.numPages);
    }
    if (target && typeof target === 'object' && 'num' in target && 'gen' in target) {
      const pageIndex = await pdf.getPageIndex(target as { num: number; gen: number });
      return clampPdfPage(pageIndex + 1, pdf.numPages);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Flattens a PDF outline tree into `ReaderTocItem[]` backed by `pdf-page:<N>` hrefs.
 */
export async function flattenPdfOutline(
  pdf: PDFDocumentProxy,
  maxItems = PDF_OUTLINE_MAX_ITEMS
): Promise<ReaderTocItem[]> {
  const outline = await pdf.getOutline().catch(() => null);
  if (!Array.isArray(outline) || outline.length === 0) {
    return [];
  }

  let count = 0;
  const convert = async (nodes: readonly RawPdfOutlineNode[]): Promise<ReaderTocItem[]> => {
    const result: ReaderTocItem[] = [];
    for (const node of nodes) {
      if (count >= maxItems) {
        break;
      }
      const label = typeof node?.title === 'string' ? node.title.trim() : '';
      const pageNum = await resolveOutlineDestPage(pdf, node?.dest);
      const subitems =
        Array.isArray(node?.items) && node.items.length > 0 ? await convert(node.items) : undefined;
      if (label) {
        count++;
        result.push({
          label,
          href: encodePdfPageCfi(pageNum ?? 1),
          ...(subitems && subitems.length > 0 ? { subitems } : {}),
        });
      } else if (subitems && subitems.length > 0) {
        result.push(...subitems);
      }
    }
    return result;
  };

  return convert(outline as RawPdfOutlineNode[]);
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
