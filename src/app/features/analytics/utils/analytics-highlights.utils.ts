import { getLocaleCollator } from '../../../core/utils/date-formatter';
import { normalizeBookRating } from '../../books/utils/book-form.utils';
import { AnalyticsHighlights, WeekdayKey, WeekdayPaceItem } from '../models/analytics.model';
import { extractIsoDate, HybridDataset, MS_PER_DAY } from './analytics-period.utils';

export function computeHighlights(dataset: HybridDataset): AnalyticsHighlights {
  const { periodEntries, completedBooksInPeriod, periodBooks } = dataset;
  const pagesByDate = new Map<string, number>();
  for (const entry of periodEntries) {
    if (entry.pages > 0)
      pagesByDate.set(entry.date, (pagesByDate.get(entry.date) ?? 0) + entry.pages);
  }

  let bestDay: AnalyticsHighlights['bestDay'] = null;
  for (const [date, pages] of pagesByDate.entries()) {
    if (!bestDay || pages > bestDay.pages || (pages === bestDay.pages && date > bestDay.date)) {
      bestDay = { date, pages };
    }
  }

  const collator = getLocaleCollator();
  let longestBookCompleted: AnalyticsHighlights['longestBookCompleted'] = null;
  let durationDaysSum = 0;
  let durationBooksCount = 0;

  for (const { book } of completedBooksInPeriod) {
    if (
      book.totalPages > 0 &&
      (!longestBookCompleted ||
        book.totalPages > longestBookCompleted.pages ||
        (book.totalPages === longestBookCompleted.pages &&
          collator.compare(book.title, longestBookCompleted.title) < 0))
    ) {
      longestBookCompleted = { title: book.title, author: book.author, pages: book.totalPages };
    }
    const startIso = extractIsoDate(book.startDate);
    const endIso = extractIsoDate(book.endDate);
    if (startIso && endIso) {
      const startMs = new Date(`${startIso}T00:00:00`).getTime();
      const endMs = new Date(`${endIso}T00:00:00`).getTime();
      if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs) {
        durationDaysSum += Math.max(1, Math.round((endMs - startMs) / MS_PER_DAY));
        durationBooksCount += 1;
      }
    }
  }

  let topRatedBook: AnalyticsHighlights['topRatedBook'] = null;
  let topRatedPageCount = -1;
  for (const book of periodBooks) {
    const rating = normalizeBookRating(book.rating);
    if (rating === undefined || rating <= 0) continue;
    if (
      !topRatedBook ||
      rating > topRatedBook.rating ||
      (rating === topRatedBook.rating &&
        (book.totalPages > topRatedPageCount ||
          (book.totalPages === topRatedPageCount &&
            collator.compare(book.title, topRatedBook.title) < 0)))
    ) {
      topRatedBook = { title: book.title, author: book.author, rating };
      topRatedPageCount = book.totalPages;
    }
  }

  return {
    bestDay,
    longestBookCompleted,
    averageDaysToFinishBook:
      durationBooksCount > 0 ? Math.round((durationDaysSum / durationBooksCount) * 10) / 10 : null,
    topRatedBook,
  };
}

const WEEKDAY_KEYS: readonly WeekdayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export function computeWeekdayPace(dataset: HybridDataset): WeekdayPaceItem[] {
  const { periodEntries } = dataset;
  const totals = WEEKDAY_KEYS.map(() => ({ pages: 0, sessionsCount: 0 }));

  for (const entry of periodEntries) {
    if (entry.pages <= 0) continue;
    const date = new Date(`${entry.date}T00:00:00`);
    if (Number.isNaN(date.getTime())) continue;
    const jsDay = date.getDay();
    const index = jsDay === 0 ? 6 : jsDay - 1;
    totals[index].pages += entry.pages;
    if (entry.countsAsSession) totals[index].sessionsCount += 1;
  }

  const maxPages = Math.max(...totals.map((item) => item.pages), 0);
  let peakAssigned = false;

  return WEEKDAY_KEYS.map((dayKey, index) => {
    const { pages, sessionsCount } = totals[index];
    const isPeakDay = maxPages > 0 && pages === maxPages && !peakAssigned;
    if (isPeakDay) peakAssigned = true;
    return {
      dayKey,
      pages,
      sessionsCount,
      percentageOfPeak: maxPages > 0 ? Math.round((pages / maxPages) * 100) : 0,
      isPeakDay,
    };
  });
}
