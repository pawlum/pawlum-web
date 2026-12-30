import { compareLexicographic } from '@core/utils/date-formatter';
import { Book, BookStatus } from '@domain/books/models/book.model';
import { EbookPageAnchor } from '@domain/books/models/ebook.model';

export const MAX_EBOOK_PAGE_ANCHORS = 20;
const ANCHOR_FRACTION_DEDUP_TOLERANCE = 0.005;
const ANCHOR_EXACT_MATCH_TOLERANCE = 1e-4;

/**
 * Projects a normalized eBook reading fraction (0..1) onto the book's physical page count
 * without ever mutating `totalPages`.
 */
export function projectFractionToPage(fraction: number, totalPages: number): number {
  if (!Number.isFinite(totalPages) || totalPages <= 0) {
    return 0;
  }
  if (!Number.isFinite(fraction) || fraction <= 0) {
    return 0;
  }
  const clampedFraction = Math.min(1, fraction);
  if (clampedFraction >= 0.99) {
    return totalPages;
  }
  return Math.min(totalPages, Math.max(0, Math.round(clampedFraction * totalPages)));
}

/**
 * Inserts or replaces a physical-page calibration anchor, keeping the list sorted by fraction,
 * monotonically non-decreasing in `physicalPage`, and capped at `MAX_EBOOK_PAGE_ANCHORS`
 * (evicting the oldest interior anchor when exceeded).
 */
export function upsertPageAnchor(
  anchors: readonly EbookPageAnchor[] | undefined,
  newAnchor: EbookPageAnchor,
  totalPages: number
): EbookPageAnchor[] {
  const maxPage = Number.isFinite(totalPages) && totalPages > 0 ? Math.round(totalPages) : 100_000;
  const candidate: EbookPageAnchor = {
    fraction: Number.isFinite(newAnchor.fraction)
      ? Math.min(1, Math.max(0, newAnchor.fraction))
      : 0,
    physicalPage: Number.isFinite(newAnchor.physicalPage)
      ? Math.min(maxPage, Math.max(0, Math.round(newAnchor.physicalPage)))
      : 0,
    updatedAt: newAnchor.updatedAt || new Date().toISOString(),
  };

  const filtered = (anchors ?? [])
    .filter((anchor) => Number.isFinite(anchor.fraction) && Number.isFinite(anchor.physicalPage))
    .filter(
      (anchor) =>
        Math.abs(anchor.fraction - candidate.fraction) > ANCHOR_FRACTION_DEDUP_TOLERANCE &&
        Math.round(anchor.physicalPage) !== candidate.physicalPage
    )
    .map((anchor) => ({
      fraction: Math.min(1, Math.max(0, anchor.fraction)),
      physicalPage: Math.min(maxPage, Math.max(0, Math.round(anchor.physicalPage))),
      updatedAt: anchor.updatedAt,
    }));

  const combined = [...filtered, candidate].sort((a, b) =>
    a.fraction !== b.fraction
      ? a.fraction - b.fraction
      : compareLexicographic(a.updatedAt, b.updatedAt)
  );

  // Preserve the newly added anchor verbatim by clamping older conflicting neighbors.
  const candidateIndex = combined.indexOf(candidate);
  for (let i = 0; i < candidateIndex; i++) {
    if (combined[i].physicalPage > candidate.physicalPage) {
      combined[i] = { ...combined[i], physicalPage: candidate.physicalPage };
    }
  }
  for (let i = candidateIndex + 1; i < combined.length; i++) {
    if (combined[i].physicalPage < candidate.physicalPage) {
      combined[i] = { ...combined[i], physicalPage: candidate.physicalPage };
    }
  }

  // Ensure full monotonic non-decreasing order across all anchors.
  for (let i = 1; i < combined.length; i++) {
    if (combined[i].physicalPage < combined[i - 1].physicalPage) {
      combined[i] = { ...combined[i], physicalPage: combined[i - 1].physicalPage };
    }
  }

  while (combined.length > MAX_EBOOK_PAGE_ANCHORS) {
    let evictIndex = -1;
    let oldestTime = '';
    const startIdx = combined.length > 2 ? 1 : 0;
    const endIdx = combined.length > 2 ? combined.length - 1 : combined.length;

    for (let i = startIdx; i < endIdx; i++) {
      if (combined[i] === candidate) {
        continue;
      }
      if (evictIndex === -1 || compareLexicographic(combined[i].updatedAt, oldestTime) < 0) {
        evictIndex = i;
        oldestTime = combined[i].updatedAt;
      }
    }

    if (evictIndex === -1) {
      evictIndex = combined.findIndex((item) => item !== candidate);
    }
    if (evictIndex === -1) {
      break;
    }
    combined.splice(evictIndex, 1);
  }

  return combined;
}

/**
 * Projects a normalized eBook fraction (0..1) onto physical pages using piecewise linear
 * interpolation across calibrated `pageAnchors`. Falls back to `projectFractionToPage`
 * when no anchors are configured.
 */
