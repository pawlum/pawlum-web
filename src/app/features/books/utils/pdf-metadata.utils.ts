import { PDF_STANDARD_FONT_DATA_URL, PDF_WORKER_SRC } from '@core/utils/pdf-assets';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  EbookExtractedMetadata,
  EbookExtractorError,
  EbookTocItem,
} from '@domain/books/models/ebook.model';
import { ImageOptimizerService } from '../services/image-optimizer.service';
import { isValidPublicationYear } from './temporal-bounds.utils';

export { PDF_WORKER_SRC } from '@core/utils/pdf-assets';

const MAX_TOC_PREVIEW_ITEMS = 60;
const MAX_COVER_DIMENSION = 400;

interface PdfOutlineNode {
  title?: string;
  items?: PdfOutlineNode[];
}

function asNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Parses a year from PDF metadata dates (e.g. `D:20240512123000Z` or ISO strings).
 */
export function parsePdfDateYear(raw: unknown): number | undefined {
  const value = asNonEmptyString(raw);
  if (!value) {
    return undefined;
  }
  const match = /^D:(\d{4})/.exec(value) ?? /\b(\d{4})\b/.exec(value);
  if (!match) {
    return undefined;
  }
  const year = Number.parseInt(match[1], 10);
  return isValidPublicationYear(year) ? year : undefined;
}

function isPasswordProtectedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const name = 'name' in error && typeof error.name === 'string' ? error.name : '';
  const message = 'message' in error && typeof error.message === 'string' ? error.message : '';
  return name === 'PasswordException' || /password/i.test(message);
}

function flattenOutline(
  nodes: readonly PdfOutlineNode[] | null | undefined,
  output: EbookTocItem[]
): void {
  if (!Array.isArray(nodes) || output.length >= MAX_TOC_PREVIEW_ITEMS) {
    return;
  }
  for (const node of nodes) {
    if (output.length >= MAX_TOC_PREVIEW_ITEMS) {
      return;
    }
    const label = asNonEmptyString(node?.title);
    if (label) {
      output.push({ label });
    }
    if (Array.isArray(node?.items) && node.items.length > 0) {
      flattenOutline(node.items, output);
    }
  }
}

async function renderFirstPageCover(
  pdf: PDFDocumentProxy,
  imageOptimizer: ImageOptimizerService
): Promise<string | undefined> {
  if (typeof document === 'undefined' || pdf.numPages < 1) {
    return undefined;
  }
  const canvas = document.createElement('canvas');
  const context = canvas.getContext?.('2d');
  if (!context) {
    return undefined;
  }

  try {
    const page = await pdf.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const maxEdge = Math.max(baseViewport.width, baseViewport.height, 1);
    const scale = Math.min(1.5, MAX_COVER_DIMENSION / maxEdge);
    const viewport = page.getViewport({ scale });

    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));

    await page.render({ canvas, canvasContext: context, viewport }).promise;
    const blob = await new Promise<Blob | null>((resolve) => {
      if (typeof canvas.toBlob !== 'function') {
        resolve(null);
        return;
      }
      canvas.toBlob((result) => resolve(result), 'image/jpeg', 0.85);
    });

    if (!blob || blob.size === 0) {
      return undefined;
    }

    const coverFile = new File([blob], 'pdf-cover.jpg', { type: 'image/jpeg' });
    const optimized = await imageOptimizer.optimize(coverFile);
    return optimized || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Lazily loads `pdfjs-dist` to validate PDF encryption, extract metadata/outline,
 * and render an optional first-page cover thumbnail strictly offline & same-origin.
 */
export async function extractPdfMetadata(
  file: File,
  imageOptimizer: ImageOptimizerService
): Promise<EbookExtractedMetadata> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;

  const loadingTask = pdfjs.getDocument({
    data: bytes,
    useSystemFonts: false,
    standardFontDataUrl: PDF_STANDARD_FONT_DATA_URL,
  });

  let pdf: PDFDocumentProxy | undefined;
  try {
    pdf = await loadingTask.promise;
    const metaResult = await pdf.getMetadata().catch(() => null);
    const info = (metaResult?.info ?? {}) as Record<string, unknown>;

    const title = asNonEmptyString(info['Title']);
    const author = asNonEmptyString(info['Author']);
    const publisher = asNonEmptyString(info['Producer']) ?? asNonEmptyString(info['Creator']);
    const publicationYear =
      parsePdfDateYear(info['CreationDate']) ?? parsePdfDateYear(info['ModDate']);
    const description = asNonEmptyString(info['Subject']);
    const estimatedPages = Math.max(1, pdf.numPages || 1);

    const toc: EbookTocItem[] = [];
    const outline = await pdf.getOutline().catch(() => null);
    flattenOutline(outline as PdfOutlineNode[] | null, toc);

    const coverDataUrl = await renderFirstPageCover(pdf, imageOptimizer);

    return {
      format: 'pdf',
      ...(title ? { title } : {}),
      ...(author ? { author } : {}),
      ...(publisher ? { publisher } : {}),
      ...(publicationYear !== undefined ? { publicationYear } : {}),
      ...(description ? { description } : {}),
      estimatedPages,
      ...(toc.length > 0 ? { totalChapters: toc.length, toc } : {}),
      ...(coverDataUrl ? { coverDataUrl } : {}),
    };
  } catch (error: unknown) {
    if (error instanceof EbookExtractorError) {
      throw error;
    }
    if (isPasswordProtectedError(error)) {
      throw new EbookExtractorError(
        'DRM_PROTECTED',
        'This PDF file is password-protected or encrypted. Only DRM-free PDFs are supported.'
      );
    }
    const message = error instanceof Error ? error.message : 'Failed to parse PDF metadata.';
    throw new EbookExtractorError('EXTRACTION_FAILED', message);
  } finally {
    await loadingTask.destroy?.();
  }
}
