import { estimateReadingMinutesFromPages } from '@shared/utils/reading-speed.utils';
import { DEFAULT_READING_SPEED_WPM } from '../../../core/models/app-preferences.model';
import { getLocaleCollator } from '../../../core/utils/date-formatter';
import { BacklogAndPublishersSummary, PublisherStatItem } from '../models/analytics.model';
import { estimateTbrMonthsToClear } from './analytics-metrics.utils';
import { formatMonthKey, HybridDataset } from './analytics-period.utils';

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
