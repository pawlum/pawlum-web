import { extractYearFromIsoPrefix } from '../../../core/utils/temporal-bounds.utils';
import { Book } from '@domain/books/models/book.model';
import {
  CatalogCoverFilter,
  CatalogFilterCriteria,
  CatalogMetadataFilter,
  CatalogSagaScope,
} from '../models/catalog-filter.model';
import { matchesBookFormats } from '@domain/books/utils/book-format.utils';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import { normalizeShelfKey } from '@domain/books/utils/tag-normalization.utils';
import { matchesGenreToken } from '@domain/books/utils/genre-taxonomy.utils';
import { isValidIsbn } from './isbn.utils';
export function matchesNormalizedSearch(book: Book, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  if (normalizeSearchText(book.title).includes(normalizedQuery)) return true;
  if (normalizeSearchText(book.author).includes(normalizedQuery)) return true;
  const seriesName = normalizeSearchText(book.series?.name ?? book.seriesInfo?.seriesName);
  return seriesName.includes(normalizedQuery);
}

export function matchesSearch(book: Book, query: string): boolean {
  return matchesNormalizedSearch(book, normalizeSearchText(query));
}

export function matchesRating(rating: number | undefined | null, minRating: number): boolean {
  if (minRating <= 0) return true;
  if (rating === undefined || rating === null || Number.isNaN(rating) || rating <= 0) return false;
  const threshold = minRating <= 5 ? minRating * 2 : minRating;
  return rating >= threshold;
}

export function matchesSeries(book: Book, seriesId?: string): boolean {
  if (!seriesId || !seriesId.trim()) return true;
  const target = seriesId.trim().toLowerCase();
  const bookSeriesId = book.series?.id?.toLowerCase();
  const bookSeriesName = (book.series?.name ?? book.seriesInfo?.seriesName)?.toLowerCase();
  return bookSeriesId === target || bookSeriesName === target;
}

export function matchesGenres(book: Book, genres: readonly string[] = []): boolean {
  const tokens = genres.filter((raw) => raw.trim().length > 0);
  if (tokens.length === 0) return true;
  if (!book.genre || book.genre.length === 0) return false;
  return tokens.some((token) => matchesGenreToken(book.genre, token));
}

export function matchesGenre(book: Book, genre?: string): boolean {
  return genre ? matchesGenres(book, [genre]) : true;
}

export function matchesShelves(book: Book, shelves: readonly string[] = []): boolean {
  const targetKeys = new Set<string>();
  for (const rawShelf of shelves) {
    const key = normalizeShelfKey(rawShelf);
    if (key) targetKeys.add(key);
  }
  if (targetKeys.size === 0) return true;
  if (!book.shelves || book.shelves.length === 0) return false;
  return book.shelves.some((shelf) => targetKeys.has(normalizeShelfKey(shelf)));
}

export function matchesLentOnly(book: Book, lentOnly = false): boolean {
  if (!lentOnly) return true;
  return Boolean(book.loan?.borrower?.trim());
}

export function matchesPublisher(book: Book, publisher?: string): boolean {
  const target = normalizeSearchText(publisher);
  if (!target) return true;
  return normalizeSearchText(book.publisher) === target;
}

export function matchesPublicationYearRange(
  book: Book,
  minYear?: number,
  maxYear?: number
): boolean {
  const hasMin = minYear !== undefined && Number.isFinite(minYear);
  const hasMax = maxYear !== undefined && Number.isFinite(maxYear);
  if (!hasMin && !hasMax) return true;
  if (
    book.publicationYear === undefined ||
    book.publicationYear === null ||
    !Number.isFinite(book.publicationYear)
  ) {
    return false;
  }
  if (hasMin && book.publicationYear < (minYear as number)) return false;
  if (hasMax && book.publicationYear > (maxYear as number)) return false;
  return true;
}

