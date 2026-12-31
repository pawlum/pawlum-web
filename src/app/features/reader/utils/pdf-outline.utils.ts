import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { ReaderTocItem } from '../models/reader.model';
import { clampPdfPage, encodePdfPageCfi } from './pdf-reader-helpers.utils';

const PDF_OUTLINE_MAX_ITEMS = 150;

interface RawPdfOutlineNode {
  title?: string;
  dest?: string | Array<unknown> | null;
  items?: RawPdfOutlineNode[];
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
