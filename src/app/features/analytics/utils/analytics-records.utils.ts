import { compareLexicographic, getLocaleCollator } from '../../../core/utils/date-formatter';
import { DEFAULT_READING_SPEED_WPM } from '../../../core/models/app-preferences.model';
import { estimateReadingMinutesFromPages } from '@shared/utils/reading-speed.utils';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { normalizeBookRating } from '../../books/utils/book-form.utils';
import { isValidReadingActivityYear } from '../../books/utils/temporal-bounds.utils';
import { SagaAggregation } from '@domain/series/models/series.model';
import {
  AllTimeRecordsScope,
  AllTimeRecordsSummary,
  BacklogAndPublishersSummary,
  BookPagesRecord,
  BookPublicationRecord,
  BookRatingRecord,
  PublisherStatItem,
  SagaAnalyticsSummary,
  SessionDepthSummary,
  SessionRecord,
  TopBookRankItem,
} from '../models/analytics.model';
import { estimateTbrMonthsToClear } from './analytics-metrics.utils';
import { BaseHybridData, formatMonthKey, HybridDataset } from './analytics-period.utils';
export {
  getAnalyticsDrilldownBooks,
  getAnalyticsDrilldownItems,
} from './analytics-drilldown.utils';

function toTopBookRankItem(book: Book): TopBookRankItem {
  const normalizedRating = normalizeBookRating(book.rating);
  return {
    bookId: book.id,
    title: book.title,
    author: book.author,
    coverUrl: book.coverUrl,
    status: book.status,
    totalPages: book.totalPages,
    rating: normalizedRating !== undefined && normalizedRating > 0 ? normalizedRating : null,
  };
}

export function computeTopLongestBooks(dataset: HybridDataset): TopBookRankItem[] {
  const items: TopBookRankItem[] = [];
  for (const book of dataset.periodBooks) {
    if (book.totalPages > 0) {
      items.push(toTopBookRankItem(book));
    }
  }
  const collator = getLocaleCollator();
  return items.sort(
    (a, b) =>
      b.totalPages - a.totalPages ||
      (b.rating ?? 0) - (a.rating ?? 0) ||
      collator.compare(a.title, b.title)
  );
}

export function computeTopRatedBooks(dataset: HybridDataset): TopBookRankItem[] {
  const items: TopBookRankItem[] = [];
  for (const book of dataset.periodBooks) {
    const item = toTopBookRankItem(book);
    if (item.rating !== null && item.rating > 0) {
      items.push(item);
    }
  }
  const collator = getLocaleCollator();
  return items.sort(
    (a, b) =>
      (b.rating ?? 0) - (a.rating ?? 0) ||
      b.totalPages - a.totalPages ||
      collator.compare(a.title, b.title)
  );
}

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

export function computeSagaAnalytics(sagas: readonly SagaAggregation[]): SagaAnalyticsSummary {
  let completedSagas = 0;
  let activeSagas = 0;
  let volumesRead = 0;
  let volumesRemaining = 0;

  for (const saga of sagas) {
    if (saga.statusCategory === 'completed') completedSagas += 1;
    else if (saga.statusCategory === 'reading') activeSagas += 1;
    volumesRead += saga.completedCount;
    if (saga.statusCategory !== 'dropped' && !saga.isDropped) {
      volumesRemaining += Math.max(0, saga.totalTargetVolumes - saga.completedCount);
    }
  }

  const totalVolumes = volumesRead + volumesRemaining;
  return {
    totalSagas: sagas.length,
    completedSagas,
    activeSagas,
    overallCompletionPercent: totalVolumes > 0 ? Math.round((volumesRead / totalVolumes) * 100) : 0,
    volumesRead,
    volumesRemaining,
    topSagasByPages: [...sagas]
      .sort((a, b) => b.readPages - a.readPages || getLocaleCollator().compare(a.name, b.name))
      .slice(0, 5)
      .map((saga) => ({
        sagaId: saga.id,
        name: saga.name,
        readPages: saga.readPages,
        totalPages: saga.totalPages,
        progressPercent: saga.progressPercent,
        completedCount: saga.completedCount,
        totalTargetVolumes: saga.totalTargetVolumes,
        statusCategory: saga.statusCategory,
      })),
  };
}

