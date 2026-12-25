import { formatLocalIsoDate } from '@core/utils/date-formatter';
import { Book } from '@domain/books/models/book.model';
import { computePhysicalProgressFraction } from '@domain/books/utils/ebook-sync.utils';

export const AUDIOBOOK_SYNC_DELTA_THRESHOLD = 0.02;
export const AUDIOBOOK_COMPLETION_THRESHOLD = 0.99;
const EBOOK_CFI_STALE_THRESHOLD = 0.005;

export interface AudiobookSyncReference {
  fraction: number;
  source: 'ebook' | 'physical';
  percent: number;
}

export interface AudiobookBookProgressResult {
  updatedBook: Book;
  didChange: boolean;
  transitionedToReading: boolean;
  transitionedToCompleted: boolean;
}

function clampFraction(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.min(1, value);
}

/**
 * Computes a bounded 0..1 listening fraction from playback position and total duration.
 */
export function computeListeningFraction(
  positionSeconds: number,
  totalDurationSeconds: number
): number {
  if (!Number.isFinite(totalDurationSeconds) || totalDurationSeconds <= 0) {
    return 0;
  }
  if (!Number.isFinite(positionSeconds) || positionSeconds <= 0) {
    return 0;
  }
  return Math.min(1, Math.max(0, positionSeconds / totalDurationSeconds));
}

/**
 * Maps a normalized 0..1 fraction back to a clamped audiobook timestamp in seconds.
 */
export function resolveAudiobookSecondsFromFraction(
  fraction: number,
  totalDurationSeconds: number
): number {
  if (!Number.isFinite(totalDurationSeconds) || totalDurationSeconds <= 0) {
    return 0;
  }
  return Math.round(clampFraction(fraction) * totalDurationSeconds * 100) / 100;
}

/**
 * Projects a normalized listening fraction onto `totalPages` without ever mutating `totalPages`.
 */
export function projectAudiobookFractionToPage(fraction: number, totalPages: number): number {
  if (!Number.isFinite(totalPages) || totalPages <= 0) {
    return 0;
  }
  const clamped = clampFraction(fraction);
  if (clamped <= 0) {
    return 0;
  }
  if (clamped >= AUDIOBOOK_COMPLETION_THRESHOLD) {
    return totalPages;
  }
  return Math.min(totalPages, Math.max(0, Math.round(clamped * totalPages)));
}

/**
 * Resolves the best non-audiobook reading progress fraction (eBook first, then physical page)
 * to offer a 1-click format sync prompt inside `/listen/:id`.
 */
export function resolveBookReferenceFraction(
  book: Pick<Book, 'currentPage' | 'totalPages' | 'ebook'>
): AudiobookSyncReference | null {
  const ebookFraction = book.ebook?.progressFraction;
  if (typeof ebookFraction === 'number' && Number.isFinite(ebookFraction) && ebookFraction > 0) {
    const clamped = clampFraction(ebookFraction);
    return { fraction: clamped, source: 'ebook', percent: Math.round(clamped * 100) };
  }

  const physicalFraction = computePhysicalProgressFraction(book.currentPage, book.totalPages);
  if (physicalFraction > 0) {
    return {
      fraction: physicalFraction,
      source: 'physical',
      percent: Math.round(physicalFraction * 100),
    };
  }

  return null;
}

/**
 * Computes the absolute normalized delta between two reading/listening fractions.
 */
export function computeFormatSyncDelta(listeningFraction: number, otherFraction: number): number {
  return Math.abs(clampFraction(listeningFraction) - clampFraction(otherFraction));
}

/**
 * Returns true when switching formats should offer a 1-click sync prompt (`> 2%` delta).
 */
export function shouldOfferFormatSync(
  listeningFraction: number,
  otherFraction: number,
  threshold: number = AUDIOBOOK_SYNC_DELTA_THRESHOLD
): boolean {
  const clampedOther = clampFraction(otherFraction);
  if (clampedOther <= 0) {
    return false;
  }
  return computeFormatSyncDelta(listeningFraction, clampedOther) > threshold;
}

