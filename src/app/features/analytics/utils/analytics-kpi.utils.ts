import { ReadingLog } from '@domain/books/models/book.model';
import { formatShortMonth } from '../../../core/utils/date-formatter';
import {
  AnalyticsHeatmapSummary,
  AnalyticsKpiDeltas,
  AnalyticsKpiSummary,
  AnalyticsTrendPoint,
} from '../models/analytics.model';
import {
  buildHeatmapGrid,
  computeDeltaBadge,
  DailyHeatmapInput,
  formatLocalIsoDate,
} from './analytics-metrics.utils';
import {
  buildYearMonthKeys,
  computeAverageBookRating,
  filterBooksForWindow,
  HybridDataset,
  isIsoDateInWindow,
  PeriodWindow,
} from './analytics-period.utils';

export function computeKpiSummary(
  dataset: HybridDataset,
  prevWindow: PeriodWindow | null,
  refDate: Date,
  calculateStreakInfo: (
    logs: ReadingLog[],
    refDate: Date
  ) => { currentStreak: number; longestStreak: number }
): AnalyticsKpiSummary {
  const {
    allBooks,
    allLogs,
    allHybridEntries,
    allCompletedBooks,
    periodEntries,
    periodLogs,
    completedBooksInPeriod,
    periodBooks,
    effectiveSpanDays,
  } = dataset;

  const completedBooks = completedBooksInPeriod.length;
  const abandonedBooks = periodBooks.filter((book) => book.status === 'abandoned').length;
  const decidedCount = completedBooks + abandonedBooks;
  const completionRatePercent =
    decidedCount > 0 ? Math.round((completedBooks / decidedCount) * 100) : 0;

  const pagesRead = periodEntries.reduce((sum, entry) => sum + entry.pages, 0);
  const averagePagesPerDay =
    pagesRead > 0 ? Math.round((pagesRead / Math.max(1, effectiveSpanDays)) * 10) / 10 : 0;

  let totalTimeMinutes = 0;
  let timedPages = 0;
  let timedMinutes = 0;
  let totalSessionsCount = 0;

  for (const { log } of periodLogs) {
    const minutes = Math.max(log.timeSpentMinutes ?? 0, 0);
    if (log.pagesRead > 0 || minutes > 0) totalSessionsCount += 1;
    totalTimeMinutes += minutes;
    if (minutes > 0 && log.pagesRead > 0) {
      timedPages += log.pagesRead;
      timedMinutes += minutes;
    }
  }

  for (const entry of periodEntries) {
    if (entry.isInferred && entry.countsAsSession && entry.pages > 0) totalSessionsCount += 1;
  }

  const averageSpeedPagesPerHour =
    timedMinutes > 0 ? Math.round((timedPages / timedMinutes) * 60) : 0;

  const activeDates = new Set<string>();
  for (const entry of periodEntries) {
    if (entry.pages > 0) activeDates.add(entry.date);
  }

  const completedPagesSum = completedBooksInPeriod.reduce(
    (sum, item) => sum + Math.max(item.book.totalPages, 0),
    0
  );
  const averagePagesPerCompletedBook =
    completedBooks > 0 ? Math.round(completedPagesSum / completedBooks) : 0;
  const averageRating = computeAverageBookRating(periodBooks);
  const streakInfo = dataset.streakInfo ?? calculateStreakInfo([...allLogs], refDate);

  let deltas: AnalyticsKpiDeltas | null = null;
  if (prevWindow) {
    const prevBooksWithEntries = new Set<string>();
    const prevActiveDates = new Set<string>();
    let prevPagesRead = 0;

    for (const entry of allHybridEntries) {
      if (!isIsoDateInWindow(entry.date, entry.monthKey, entry.year, prevWindow)) continue;
      prevBooksWithEntries.add(entry.bookId);
      prevPagesRead += entry.pages;
      if (entry.pages > 0) prevActiveDates.add(entry.date);
    }

    let prevCompletedBooks = 0;
    for (const item of allCompletedBooks) {
      if (isIsoDateInWindow(item.completionIso, item.monthKey, item.year, prevWindow)) {
        prevCompletedBooks += 1;
      }
    }

    const prevPeriodBooks = filterBooksForWindow(allBooks, prevBooksWithEntries, prevWindow);
    const prevAvgRating = computeAverageBookRating(prevPeriodBooks);

    deltas = {
      completedBooks: computeDeltaBadge(completedBooks, prevCompletedBooks),
      pagesRead: computeDeltaBadge(pagesRead, prevPagesRead),
      activeDaysCount: computeDeltaBadge(activeDates.size, prevActiveDates.size),
      averageRating: computeDeltaBadge(averageRating, prevAvgRating),
    };
  }

  return {
    completedBooks,
    completionRatePercent,
    pagesRead,
    averagePagesPerDay,
    totalTimeMinutes,
    averageSpeedPagesPerHour,
    activeDaysCount: activeDates.size,
    currentStreak: streakInfo.currentStreak,
    longestStreak: streakInfo.longestStreak,
    averageRating,
    averagePagesPerCompletedBook,
    totalSessionsCount,
    deltas,
  };
}

