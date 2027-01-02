import { getLocaleCollator } from '../../../core/utils/date-formatter';
import { Book, BookStatus } from '@domain/books/models/book.model';
import { CatalogFilterCriteria, CatalogSortOption } from '../models/catalog-filter.model';
import { getBookFormats } from '@domain/books/utils/book-format.utils';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import { normalizeGenreKey, normalizeShelfKey } from '@domain/books/utils/tag-normalization.utils';
import { resolveRootGenreId, toRootGenreToken } from '@domain/books/utils/genre-taxonomy.utils';
import { matchesSecondaryCriteria } from './catalog-filter-matchers.utils';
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