export function computeBacklogAndPublishers(
  dataset: HybridDataset,
  refDate: Date,
  periodPagesRead: number,
  readingSpeedWpm: number = DEFAULT_READING_SPEED_WPM,
  loggedPagesPerHour: number = 0
): BacklogAndPublishersSummary {
  const { allBooks, allHybridEntries, periodBooks, pagesByBookInPeriod, effectiveSpanDays } =
    dataset;
  let pendingBooksCount = 0;
  let pendingPagesTotal = 0;
  for (const book of allBooks) {
    if (book.status === 'pending') {
      pendingBooksCount += 1;
      pendingPagesTotal += Math.max(book.totalPages, 0);
    }
  }

  const rollingStartMonth = formatMonthKey(
    new Date(refDate.getFullYear(), refDate.getMonth() - 11, 1)
  );
  const rollingEndMonth = formatMonthKey(refDate);
  let rollingPages = 0;
  for (const entry of allHybridEntries) {
    if (entry.monthKey >= rollingStartMonth && entry.monthKey <= rollingEndMonth) {
      rollingPages += entry.pages;
    }
  }

  let monthlyPagesPace = rollingPages > 0 ? Math.round(rollingPages / 12) : 0;
  if (monthlyPagesPace === 0 && effectiveSpanDays > 0 && periodPagesRead > 0) {
    monthlyPagesPace = Math.round((periodPagesRead / Math.max(1, effectiveSpanDays)) * 30.4375);
  }

  const publishersMap = new Map<string, PublisherStatItem>();
  for (const book of periodBooks) {
    const publisher = book.publisher?.trim();
    if (!publisher) continue;
    const key = publisher.toLowerCase();
    const pages = pagesByBookInPeriod.get(book.id) ?? 0;
    const existing = publishersMap.get(key);
    if (existing) {
      existing.booksCount += 1;
      existing.pagesRead += pages;
    } else {
      publishersMap.set(key, { publisher, booksCount: 1, pagesRead: pages });
    }
  }

  const isHoursEstimatedFromWpm = loggedPagesPerHour <= 0;
  let estimatedReadingHours: number | null = null;
  if (pendingPagesTotal > 0) {
    const minutes =
      loggedPagesPerHour > 0
        ? (pendingPagesTotal / loggedPagesPerHour) * 60
        : estimateReadingMinutesFromPages(pendingPagesTotal, readingSpeedWpm);
    estimatedReadingHours = Math.round((minutes / 60) * 10) / 10;
  }

  return {
    backlog: {
      pendingBooksCount,
      pendingPagesTotal,
      monthlyPagesPace,
      estimatedMonthsToClear: estimateTbrMonthsToClear(pendingPagesTotal, monthlyPagesPace),
      estimatedReadingHours,
      isHoursEstimatedFromWpm,
    },
    topPublishers: Array.from(publishersMap.values())
      .sort(
        (a, b) =>
          b.booksCount - a.booksCount ||
          b.pagesRead - a.pagesRead ||
          getLocaleCollator().compare(a.publisher, b.publisher)
      )
      .slice(0, 6),
  };
}

export function computeSessionDepth(dataset: HybridDataset): SessionDepthSummary {
  const { periodLogs, allBooks } = dataset;
  const bookTitles = new Map(allBooks.map((book) => [book.id, book.title]));
  let weekendPages = 0;
  let weekdayPages = 0;
  let totalSessions = 0;
  let longestSession: SessionRecord | null = null;

  for (const { log, isoDate } of periodLogs) {
    if (log.pagesRead <= 0) continue;
    const date = new Date(`${isoDate}T00:00:00`);
    if (Number.isNaN(date.getTime())) continue;
    totalSessions += 1;
    const day = date.getDay();
    if (day === 0 || day === 6) weekendPages += log.pagesRead;
    else weekdayPages += log.pagesRead;

    if (
      !longestSession ||
      log.pagesRead > longestSession.pages ||
      (log.pagesRead === longestSession.pages && isoDate > longestSession.date)
    ) {
      longestSession = {
        date: isoDate,
        pages: log.pagesRead,
        bookId: log.bookId,
        bookTitle: bookTitles.get(log.bookId) ?? '',
      };
    }
  }

  const totalPages = weekendPages + weekdayPages;
  const weekendPagesPercent = totalPages > 0 ? Math.round((weekendPages / totalPages) * 100) : 0;

  return {
    weekendPagesPercent,
    weekdayPagesPercent: totalPages > 0 ? 100 - weekendPagesPercent : 0,
    averagePagesPerSession:
      totalSessions > 0 ? Math.round((totalPages / totalSessions) * 10) / 10 : 0,
    longestSession,
    totalSessions,
  };
}
