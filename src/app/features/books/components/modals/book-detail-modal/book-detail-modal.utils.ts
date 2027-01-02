import { Book, ReadingLog } from '@domain/books/models/book.model';
import { projectFractionWithAnchors } from '@features/reader/utils/reader-progress.utils';

export function sortBookLogs(logs: readonly ReadingLog[], bookId: string): ReadingLog[] {
  return logs
    .filter((log) => log.bookId === bookId)
    .sort((a, b) => {
      if (a.date !== b.date) return a.date > b.date ? -1 : 1;
      if (a.createdAt !== b.createdAt) return a.createdAt > b.createdAt ? -1 : 1;
      return 0;
    });
}

export function getBookProgressPercentage(book?: Book): number {
  if (!book || book.totalPages <= 0) return 0;
  return Math.min(100, Math.round((book.currentPage / book.totalPages) * 100));
}

export function getEbookSyncSummary(
  book?: Book
): { percent: number; projectedPage: number | null } | null {
  const fraction = book?.ebook?.progressFraction;
  if (typeof fraction !== 'number' || !Number.isFinite(fraction)) return null;
  const clamped = Math.max(0, Math.min(1, fraction));
  return {
    percent: Math.round(clamped * 100),
    projectedPage:
      book && book.totalPages > 0
        ? projectFractionWithAnchors(clamped, book.totalPages, book.ebook?.pageAnchors)
        : null,
  };
}
