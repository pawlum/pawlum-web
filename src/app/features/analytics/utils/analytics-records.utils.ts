import { Book, ReadingLog } from '@domain/books/models/book.model';
import { compareLexicographic, getLocaleCollator } from '../../../core/utils/date-formatter';
import { normalizeBookRating } from '../../books/utils/book-form.utils';
import { isValidReadingActivityYear } from '../../books/utils/temporal-bounds.utils';
import {
  AllTimeRecordsScope,
  AllTimeRecordsSummary,
  BookPagesRecord,
  BookPublicationRecord,
  BookRatingRecord,
} from '../models/analytics.model';
import { BaseHybridData } from './analytics-period.utils';
export {
  getAnalyticsDrilldownBooks,
  getAnalyticsDrilldownItems,
} from './analytics-drilldown.utils';

export function computeAllTimeRecords(
  dataset: BaseHybridData,
  refDate: Date,
  calculateStreakInfo?: (logs: ReadingLog[], refDate: Date) => { longestStreak: number },
  scope: AllTimeRecordsScope = 'completed'
): AllTimeRecordsSummary {
  const { allBooks, allLogs, allHybridEntries, allCompletedBooks } = dataset;
  const maxAllowedYear = refDate.getFullYear() + 2;
  const collator = getLocaleCollator();
  const compareByTitle = (a: Book, b: Book): number =>
    collator.compare(a.title, b.title) || compareLexicographic(a.id, b.id);

  let longestPages = -1;
  let longestCandidates: Book[] = [];
  let shortestPages = Infinity;
  let shortestCandidates: Book[] = [];
  let oldestYear = Infinity;
  let oldestCandidates: Book[] = [];
  let maxRating = -1;
  let highestRatedCandidates: Book[] = [];

  for (const book of allBooks) {
    if (book.status === 'discarded') continue;
    const inScope = scope === 'all' || book.status === 'completed';

    if (book.totalPages > 0) {
      if (inScope) {
        if (book.totalPages > longestPages) {
          longestPages = book.totalPages;
          longestCandidates = [book];
        } else if (book.totalPages === longestPages) {
          longestCandidates.push(book);
        }
      }
      if (book.status === 'completed') {
        if (book.totalPages < shortestPages) {
          shortestPages = book.totalPages;
          shortestCandidates = [book];
        } else if (book.totalPages === shortestPages) {
          shortestCandidates.push(book);
        }
      }
    }

    if (
      inScope &&
      book.publicationYear !== undefined &&
      Number.isFinite(book.publicationYear) &&
      book.publicationYear > 0 &&
      book.publicationYear <= maxAllowedYear
    ) {
      if (book.publicationYear < oldestYear) {
        oldestYear = book.publicationYear;
        oldestCandidates = [book];
      } else if (book.publicationYear === oldestYear) {
        oldestCandidates.push(book);
      }
    }

    const rating = normalizeBookRating(book.rating);
    if (inScope && rating !== undefined && rating > 0) {
      if (rating > maxRating) {
        maxRating = rating;
        highestRatedCandidates = [book];
      } else if (rating === maxRating) {
        highestRatedCandidates.push(book);
      }
    }
  }

  longestCandidates.sort(compareByTitle);
  shortestCandidates.sort(compareByTitle);
  oldestCandidates.sort(compareByTitle);
  highestRatedCandidates.sort((a, b) => b.totalPages - a.totalPages || compareByTitle(a, b));

  const longestBook: BookPagesRecord | null =
    longestCandidates.length > 0
      ? {
          bookId: longestCandidates[0].id,
          title: longestCandidates[0].title,
          author: longestCandidates[0].author,
          pages: longestCandidates[0].totalPages,
          coverUrl: longestCandidates[0].coverUrl,
          tiedCount: longestCandidates.length,
          tiedBookIds: longestCandidates.map((b) => b.id),
        }
      : null;

  const shortestCompletedBook: BookPagesRecord | null =
    shortestCandidates.length > 0
      ? {
          bookId: shortestCandidates[0].id,
          title: shortestCandidates[0].title,
          author: shortestCandidates[0].author,
          pages: shortestCandidates[0].totalPages,
          coverUrl: shortestCandidates[0].coverUrl,
          tiedCount: shortestCandidates.length,
          tiedBookIds: shortestCandidates.map((b) => b.id),
        }
      : null;

  const oldestPublicationBook: BookPublicationRecord | null =
    oldestCandidates.length > 0
      ? {
          bookId: oldestCandidates[0].id,
          title: oldestCandidates[0].title,
          author: oldestCandidates[0].author,
          publicationYear: oldestCandidates[0].publicationYear!,
          coverUrl: oldestCandidates[0].coverUrl,
          tiedCount: oldestCandidates.length,
          tiedBookIds: oldestCandidates.map((b) => b.id),
        }
      : null;

  const highestRatedBook: BookRatingRecord | null =
    highestRatedCandidates.length > 0
      ? {
          bookId: highestRatedCandidates[0].id,
          title: highestRatedCandidates[0].title,
          author: highestRatedCandidates[0].author,
          rating: maxRating,
          coverUrl: highestRatedCandidates[0].coverUrl,
          tiedCount: highestRatedCandidates.length,
          tiedBookIds: highestRatedCandidates.map((b) => b.id),
        }
      : null;

  const pagesByDate = new Map<string, number>();
  const pagesByMonth = new Map<string, number>();
  const pagesByYear = new Map<number, number>();
  for (const entry of allHybridEntries) {
    if (entry.pages <= 0) continue;
    pagesByDate.set(entry.date, (pagesByDate.get(entry.date) ?? 0) + entry.pages);
    pagesByMonth.set(entry.monthKey, (pagesByMonth.get(entry.monthKey) ?? 0) + entry.pages);
    pagesByYear.set(entry.year, (pagesByYear.get(entry.year) ?? 0) + entry.pages);
  }

  let bestSingleDay: AllTimeRecordsSummary['bestSingleDay'] = null;
  for (const [date, pages] of pagesByDate.entries()) {
    if (
      !bestSingleDay ||
      pages > bestSingleDay.pages ||
      (pages === bestSingleDay.pages && date > bestSingleDay.date)
    ) {
      bestSingleDay = { date, pages };
    }
  }

  const booksByMonth = new Map<string, number>();
  const booksByYear = new Map<number, number>();
  for (const item of allCompletedBooks) {
    booksByMonth.set(item.monthKey, (booksByMonth.get(item.monthKey) ?? 0) + 1);
    booksByYear.set(item.year, (booksByYear.get(item.year) ?? 0) + 1);
  }

  let highestVolumeMonth: AllTimeRecordsSummary['highestVolumeMonth'] = null;
  for (const [monthKey, pages] of pagesByMonth.entries()) {
    if (
      !highestVolumeMonth ||
      pages > highestVolumeMonth.pages ||
      (pages === highestVolumeMonth.pages && monthKey > highestVolumeMonth.monthKey)
    ) {
      highestVolumeMonth = { monthKey, pages, booksCount: booksByMonth.get(monthKey) ?? 0 };
    }
  }

  let mostProlificYear: AllTimeRecordsSummary['mostProlificYear'] = null;
  const allYears = new Set<number>([...booksByYear.keys(), ...pagesByYear.keys()]);
  for (const year of allYears) {
    if (!isValidReadingActivityYear(year, refDate)) continue;
    const booksCount = booksByYear.get(year) ?? 0;
    const pagesRead = pagesByYear.get(year) ?? 0;
    if (booksCount === 0 && pagesRead === 0) continue;
    if (
      !mostProlificYear ||
      booksCount > mostProlificYear.booksCount ||
      (booksCount === mostProlificYear.booksCount && pagesRead > mostProlificYear.pagesRead)
    ) {
      mostProlificYear = { year, booksCount, pagesRead };
    }
  }

  return {
    longestBook,
    shortestCompletedBook,
    highestVolumeMonth,
    bestSingleDay,
    longestStreakAllTime:
      dataset.streakInfo?.longestStreak ??
      calculateStreakInfo?.([...allLogs], refDate).longestStreak ??
      0,
    oldestPublicationBook,
    mostProlificYear,
    highestRatedBook,
  };
}

export { computeTopLongestBooks, computeTopRatedBooks } from './analytics-hall-of-fame.utils';

export { computeBacklogAndPublishers } from './analytics-tbr-eta.utils';

export { computeSagaAnalytics, computeSessionDepth } from './analytics-saga-session.utils';
