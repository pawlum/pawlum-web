import { Book } from '@domain/books/models/book.model';
import { EreaderImportedBook } from '../models/ereader-import.model';

/**
 * Computes the next reading progress & status for a linked existing book,
 * honoring the non-regressive guard so stale eReader files never downgrade progress.
 */
export function computeProgressUpdate(
  existing: Book,
  imported: EreaderImportedBook,
  nonRegressive: boolean
): Partial<Book> | null {
  const hasProgressData =
    imported.percentFinished !== undefined ||
    imported.currentPage !== undefined ||
    imported.readStatus !== undefined;

  if (!hasProgressData && (!imported.totalPages || existing.totalPages > 0)) {
    return null;
  }

  const effectiveTotalPages =
    existing.totalPages > 0 ? existing.totalPages : (imported.totalPages ?? 0);

  let nextPage = existing.currentPage;
  if (imported.percentFinished !== undefined && effectiveTotalPages > 0) {
    nextPage = Math.max(
      0,
      Math.min(effectiveTotalPages, Math.round(effectiveTotalPages * imported.percentFinished))
    );
  } else if (imported.currentPage !== undefined) {
    nextPage =
      effectiveTotalPages > 0
        ? Math.max(0, Math.min(effectiveTotalPages, imported.currentPage))
        : Math.max(0, imported.currentPage);
  }

  const currentRatio = existing.totalPages > 0 ? existing.currentPage / existing.totalPages : 0;
  const isPercentHigher =
    imported.percentFinished !== undefined && imported.percentFinished > currentRatio + 0.0001;

  let shouldUpdatePage = nextPage !== existing.currentPage;
  if (nonRegressive && shouldUpdatePage) {
    if (
      nextPage < existing.currentPage ||
      (nextPage === existing.currentPage && !isPercentHigher)
    ) {
      shouldUpdatePage = false;
      nextPage = existing.currentPage;
    }
  }

  let nextStatus = existing.status;
  if (imported.readStatus) {
    const rank: Record<Book['status'], number> = {
      pending: 0,
      discarded: 0,
      reading: 1,
      abandoned: 1,
      completed: 2,
    };
    const candidateStatus: Book['status'] = imported.readStatus;
    if (!nonRegressive || rank[candidateStatus] > rank[existing.status]) {
      nextStatus = candidateStatus;
    }
  } else if (nextPage > 0 && existing.status === 'pending') {
    nextStatus = 'reading';
  }

  const nextTotalPages =
    existing.totalPages === 0 && effectiveTotalPages > 0
      ? effectiveTotalPages
      : existing.totalPages;

  if (
    nextPage === existing.currentPage &&
    nextStatus === existing.status &&
    nextTotalPages === existing.totalPages
  ) {
    return null;
  }

  return {
    totalPages: nextTotalPages,
    currentPage: nextPage,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  };
}
