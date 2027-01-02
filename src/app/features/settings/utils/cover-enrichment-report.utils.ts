import { isValidIsbn } from '../../books/utils/isbn.utils';
import { Book } from '@domain/books/models/book.model';
import {
  CoverEnrichmentFailureReason,
  CoverEnrichmentSkippedItem,
  CoverEnrichmentUpdatedField,
  CoverEnrichmentUpdatedItem,
  MissingCoverSummary,
} from '../models/cover-enrichment.model';

export function computeMissingCoverSummary(allBooks: readonly Book[]): MissingCoverSummary {
  const booksWithoutCovers: Book[] = [];
  const booksWithIsbn: Book[] = [];
  const booksWithoutIsbn: Book[] = [];
  const incompleteBooks: Book[] = [];

  let missingPagesCount = 0;
  let missingYearCount = 0;
  let missingPublisherCount = 0;
  let missingIsbnCount = 0;
  let missingSynopsisCount = 0;
  let missingGenreCount = 0;

  for (const book of allBooks) {
    const missingCover = !book.coverUrl?.trim();
    const hasValidIsbn = Boolean(book.isbn && isValidIsbn(book.isbn));
    const missingPages = book.totalPages <= 1;
    const missingYear = !book.publicationYear;
    const missingPublisher = !book.publisher?.trim();
    const missingIsbn = !hasValidIsbn;
    const missingSynopsis = !book.synopsis?.trim();
    const missingGenre = !book.genre?.length;

    if (missingCover) {
      booksWithoutCovers.push(book);
      if (hasValidIsbn) booksWithIsbn.push(book);
      else booksWithoutIsbn.push(book);
    }

    if (missingPages) missingPagesCount++;
    if (missingYear) missingYearCount++;
    if (missingPublisher) missingPublisherCount++;
    if (missingIsbn) missingIsbnCount++;
    if (missingSynopsis) missingSynopsisCount++;
    if (missingGenre) missingGenreCount++;

    if (
      missingCover ||
      missingPages ||
      missingYear ||
      missingPublisher ||
      missingIsbn ||
      missingSynopsis ||
      missingGenre
    ) {
      incompleteBooks.push(book);
    }
  }

  return {
    totalMissing: booksWithoutCovers.length,
    withValidIsbnCount: booksWithIsbn.length,
    withoutValidIsbnCount: booksWithoutIsbn.length,
    booksWithIsbn,
    booksWithoutIsbn,
    totalIncomplete: incompleteBooks.length,
    missingCoverCount: booksWithoutCovers.length,
    missingPagesCount,
    missingYearCount,
    missingPublisherCount,
    missingIsbnCount,
    missingSynopsisCount,
    missingGenreCount,
    incompleteBooks,
  };
}

export function appendUpdatedEnrichmentItem(
  existing: CoverEnrichmentUpdatedItem[],
  book: Book,
  updatedFields: CoverEnrichmentUpdatedField[]
): CoverEnrichmentUpdatedItem[] {
  if (updatedFields.length === 0) return existing;

  const index = existing.findIndex((item) => item.bookId === book.id);
  if (index === -1) {
    return [
      ...existing,
      {
        bookId: book.id,
        title: book.title,
        author: book.author,
        ...(book.isbn ? { isbn: book.isbn } : {}),
        updatedFields,
      },
    ];
  }

  const current = existing[index];
  const mergedFields = Array.from(new Set([...current.updatedFields, ...updatedFields]));
  const nextItem: CoverEnrichmentUpdatedItem = {
    ...current,
    ...(book.isbn ? { isbn: book.isbn } : {}),
    updatedFields: mergedFields,
  };
  return existing.map((item, i) => (i === index ? nextItem : item));
}

export function createSkippedEnrichmentItem(
  book: Book,
  reason: CoverEnrichmentFailureReason
): CoverEnrichmentSkippedItem {
  return {
    bookId: book.id,
    title: book.title,
    author: book.author,
    ...(book.isbn ? { isbn: book.isbn } : {}),
    reason,
  };
}
