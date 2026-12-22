import { getLocaleCollator } from '../../../core/utils/date-formatter';
import { Book } from '@domain/books/models/book.model';
import { resolveGenreEntry } from '@domain/books/utils/genre-taxonomy.utils';
import { normalizeBookRating } from '../../books/utils/book-form.utils';
import { AnalyticsDrilldownFilter, AnalyticsDrilldownItem } from '../models/analytics.model';
import { classifyLengthBucket, classifyPublicationEra } from './analytics-metrics.utils';
import { HybridDataset, mapAnalyticsFormatKeys } from './analytics-period.utils';

function toDrilldownItem(
  book: Book,
  pagesInContext?: number,
  minutesInContext?: number,
  isEstimated?: boolean
): AnalyticsDrilldownItem {
  const sagaId = book.series?.id?.trim() || undefined;
  const sagaName = book.series?.name?.trim() || undefined;
  return {
    book,
    ...(pagesInContext !== undefined && pagesInContext > 0 ? { pagesInContext } : {}),
    ...(minutesInContext !== undefined && minutesInContext > 0 ? { minutesInContext } : {}),
    ...(isEstimated !== undefined ? { isEstimated } : {}),
    ...(sagaId ? { sagaId } : {}),
    ...(sagaName ? { sagaName } : {}),
  };
}

/**
 * Resolves drill-down books enriched with contextual metrics (pages, time, estimated flag, saga).
 */
export function getAnalyticsDrilldownItems(
  filter: AnalyticsDrilldownFilter,
  dataset: HybridDataset,
  refDate: Date,
  locale: 'es' | 'en' = 'es'
): AnalyticsDrilldownItem[] {
  const {
    periodBooks,
    allBooks,
    periodEntries,
    periodLogs,
    completedBooksInPeriod,
    pagesByBookInPeriod,
  } = dataset;

  const mapPeriodBooks = (books: readonly Book[]): AnalyticsDrilldownItem[] =>
    books.map((book) => toDrilldownItem(book, pagesByBookInPeriod.get(book.id)));

  switch (filter.kind) {
    case 'genre': {
      const targetEntry = resolveGenreEntry(filter.genre, locale);
      const targetKey = targetEntry.rootId
        ? `root:${targetEntry.rootId}`
        : `raw:${targetEntry.normalizedRawKey}`;
      return mapPeriodBooks(
        periodBooks.filter((book) =>
          (book.genre ?? []).some((g) => {
            const entry = resolveGenreEntry(g, locale);
            const key = entry.rootId ? `root:${entry.rootId}` : `raw:${entry.normalizedRawKey}`;
            return key === targetKey;
          })
        )
      );
    }
    case 'author': {
      const target = filter.author.trim().toLowerCase();
      return mapPeriodBooks(
        periodBooks.filter((book) => book.author.trim().toLowerCase() === target)
      );
    }
    case 'format':
      return mapPeriodBooks(
        periodBooks.filter((book) => mapAnalyticsFormatKeys(book).includes(filter.formatKey))
      );
    case 'status':
      return mapPeriodBooks(periodBooks.filter((book) => book.status === filter.status));
    case 'rating-bucket':
      return mapPeriodBooks(
        periodBooks.filter((book) => {
          const rating = normalizeBookRating(book.rating);
          return rating !== undefined && rating > 0 && rating >= filter.min && rating <= filter.max;
        })
      );
    case 'length-bucket':
      return mapPeriodBooks(
        periodBooks.filter((book) => classifyLengthBucket(book.totalPages) === filter.bucket)
      );
    case 'era': {
      const maxAllowedYear = refDate.getFullYear() + 2;
      return mapPeriodBooks(
        periodBooks.filter(
          (book) =>
            book.publicationYear !== undefined &&
            Number.isFinite(book.publicationYear) &&
            book.publicationYear > 0 &&
            book.publicationYear <= maxAllowedYear &&
            classifyPublicationEra(book.publicationYear) === filter.era
        )
      );
    }
    case 'date': {
      const pagesByBook = new Map<string, number>();
      const hasExplicitByBook = new Map<string, boolean>();
      const hasInferredByBook = new Map<string, boolean>();
      const minutesByBook = new Map<string, number>();
      const bookIds = new Set<string>();

      for (const entry of periodEntries) {
        if (entry.date !== filter.date || entry.pages <= 0) continue;
        bookIds.add(entry.bookId);
        pagesByBook.set(entry.bookId, (pagesByBook.get(entry.bookId) ?? 0) + entry.pages);
        if (entry.isInferred) {
          hasInferredByBook.set(entry.bookId, true);
        } else {
          hasExplicitByBook.set(entry.bookId, true);
        }
      }

      for (const parsed of periodLogs) {
        if (parsed.isoDate !== filter.date) continue;
        const mins = parsed.log.timeSpentMinutes ?? 0;
        if (mins > 0) {
          bookIds.add(parsed.log.bookId);
          minutesByBook.set(parsed.log.bookId, (minutesByBook.get(parsed.log.bookId) ?? 0) + mins);
        }
      }

      for (const item of completedBooksInPeriod) {
        if (item.completionIso === filter.date) {
          bookIds.add(item.book.id);
        }
      }

      const collator = getLocaleCollator();
      const matched = allBooks.filter((book) => bookIds.has(book.id));
      return matched
        .map((book) => {
          const pages = pagesByBook.get(book.id);
          const minutes = minutesByBook.get(book.id);
          const isEstimated =
            pages !== undefined &&
            pages > 0 &&
            hasInferredByBook.get(book.id) === true &&
            hasExplicitByBook.get(book.id) !== true;
          return toDrilldownItem(book, pages, minutes, isEstimated ? true : undefined);
        })
        .sort(
          (a, b) =>
            (b.pagesInContext ?? 0) - (a.pagesInContext ?? 0) ||
            (b.minutesInContext ?? 0) - (a.minutesInContext ?? 0) ||
            collator.compare(a.book.title, b.book.title)
        );
    }
    case 'publisher': {
      const target = filter.publisher.trim().toLowerCase();
      return mapPeriodBooks(
        periodBooks.filter((book) => (book.publisher?.trim().toLowerCase() ?? '') === target)
      );
    }
    case 'book-ids': {
      const byId = new Map(allBooks.map((book) => [book.id, book]));
      return filter.bookIds
        .map((id) => byId.get(id))
        .filter((book): book is Book => book !== undefined)
        .map((book) => toDrilldownItem(book, pagesByBookInPeriod.get(book.id)));
    }
  }
}

export function getAnalyticsDrilldownBooks(
  filter: AnalyticsDrilldownFilter,
  dataset: HybridDataset,
  refDate: Date,
  locale: 'es' | 'en' = 'es'
): Book[] {
  return getAnalyticsDrilldownItems(filter, dataset, refDate, locale).map((item) => item.book);
}
