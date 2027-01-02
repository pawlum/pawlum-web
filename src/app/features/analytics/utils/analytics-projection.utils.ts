import { ReadingGoals } from '@domain/books/models/book.model';
import { AnalyticsGoalProjection } from '../models/analytics.model';
import { BaseHybridData, inclusiveDaysBetween } from './analytics-period.utils';

export function computeGoalProjection(
  goals: ReadingGoals,
  refDate: Date,
  dataset: BaseHybridData
): AnalyticsGoalProjection {
  const { allHybridEntries, allCompletedBooks } = dataset;
  const goalYear = goals.year;
  let currentBooks = 0;
  for (const item of allCompletedBooks) {
    if (item.year === goalYear) currentBooks += 1;
  }
  let currentPages = 0;
  for (const entry of allHybridEntries) {
    if (entry.year === goalYear) currentPages += entry.pages;
  }

  const startOfYear = new Date(goalYear, 0, 1);
  const daysInYear = inclusiveDaysBetween(startOfYear, new Date(goalYear, 11, 31));
  const refYear = refDate.getFullYear();
  const elapsedDays =
    refYear > goalYear
      ? daysInYear
      : refYear < goalYear
        ? 1
        : inclusiveDaysBetween(startOfYear, refDate);

  const expectedBooksAtDate = (goals.targetBooks * elapsedDays) / daysInYear;
  const expectedPagesAtDate = (goals.targetPages * elapsedDays) / daysInYear;
  const remainingDays = Math.max(1, daysInYear - elapsedDays);

  return {
    year: goalYear,
    targetBooks: goals.targetBooks,
    targetPages: goals.targetPages,
    currentBooks,
    currentPages,
    elapsedYearPercent: Math.round((elapsedDays / daysInYear) * 100),
    booksPercent:
      goals.targetBooks > 0
        ? Math.min(100, Math.round((currentBooks / goals.targetBooks) * 100))
        : 0,
    pagesPercent:
      goals.targetPages > 0
        ? Math.min(100, Math.round((currentPages / goals.targetPages) * 100))
        : 0,
    projectedBooks: elapsedDays > 0 ? Math.round((currentBooks / elapsedDays) * daysInYear) : 0,
    projectedPages: elapsedDays > 0 ? Math.round((currentPages / elapsedDays) * daysInYear) : 0,
    booksAheadOrBehind: Math.round((currentBooks - expectedBooksAtDate) * 10) / 10,
    pagesAheadOrBehind: Math.round(currentPages - expectedPagesAtDate),
    requiredPagesPerDay:
      currentPages >= goals.targetPages
        ? 0
        : Math.ceil((goals.targetPages - currentPages) / remainingDays),
    onTrackBooks: currentBooks >= expectedBooksAtDate,
    onTrackPages: currentPages >= expectedPagesAtDate,
  };
}
