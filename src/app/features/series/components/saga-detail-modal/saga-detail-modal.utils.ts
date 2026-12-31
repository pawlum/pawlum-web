import { Book } from '@domain/books/models/book.model';
import { SagaAggregation, SeriesPublicationStatus } from '@domain/series/models/series.model';
import { SagaMetadataCandidate } from '../../models/series-metadata-lookup.model';
import { normalizeTextForComparison } from '../../../books/utils/metadata-matching.utils';

export function getBookProgressPercent(book: Book): number {
  if (book.status === 'completed') return 100;
  if (!book.totalPages || book.totalPages <= 0) return 0;
  return Math.min(100, Math.round((Math.max(0, book.currentPage) / book.totalPages) * 100));
}

export function filterLinkableBooks(books: readonly Book[], rawQuery: string): Book[] {
  const query = rawQuery.trim().toLowerCase();
  return books.filter(
    (book) =>
      !book.series?.name?.trim() &&
      (!query ||
        book.title.toLowerCase().includes(query) ||
        book.author.toLowerCase().includes(query))
  );
}

export function getMetadataVolumeUpdates(
  saga: SagaAggregation,
  candidate: SagaMetadataCandidate,
  now: string
): Book[] {
  const volumes = new Map<string, number>();
  for (const volume of candidate.volumes) {
    if (volume.volumeNumber === undefined) continue;
    const title = normalizeTextForComparison(volume.title);
    if (title && !volumes.has(title)) volumes.set(title, volume.volumeNumber);
  }
  return saga.books.flatMap((book) => {
    if (book.series?.volumeNumber != null) return [];
    const number = volumes.get(normalizeTextForComparison(book.title));
    if (number === undefined) return [];
    return [
      {
        ...book,
        series: {
          id: book.series?.id ?? saga.id,
          name: book.series?.name ?? saga.name,
          volumeNumber: number,
        },
        updatedAt: now,
      },
    ];
  });
}

export function getPublicationStatusBadgeClass(status: SeriesPublicationStatus): string {
  switch (status) {
    case 'completed':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300';
    case 'hiatus':
      return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300';
    case 'ongoing':
      return 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-300';
  }
}