export function projectFractionWithAnchors(
  fraction: number,
  totalPages: number,
  anchors?: readonly EbookPageAnchor[]
): number {
  if (!Number.isFinite(totalPages) || totalPages <= 0) {
    return 0;
  }
  if (!Number.isFinite(fraction) || fraction <= 0) {
    return 0;
  }
  if (!anchors?.length) {
    return projectFractionToPage(fraction, totalPages);
  }

  const clampedFraction = Math.min(1, fraction);
  if (clampedFraction >= 0.99) {
    return totalPages;
  }

  const validAnchors = anchors
    .filter((anchor) => Number.isFinite(anchor.fraction) && Number.isFinite(anchor.physicalPage))
    .map((anchor) => ({
      fraction: Math.min(1, Math.max(0, anchor.fraction)),
      physicalPage: Math.min(totalPages, Math.max(0, Math.round(anchor.physicalPage))),
    }))
    .sort((a, b) => a.fraction - b.fraction);

  if (validAnchors.length === 0) {
    return projectFractionToPage(fraction, totalPages);
  }

  for (const anchor of validAnchors) {
    if (Math.abs(clampedFraction - anchor.fraction) <= ANCHOR_EXACT_MATCH_TOLERANCE) {
      return anchor.physicalPage;
    }
  }

  // Build monotonic control points with virtual endpoints (0, 0) and (1, totalPages).
  const controlPoints: Array<{ fraction: number; physicalPage: number }> = [
    { fraction: 0, physicalPage: 0 },
  ];
  let maxPageSoFar = 0;
  for (const anchor of validAnchors) {
    if (anchor.fraction <= 0 || anchor.fraction >= 1) {
      continue;
    }
    maxPageSoFar = Math.max(maxPageSoFar, anchor.physicalPage);
    const prev = controlPoints[controlPoints.length - 1];
    if (anchor.fraction === prev.fraction) {
      controlPoints[controlPoints.length - 1] = {
        fraction: anchor.fraction,
        physicalPage: maxPageSoFar,
      };
    } else {
      controlPoints.push({ fraction: anchor.fraction, physicalPage: maxPageSoFar });
    }
  }
  controlPoints.push({ fraction: 1, physicalPage: totalPages });

  for (let i = 0; i < controlPoints.length - 1; i++) {
    const p0 = controlPoints[i];
    const p1 = controlPoints[i + 1];
    if (clampedFraction >= p0.fraction && clampedFraction <= p1.fraction) {
      const span = p1.fraction - p0.fraction;
      if (span <= 0) {
        return Math.min(totalPages, Math.max(0, p1.physicalPage));
      }
      const raw = Math.round(
        p0.physicalPage +
          ((clampedFraction - p0.fraction) / span) * (p1.physicalPage - p0.physicalPage)
      );
      const minBound = Math.min(p0.physicalPage, p1.physicalPage);
      const maxBound = Math.max(p0.physicalPage, p1.physicalPage);
      return Math.min(totalPages, Math.max(0, Math.min(maxBound, Math.max(minBound, raw))));
    }
  }

  return projectFractionToPage(fraction, totalPages);
}

/**
 * Computes non-negative pages read during an active reader session.
 */
export function computeSessionPagesDelta(startPage: number, endPage: number): number {
  const safeStart = Number.isFinite(startPage) ? Math.max(0, Math.round(startPage)) : 0;
  const safeEnd = Number.isFinite(endPage) ? Math.max(0, Math.round(endPage)) : 0;
  return Math.max(0, safeEnd - safeStart);
}

/**
 * Determines whether an active reading session has enough progress or duration
 * to be recorded as a ReadingLog entry.
 */
export function shouldFlushReadingSession(activeSeconds: number, pagesDelta: number): boolean {
  const safeSeconds = Number.isFinite(activeSeconds) ? Math.max(0, activeSeconds) : 0;
  const safePages = Number.isFinite(pagesDelta) ? Math.max(0, pagesDelta) : 0;
  return safePages >= 1 || safeSeconds >= 60;
}

/**
 * Resolves a fallback initial fraction when no exact CFI is stored yet,
 * using `ebook.progressFraction` or projecting `book.currentPage / book.totalPages`.
 */
export function resolveInitialReaderFraction(
  book: Pick<Book, 'currentPage' | 'totalPages' | 'ebook'>
): number | null {
  if (book.ebook?.lastCfi) {
    return null;
  }

  const storedFraction = book.ebook?.progressFraction;
  if (typeof storedFraction === 'number' && Number.isFinite(storedFraction) && storedFraction > 0) {
    return Math.min(1, storedFraction);
  }

  if (
    Number.isFinite(book.totalPages) &&
    book.totalPages > 0 &&
    Number.isFinite(book.currentPage) &&
    book.currentPage > 0
  ) {
    return Math.min(1, book.currentPage / book.totalPages);
  }

  return null;
}

/**
 * Computes the next book status from reader progress (`pending` -> `reading` -> `completed`).
 */
export function resolveReaderBookStatus(
  currentStatus: BookStatus,
  fraction: number,
  projectedPage: number,
  totalPages: number
): BookStatus {
  const safeFraction = Number.isFinite(fraction) ? Math.max(0, Math.min(1, fraction)) : 0;
  if (safeFraction >= 0.99 || (totalPages > 0 && projectedPage >= totalPages)) {
    return 'completed';
  }
  if (currentStatus === 'pending' && (safeFraction > 0 || projectedPage > 0)) {
    return 'reading';
  }
  return currentStatus;
}

/**
 * Builds a deterministic daily reader-session ReadingLog ID for clean same-day merging.
 */
export function formatReaderLogId(bookId: string, isoDate: string): string {
  return `reader-${bookId}-${isoDate}`.slice(0, 128);
}