/**
 * Computes the updated `Book` object after audiobook playback progress changes.
 *
 * Invariants:
 * - **Never** modifies `Book.totalPages`.
 * - When `syncWithEbook` is `false`, `Book.ebook` and `Book.currentPage` remain untouched.
 * - Only transitions `pending` -> `reading` (when `positionSeconds > 0`) and
 *   `pending`/`reading` -> `completed` (when `fraction >= 0.99` or `markCompleted === true`).
 */
export function applyAudiobookProgressToBook(
  book: Book,
  positionSeconds: number,
  totalDurationSeconds: number,
  options: {
    syncWithEbook: boolean;
    allowStatusTransition?: boolean;
    hasStartedPlayback?: boolean;
    markCompleted?: boolean;
    syncedAtIso?: string;
    todayIso?: string;
  }
): AudiobookBookProgressResult {
  const allowStatus = options.allowStatusTransition !== false;
  const fraction = options.markCompleted
    ? 1
    : computeListeningFraction(positionSeconds, totalDurationSeconds);
  const nowIso = options.syncedAtIso ?? new Date().toISOString();
  const todayIso = options.todayIso ?? formatLocalIsoDate();

  let nextStatus = book.status;
  let nextStartDate = book.startDate;
  let nextEndDate = book.endDate;
  let transitionedToReading = false;
  let transitionedToCompleted = false;

  if (allowStatus) {
    const isCompletedProgress =
      options.markCompleted === true || fraction >= AUDIOBOOK_COMPLETION_THRESHOLD;
    if (isCompletedProgress && (book.status === 'pending' || book.status === 'reading')) {
      nextStatus = 'completed';
      nextStartDate = book.startDate || todayIso;
      nextEndDate = book.endDate || todayIso;
      transitionedToCompleted = true;
    } else if (
      book.status === 'pending' &&
      (options.hasStartedPlayback === true || positionSeconds > 0 || fraction > 0)
    ) {
      nextStatus = 'reading';
      nextStartDate = book.startDate || todayIso;
      transitionedToReading = true;
    }
  }

  let nextCurrentPage = book.currentPage;
  let nextEbook = book.ebook;

  if (options.syncWithEbook && (positionSeconds > 0 || fraction > 0 || options.markCompleted)) {
    // Project onto physical currentPage while strictly preserving Book.totalPages.
    const projectedPage = projectAudiobookFractionToPage(fraction, book.totalPages);
    if (book.totalPages > 0 && projectedPage !== book.currentPage) {
      nextCurrentPage = projectedPage;
    }

    if (book.ebook) {
      const prevFraction = clampFraction(book.ebook.progressFraction ?? 0);
      const movedSignificantly = Math.abs(fraction - prevFraction) > EBOOK_CFI_STALE_THRESHOLD;
      if (movedSignificantly) {
        const { lastCfi: _staleCfi, ...rest } = book.ebook;
        void _staleCfi;
        nextEbook = {
          ...rest,
          progressFraction: Math.round(fraction * 10_000) / 10_000,
          syncedFromPhysicalAt: nowIso,
        };
      }
    }
  }

  const didChange =
    nextStatus !== book.status ||
    nextStartDate !== book.startDate ||
    nextEndDate !== book.endDate ||
    nextCurrentPage !== book.currentPage ||
    nextEbook !== book.ebook;

  if (!didChange) {
    return {
      updatedBook: book,
      didChange: false,
      transitionedToReading: false,
      transitionedToCompleted: false,
    };
  }

  return {
    updatedBook: {
      ...book,
      totalPages: book.totalPages,
      currentPage: nextCurrentPage,
      status: nextStatus,
      ...(nextStartDate !== undefined ? { startDate: nextStartDate } : {}),
      ...(nextEndDate !== undefined ? { endDate: nextEndDate } : {}),
      ...(nextEbook !== undefined ? { ebook: nextEbook } : {}),
      updatedAt: nowIso,
    },
    didChange: true,
    transitionedToReading,
    transitionedToCompleted,
  };
}
