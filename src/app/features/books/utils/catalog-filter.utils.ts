import { getLocaleCollator } from '../../../core/utils/date-formatter';
import { extractYearFromIsoPrefix } from '../../../core/utils/temporal-bounds.utils';
import { Book, BookStatus } from '@domain/books/models/book.model';
import {
  CatalogCoverFilter,
  CatalogFilterCriteria,
  CatalogMetadataFilter,
  CatalogSagaScope,
  CatalogSortOption,
} from '../models/catalog-filter.model';
import {
  canonicalizeBookFormat,
  getBookFormats,
  matchesBookFormats,
  matchesFormat,
} from '@domain/books/utils/book-format.utils';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
export { matchesFormat, normalizeSearchText };
import { isValidIsbn } from './isbn.utils';
import { normalizeGenreKey, normalizeShelfKey } from '@domain/books/utils/tag-normalization.utils';
import {
  matchesGenreToken,
  resolveGenreFilterIndexKey,
  resolveRootGenreId,
  toRootGenreToken,
} from '@domain/books/utils/genre-taxonomy.utils';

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

function matchesSecondaryCriteria(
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

export interface IndexedBookEntry {
  book: Book;
  titleNorm: string;
  authorNorm: string;
  seriesNorm: string;
  publisherNorm: string;
  formatsNorm: ReadonlySet<string>;
  genreKeys: ReadonlySet<string>;
  shelfKeys: ReadonlySet<string>;
}

export function buildBookSearchIndex(books: readonly Book[]): IndexedBookEntry[] {
  return books.map((book) => {
    const genreKeys = new Set<string>();
    if (book.genre && book.genre.length > 0) {
      for (const tag of book.genre) {
        const key = normalizeGenreKey(tag);
        if (key) {
          genreKeys.add(key);
        }
        const rootId = resolveRootGenreId(tag);
        if (rootId) {
          genreKeys.add(toRootGenreToken(rootId));
        }
      }
    }

    const shelfKeys = new Set<string>();
    if (book.shelves && book.shelves.length > 0) {
      for (const shelf of book.shelves) {
        const key = normalizeShelfKey(shelf);
        if (key) {
          shelfKeys.add(key);
        }
      }
    }

    return {
      book,
      titleNorm: normalizeSearchText(book.title),
      authorNorm: normalizeSearchText(book.author),
      seriesNorm: normalizeSearchText(book.series?.name ?? book.seriesInfo?.seriesName),
      publisherNorm: normalizeSearchText(book.publisher),
      formatsNorm: new Set(getBookFormats(book).map((fmt) => fmt.toLowerCase())),
      genreKeys,
      shelfKeys,
    };
  });
}

export function filterSecondaryIndexedBooks(
  indexedBooks: readonly IndexedBookEntry[],
  criteria: Omit<CatalogFilterCriteria, 'status'>,
  readingYearsByBook?: ReadonlyMap<string, ReadonlySet<number>>
): Book[] {
  const normalizedQuery = normalizeSearchText(criteria.searchQuery);
  const normalizedFormat =
    criteria.format && criteria.format !== 'all'
      ? canonicalizeBookFormat(criteria.format).toLowerCase()
      : '';
  const normalizedPublisher = normalizeSearchText(criteria.publisher);
  const targetGenreKeys = new Set<string>();
  for (const rawGenre of criteria.genres) {
    const key = resolveGenreFilterIndexKey(rawGenre);
    if (key) {
      targetGenreKeys.add(key);
    }
  }
  const targetShelfKeys = new Set<string>();
  for (const rawShelf of criteria.shelves ?? []) {
    const key = normalizeShelfKey(rawShelf);
    if (key) {
      targetShelfKeys.add(key);
    }
  }

  const result: Book[] = [];
  for (const entry of indexedBooks) {
    const { book } = entry;
    if (
      normalizedQuery &&
      !entry.titleNorm.includes(normalizedQuery) &&
      !entry.authorNorm.includes(normalizedQuery) &&
      !entry.seriesNorm.includes(normalizedQuery)
    ) {
      continue;
    }
    if (normalizedFormat && !entry.formatsNorm.has(normalizedFormat)) {
      continue;
    }
    if (normalizedPublisher && entry.publisherNorm !== normalizedPublisher) {
      continue;
    }
    if (targetGenreKeys.size > 0) {
      let hasGenre = false;
      for (const targetKey of targetGenreKeys) {
        if (entry.genreKeys.has(targetKey)) {
          hasGenre = true;
          break;
        }
      }
      if (!hasGenre) {
        continue;
      }
    }
    if (!matchesRating(book.rating, criteria.minRating)) {
      continue;
    }
    if (!matchesSagaScope(book, criteria.sagaScope, criteria.seriesId)) {
      continue;
    }
    if (
      !matchesPublicationYearRange(book, criteria.publicationYearMin, criteria.publicationYearMax)
    ) {
      continue;
    }
    if (!matchesReadingYear(book, criteria.readingYear, readingYearsByBook?.get(book.id))) {
      continue;
    }
    if (!matchesPageRange(book, criteria.pagesMin, criteria.pagesMax)) {
      continue;
    }
    if (!matchesCoverFilter(book, criteria.coverFilter)) {
      continue;
    }
    if (!matchesMetadataFilter(book, criteria.metadataFilter)) {
      continue;
    }
    if (targetShelfKeys.size > 0) {
      let hasShelf = false;
      for (const targetKey of targetShelfKeys) {
        if (entry.shelfKeys.has(targetKey)) {
          hasShelf = true;
          break;
        }
      }
      if (!hasShelf) {
        continue;
      }
    }
    if (!matchesLentOnly(book, criteria.lentOnly)) {
      continue;
    }
    result.push(book);
  }
  return result;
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

export function sortBooks(
  books: readonly Book[],
  sortOption: CatalogSortOption,
  locale = 'es-ES'
): Book[] {
  const result = [...books];
  const collator = getLocaleCollator(locale);
  const baseCollator = getLocaleCollator(locale, { sensitivity: 'base' });

  let timestampByBook: Map<Book, number> | null = null;
  if (sortOption === 'recent') {
    timestampByBook = new Map<Book, number>();
    for (const book of result) {
      const rawDate = book.updatedAt || book.createdAt;
      const parsed = rawDate ? Date.parse(rawDate) : 0;
      timestampByBook.set(book, Number.isNaN(parsed) ? 0 : parsed);
    }
  }

  return result.sort((a, b) => {
    switch (sortOption) {
      case 'recent': {
        const timeA = timestampByBook?.get(a) ?? 0;
        const timeB = timestampByBook?.get(b) ?? 0;
        if (timeB !== timeA) return timeB - timeA;
        return collator.compare(a.title, b.title) || collator.compare(a.id, b.id);
      }
      case 'title-asc':
        return baseCollator.compare(a.title, b.title) || collator.compare(a.id, b.id);
      case 'title-desc':
        return baseCollator.compare(b.title, a.title) || collator.compare(b.id, a.id);
      case 'author-asc':
        return (
          baseCollator.compare(a.author, b.author) ||
          baseCollator.compare(a.title, b.title) ||
          collator.compare(a.id, b.id)
        );
      case 'rating-desc': {
        const hasRatingA =
          a.rating !== undefined && a.rating !== null && !Number.isNaN(a.rating) && a.rating > 0;
        const hasRatingB =
          b.rating !== undefined && b.rating !== null && !Number.isNaN(b.rating) && b.rating > 0;
        if (hasRatingA && !hasRatingB) return -1;
        if (!hasRatingA && hasRatingB) return 1;
        if (hasRatingA && hasRatingB) {
          const diff = (b.rating as number) - (a.rating as number);
          if (diff !== 0) return diff;
        }
        return collator.compare(a.title, b.title) || collator.compare(a.id, b.id);
      }
      case 'progress-desc': {
        const progressA = a.totalPages > 0 ? a.currentPage / a.totalPages : 0;
        const progressB = b.totalPages > 0 ? b.currentPage / b.totalPages : 0;
        if (progressB !== progressA) return progressB - progressA;
        return collator.compare(a.title, b.title) || collator.compare(a.id, b.id);
      }
      case 'pages-desc': {
        if (b.totalPages !== a.totalPages) return b.totalPages - a.totalPages;
        return collator.compare(a.title, b.title) || collator.compare(a.id, b.id);
      }
      default:
        return 0;
    }
  });
}

export function computeStatusCounts(
  books: readonly Book[],
  criteria?: Omit<CatalogFilterCriteria, 'status'>,
  readingYearsByBook?: ReadonlyMap<string, ReadonlySet<number>>
): Record<BookStatus | 'all', number> {
  const counts: Record<BookStatus | 'all', number> = {
    all: 0,
    pending: 0,
    reading: 0,
    completed: 0,
    abandoned: 0,
    discarded: 0,
  };
  const normalizedQuery = criteria ? normalizeSearchText(criteria.searchQuery) : '';

  for (const book of books) {
    if (
      criteria &&
      !matchesSecondaryCriteria(book, criteria, normalizedQuery, readingYearsByBook)
    ) {
      continue;
    }
    counts.all++;
    if (book.status in counts) {
      counts[book.status]++;
    }
  }
  return counts;
}

export function countActiveSecondaryFilters(criteria: CatalogFilterCriteria): number {
  let count = 0;
  if (criteria.format && criteria.format !== 'all') count++;
  if (criteria.minRating > 0) count++;
  if (criteria.seriesId && criteria.seriesId.trim().length > 0) count++;
  else if (criteria.sagaScope && criteria.sagaScope !== 'all') count++;

  if (criteria.genres.length > 0) {
    const uniqueGenreKeys = new Set<string>();
    for (const rawGenre of criteria.genres) {
      const key = normalizeGenreKey(rawGenre);
      if (key) uniqueGenreKeys.add(key);
    }
    count += uniqueGenreKeys.size;
  }

  if (criteria.publisher && criteria.publisher.trim().length > 0) count++;
  if (
    (criteria.publicationYearMin !== undefined && Number.isFinite(criteria.publicationYearMin)) ||
    (criteria.publicationYearMax !== undefined && Number.isFinite(criteria.publicationYearMax))
  ) {
    count++;
  }
  if (criteria.readingYear !== undefined && Number.isFinite(criteria.readingYear)) count++;
  if (
    (criteria.pagesMin !== undefined && Number.isFinite(criteria.pagesMin)) ||
    (criteria.pagesMax !== undefined && Number.isFinite(criteria.pagesMax))
  ) {
    count++;
  }
  if (criteria.coverFilter && criteria.coverFilter !== 'all') count++;
  if (criteria.metadataFilter && criteria.metadataFilter !== 'all') count++;
  if (criteria.shelves && criteria.shelves.length > 0) {
    const uniqueShelfKeys = new Set<string>();
    for (const rawShelf of criteria.shelves) {
      const key = normalizeShelfKey(rawShelf);
      if (key) uniqueShelfKeys.add(key);
    }
    count += uniqueShelfKeys.size;
  }
  if (criteria.lentOnly) count++;
  return count;
}

export function countActiveFilters(criteria: CatalogFilterCriteria): number {
  let count = countActiveSecondaryFilters(criteria);
  if (criteria.status && criteria.status !== 'all') count++;
  if (criteria.searchQuery && criteria.searchQuery.trim().length > 0) count++;
  return count;
}