export function computeTrendPoints(
  window: PeriodWindow,
  years: readonly number[],
  locale: string,
  dataset: HybridDataset
): AnalyticsTrendPoint[] {
  const { periodEntries, periodLogs, completedBooksInPeriod } = dataset;

  if (window.mode === 'all-time' && years.length > 1) {
    const minYear = years[years.length - 1];
    const maxYear = years[0];
    const buckets = new Map<string, AnalyticsTrendPoint>();
    for (let year = minYear; year <= maxYear; year++) {
      const key = String(year);
      buckets.set(key, { key, label: key, pages: 0, books: 0, timeMinutes: 0 });
    }
    for (const entry of periodEntries) {
      const bucket = buckets.get(String(entry.year));
      if (bucket) bucket.pages += entry.pages;
    }
    for (const item of completedBooksInPeriod) {
      const bucket = buckets.get(String(item.year));
      if (bucket) bucket.books += 1;
    }
    for (const entry of periodLogs) {
      const bucket = buckets.get(String(entry.year));
      if (bucket) bucket.timeMinutes += Math.max(entry.log.timeSpentMinutes ?? 0, 0);
    }
    return Array.from(buckets.values());
  }

  const monthKeys =
    window.mode === 'last-12-months'
      ? window.rollingMonths
      : buildYearMonthKeys(
          window.mode === 'all-time' ? (years[0] ?? window.targetYear) : window.targetYear
        );

  const buckets = new Map<string, AnalyticsTrendPoint>();
  for (const monthKey of monthKeys) {
    buckets.set(monthKey, {
      key: monthKey,
      label: formatShortMonth(monthKey, locale),
      pages: 0,
      books: 0,
      timeMinutes: 0,
    });
  }
  for (const entry of periodEntries) {
    const bucket = buckets.get(entry.monthKey);
    if (bucket) bucket.pages += entry.pages;
  }
  for (const item of completedBooksInPeriod) {
    const bucket = buckets.get(item.monthKey);
    if (bucket) bucket.books += 1;
  }
  for (const entry of periodLogs) {
    const bucket = buckets.get(entry.monthKey);
    if (bucket) bucket.timeMinutes += Math.max(entry.log.timeSpentMinutes ?? 0, 0);
  }
  return Array.from(buckets.values());
}

export function computeHeatmapSummary(
  window: PeriodWindow,
  refDate: Date,
  dataset: HybridDataset
): AnalyticsHeatmapSummary {
  const refIso = formatLocalIsoDate(refDate);
  const { periodEntries, periodLogs, completedBooksInPeriod } = dataset;
  const dailyMap = new Map<string, DailyHeatmapInput>();
  const ensureDay = (dateIso: string): DailyHeatmapInput => {
    let item = dailyMap.get(dateIso);
    if (!item) {
      item = { pages: 0, booksCount: 0, timeMinutes: 0 };
      dailyMap.set(dateIso, item);
    }
    return item;
  };

  for (const entry of periodEntries) {
    if (entry.pages > 0) {
      const day = ensureDay(entry.date);
      day.pages += entry.pages;
      if (entry.isInferred) day.hasInferredPages = true;
      else day.hasExplicitPages = true;
    }
  }
  for (const item of completedBooksInPeriod) ensureDay(item.completionIso).booksCount += 1;
  for (const { log, isoDate } of periodLogs) {
    const minutes = Math.max(log.timeSpentMinutes ?? 0, 0);
    if (minutes > 0) ensureDay(isoDate).timeMinutes += minutes;
  }

  if (window.mode === 'current-year' || window.mode === 'specific-year') {
    const year = window.targetYear;
    const isCurrentYear = year === refDate.getFullYear();
    return buildHeatmapGrid(`${year}-01-01`, `${year}-12-31`, dailyMap, (iso) =>
      isCurrentYear ? iso <= refIso : true
    );
  }

  const rollingStart = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate() - 364);
  return buildHeatmapGrid(formatLocalIsoDate(rollingStart), refIso, dailyMap, () => true);
}

export { computeGoalProjection } from './analytics-projection.utils';

export { computeHighlights, computeWeekdayPace } from './analytics-highlights.utils';
