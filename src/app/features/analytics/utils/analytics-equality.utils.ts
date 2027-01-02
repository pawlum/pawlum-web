import {
  AnalyticsGoalProjection,
  AnalyticsHighlights,
  AnalyticsKpiSummary,
  AnalyticsTrendMetric,
  FormatDistributionItem,
  RatingDistributionSummary,
  SessionDepthSummary,
  StatusDistributionSummary,
} from '../models/analytics.model';

export function isSameTrendMetrics(a: AnalyticsTrendMetric[], b: AnalyticsTrendMetric[]): boolean {
  return a.length === b.length && a.every((item, idx) => item === b[idx]);
}

export function isSameDeltaBadge(
  a: AnalyticsKpiSummary['deltas'] extends infer D ? (D extends null ? never : D[keyof D]) : never,
  b: AnalyticsKpiSummary['deltas'] extends infer D ? (D extends null ? never : D[keyof D]) : never
): boolean {
  return (
    a.current === b.current &&
    a.previous === b.previous &&
    a.deltaPercent === b.deltaPercent &&
    a.direction === b.direction
  );
}

export function isSameKpiSummary(a: AnalyticsKpiSummary, b: AnalyticsKpiSummary): boolean {
  if (
    a.completedBooks !== b.completedBooks ||
    a.completionRatePercent !== b.completionRatePercent ||
    a.pagesRead !== b.pagesRead ||
    a.averagePagesPerDay !== b.averagePagesPerDay ||
    a.totalTimeMinutes !== b.totalTimeMinutes ||
    a.averageSpeedPagesPerHour !== b.averageSpeedPagesPerHour ||
    a.activeDaysCount !== b.activeDaysCount ||
    a.currentStreak !== b.currentStreak ||
    a.longestStreak !== b.longestStreak ||
    a.averageRating !== b.averageRating ||
    a.averagePagesPerCompletedBook !== b.averagePagesPerCompletedBook ||
    a.totalSessionsCount !== b.totalSessionsCount
  ) {
    return false;
  }
  if (a.deltas === null && b.deltas === null) return true;
  if (a.deltas === null || b.deltas === null) return false;
  return (
    isSameDeltaBadge(a.deltas.completedBooks, b.deltas.completedBooks) &&
    isSameDeltaBadge(a.deltas.pagesRead, b.deltas.pagesRead) &&
    isSameDeltaBadge(a.deltas.activeDaysCount, b.deltas.activeDaysCount) &&
    isSameDeltaBadge(a.deltas.averageRating, b.deltas.averageRating)
  );
}

export function isSameGoalProjection(
  a: AnalyticsGoalProjection,
  b: AnalyticsGoalProjection
): boolean {
  return (
    a.year === b.year &&
    a.targetBooks === b.targetBooks &&
    a.targetPages === b.targetPages &&
    a.currentBooks === b.currentBooks &&
    a.currentPages === b.currentPages &&
    a.elapsedYearPercent === b.elapsedYearPercent &&
    a.booksPercent === b.booksPercent &&
    a.pagesPercent === b.pagesPercent &&
    a.projectedBooks === b.projectedBooks &&
    a.projectedPages === b.projectedPages &&
    a.booksAheadOrBehind === b.booksAheadOrBehind &&
    a.pagesAheadOrBehind === b.pagesAheadOrBehind &&
    a.requiredPagesPerDay === b.requiredPagesPerDay &&
    a.onTrackBooks === b.onTrackBooks &&
    a.onTrackPages === b.onTrackPages
  );
}

export function isSameFormatDistribution(
  a: FormatDistributionItem[],
  b: FormatDistributionItem[]
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (
      a[i].formatKey !== b[i].formatKey ||
      a[i].count !== b[i].count ||
      a[i].pages !== b[i].pages ||
      a[i].percentage !== b[i].percentage
    ) {
      return false;
    }
  }
  return true;
}

export function isSameStatusDistribution(
  a: StatusDistributionSummary,
  b: StatusDistributionSummary
): boolean {
  if (
    a.completionRatePercent !== b.completionRatePercent ||
    a.abandonmentRatePercent !== b.abandonmentRatePercent ||
    a.items.length !== b.items.length
  ) {
    return false;
  }
  for (let i = 0; i < a.items.length; i++) {
    if (
      a.items[i].status !== b.items[i].status ||
      a.items[i].count !== b.items[i].count ||
      a.items[i].percentage !== b.items[i].percentage
    ) {
      return false;
    }
  }
  return true;
}

export function isSameRatingDistribution(
  a: RatingDistributionSummary,
  b: RatingDistributionSummary
): boolean {
  if (
    a.averageRating !== b.averageRating ||
    a.medianRating !== b.medianRating ||
    a.standardDeviation !== b.standardDeviation ||
    a.criticProfile !== b.criticProfile ||
    a.ratedBooksCount !== b.ratedBooksCount ||
    a.buckets.length !== b.buckets.length
  ) {
    return false;
  }
  for (let i = 0; i < a.buckets.length; i++) {
    if (
      a.buckets[i].label !== b.buckets[i].label ||
      a.buckets[i].count !== b.buckets[i].count ||
      a.buckets[i].percentage !== b.buckets[i].percentage
    ) {
      return false;
    }
  }
  return true;
}

export function isSameSessionDepth(a: SessionDepthSummary, b: SessionDepthSummary): boolean {
  return (
    a.totalSessions === b.totalSessions &&
    a.weekendPagesPercent === b.weekendPagesPercent &&
    a.weekdayPagesPercent === b.weekdayPagesPercent &&
    a.averagePagesPerSession === b.averagePagesPerSession &&
    a.longestSession?.date === b.longestSession?.date &&
    a.longestSession?.pages === b.longestSession?.pages &&
    a.longestSession?.bookId === b.longestSession?.bookId
  );
}

export function isSameHighlights(a: AnalyticsHighlights, b: AnalyticsHighlights): boolean {
  return (
    a.bestDay?.date === b.bestDay?.date &&
    a.bestDay?.pages === b.bestDay?.pages &&
    a.longestBookCompleted?.title === b.longestBookCompleted?.title &&
    a.longestBookCompleted?.pages === b.longestBookCompleted?.pages &&
    a.averageDaysToFinishBook === b.averageDaysToFinishBook &&
    a.topRatedBook?.title === b.topRatedBook?.title &&
    a.topRatedBook?.rating === b.topRatedBook?.rating
  );
}