export function matchesReadingYear(
  book: Book,
  readingYear?: number,
  bookReadingYears?: ReadonlySet<number>
): boolean {
  if (readingYear === undefined || !Number.isFinite(readingYear)) return true;
  if (bookReadingYears?.has(readingYear)) return true;
  return (
    extractYearFromIsoPrefix(book.startDate) === readingYear ||
    extractYearFromIsoPrefix(book.endDate) === readingYear
  );
}

export function matchesPageRange(book: Book, minPages?: number, maxPages?: number): boolean {
  const hasMin = minPages !== undefined && Number.isFinite(minPages);
  const hasMax = maxPages !== undefined && Number.isFinite(maxPages);
  if (!hasMin && !hasMax) return true;
  if (!Number.isFinite(book.totalPages)) return false;
  if (hasMin && book.totalPages < (minPages as number)) return false;
  if (hasMax && book.totalPages > (maxPages as number)) return false;
  return true;
}

export function matchesSagaScope(
  book: Book,
  sagaScope: CatalogSagaScope = 'all',
  seriesId?: string
): boolean {
  if (seriesId && seriesId.trim()) return matchesSeries(book, seriesId);
  if (sagaScope === 'all') return true;
  const hasSaga = Boolean(
    book.series?.id?.trim() || book.series?.name?.trim() || book.seriesInfo?.seriesName?.trim()
  );
  return sagaScope === 'in-saga' ? hasSaga : !hasSaga;
}

export function matchesCoverFilter(book: Book, coverFilter: CatalogCoverFilter = 'all'): boolean {
  if (coverFilter === 'all') return true;
  const hasCover = Boolean(book.coverUrl?.trim());
  return coverFilter === 'has-cover' ? hasCover : !hasCover;
}

export function matchesMetadataFilter(
  book: Book,
  metadataFilter: CatalogMetadataFilter = 'all'
): boolean {
  switch (metadataFilter) {
    case 'missing-isbn':
      return !book.isbn?.trim() || !isValidIsbn(book.isbn);
    case 'missing-publisher':
      return !book.publisher?.trim();
    case 'missing-year':
      return !book.publicationYear;
    case 'missing-pages':
      return book.totalPages <= 1;
    case 'unrated':
      return (
        book.rating === undefined ||
        book.rating === null ||
        Number.isNaN(book.rating) ||
        book.rating <= 0
      );
    case 'has-notes':
      return Boolean(book.notes?.trim());
    case 'all':
    default:
      return true;
  }
}

export function matchesSecondaryCriteria(
  book: Book,
  criteria: Omit<CatalogFilterCriteria, 'status'>,
  normalizedQuery: string,
  readingYearsByBook?: ReadonlyMap<string, ReadonlySet<number>>
): boolean {
  return (
    matchesNormalizedSearch(book, normalizedQuery) &&
    matchesBookFormats(book, criteria.format) &&
    matchesRating(book.rating, criteria.minRating) &&
    matchesSagaScope(book, criteria.sagaScope, criteria.seriesId) &&
    matchesGenres(book, criteria.genres) &&
    matchesPublisher(book, criteria.publisher) &&
    matchesPublicationYearRange(book, criteria.publicationYearMin, criteria.publicationYearMax) &&
    matchesReadingYear(book, criteria.readingYear, readingYearsByBook?.get(book.id)) &&
    matchesPageRange(book, criteria.pagesMin, criteria.pagesMax) &&
    matchesCoverFilter(book, criteria.coverFilter) &&
    matchesMetadataFilter(book, criteria.metadataFilter) &&
    matchesShelves(book, criteria.shelves) &&
    matchesLentOnly(book, criteria.lentOnly)
  );
}

export function filterBooks(
  books: readonly Book[],
  criteria: CatalogFilterCriteria,
  readingYearsByBook?: ReadonlyMap<string, ReadonlySet<number>>
): Book[] {
  const normalizedQuery = normalizeSearchText(criteria.searchQuery);
  return books.filter((book) => {
    if (criteria.status !== 'all' && book.status !== criteria.status) {
      return false;
    }
    return matchesSecondaryCriteria(book, criteria, normalizedQuery, readingYearsByBook);
  });
}
