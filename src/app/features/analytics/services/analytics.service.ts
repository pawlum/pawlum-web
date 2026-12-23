import { Injectable, computed, inject, signal } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../core/services/app-preferences.service';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { ReadingStatsService } from '@domain/books/services/reading-stats.service';
import { SeriesService } from '@domain/series/services/series.service';
import {
  AllTimeRecordsScope,
  AllTimeRecordsSummary,
  AnalyticsDrilldownFilter,
  AnalyticsDrilldownItem,
  AnalyticsGoalProjection,
  AnalyticsHeatmapSummary,
  AnalyticsHighlights,
  AnalyticsKpiSummary,
  AnalyticsPeriodMode,
  AnalyticsTrendMetric,
  AnalyticsTrendPoint,
  AuthorRankItem,
  BacklogAndPublishersSummary,
  FormatDistributionItem,
  GenreStatItem,
  LengthAndLongevitySummary,
  OwnershipSpendingSummary,
  PublicationErasSummary,
  RatingDistributionSummary,
  SagaAnalyticsSummary,
  SessionDepthSummary,
  StatusDistributionSummary,
  TopBookRankItem,
  WeekdayPaceItem,
} from '../models/analytics.model';
import {
  computeAuthorRankings,
  computeFormatDistribution,
  computeGenreDistribution,
  computeLengthAndLongevity,
  computePublicationEras,
  computeRatingDistribution,
  computeStatusDistribution,
} from '../utils/analytics-distributions.utils';
import {
  computeGoalProjection,
  computeHeatmapSummary,
  computeHighlights,
  computeKpiSummary,
  computeTrendPoints,
  computeWeekdayPace,
} from '../utils/analytics-kpi.utils';
import {
  BaseHybridData,
  buildBaseHybridData,
  buildPeriodDataset,
  collectAvailableYears,
  computePeriodWindow,
  computePreviousPeriodWindow,
  HybridDataset,
} from '../utils/analytics-period.utils';
import {
  computeAllTimeRecords,
  computeBacklogAndPublishers,
  computeSagaAnalytics,
  computeSessionDepth,
  computeTopLongestBooks,
  computeTopRatedBooks,
  getAnalyticsDrilldownBooks,
  getAnalyticsDrilldownItems,
} from '../utils/analytics-records.utils';
import { computeOwnershipSpending } from '../utils/analytics-spending.utils';

function isSameTrendMetrics(a: AnalyticsTrendMetric[], b: AnalyticsTrendMetric[]): boolean {
  return a.length === b.length && a.every((item, idx) => item === b[idx]);
}

function isSameDeltaBadge(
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

function isSameKpiSummary(a: AnalyticsKpiSummary, b: AnalyticsKpiSummary): boolean {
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

function isSameGoalProjection(a: AnalyticsGoalProjection, b: AnalyticsGoalProjection): boolean {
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

function isSameFormatDistribution(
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

function isSameStatusDistribution(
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

function isSameRatingDistribution(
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

function isSameSessionDepth(a: SessionDepthSummary, b: SessionDepthSummary): boolean {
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

function isSameHighlights(a: AnalyticsHighlights, b: AnalyticsHighlights): boolean {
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

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly booksService = inject(BooksService);
  private readonly readingLogService = inject(ReadingLogService);
  private readonly readingStatsService = inject(ReadingStatsService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly seriesService = inject(SeriesService);
  private readonly i18n = inject(I18nService);

  readonly referenceDate = signal<Date>(new Date());
  readonly periodMode = signal<AnalyticsPeriodMode>('current-year');
  readonly selectedYear = signal<number>(new Date().getFullYear());
  readonly trendMetric = signal<AnalyticsTrendMetric>('pages');
  readonly recordsScope = signal<AllTimeRecordsScope>('completed');

  readonly availableYears = computed<number[]>(() =>
    collectAvailableYears(
      this.booksService.books(),
      this.readingLogService.readingLogs(),
      this.referenceDate()
    )
  );

  private readonly periodWindow = computed(() =>
    computePeriodWindow(this.periodMode(), this.selectedYear(), this.referenceDate())
  );

  private readonly previousPeriodWindow = computed(() =>
    computePreviousPeriodWindow(this.periodMode(), this.selectedYear(), this.referenceDate())
  );

  private readonly baseHybridData = computed<BaseHybridData>(() =>
    buildBaseHybridData(
      this.booksService.books(),
      this.readingLogService.readingLogs(),
      this.referenceDate(),
      typeof this.readingStatsService.calculateStreakInfo === 'function'
        ? (logs, ref) => this.readingStatsService.calculateStreakInfo(logs, ref)
        : undefined
    )
  );

  private readonly hybridDataset = computed<HybridDataset>(() =>
    buildPeriodDataset(this.baseHybridData(), this.periodWindow(), this.referenceDate())
  );

  readonly kpiSummary = computed<AnalyticsKpiSummary>(
    () =>
      computeKpiSummary(
        this.hybridDataset(),
        this.previousPeriodWindow(),
        this.referenceDate(),
        (logs, ref) => this.readingStatsService.calculateStreakInfo(logs, ref)
      ),
    { equal: isSameKpiSummary }
  );

  readonly showTimeMetrics = computed<boolean>(
    () => this.appPreferences.trackReadingTime() && this.kpiSummary().totalTimeMinutes > 0
  );

  readonly availableTrendMetrics = computed<AnalyticsTrendMetric[]>(
    () => (this.showTimeMetrics() ? ['pages', 'books', 'time'] : ['pages', 'books']),
    { equal: isSameTrendMetrics }
  );

  readonly effectiveTrendMetric = computed<AnalyticsTrendMetric>(() => {
    const requested = this.trendMetric();
    return requested === 'time' && !this.showTimeMetrics() ? 'pages' : requested;
  });

  readonly trendPoints = computed<AnalyticsTrendPoint[]>(() =>
    computeTrendPoints(
      this.periodWindow(),
      this.availableYears(),
      this.i18n.intlLocale(),
      this.hybridDataset()
    )
  );

  readonly heatmapData = computed<AnalyticsHeatmapSummary>(() =>
    computeHeatmapSummary(this.periodWindow(), this.referenceDate(), this.hybridDataset())
  );

  readonly goalProjection = computed<AnalyticsGoalProjection>(
    () =>
      computeGoalProjection(
        this.readingStatsService.goals(),
        this.referenceDate(),
        this.baseHybridData()
      ),
    { equal: isSameGoalProjection }
  );

  readonly genreDistribution = computed<GenreStatItem[]>(() =>
    computeGenreDistribution(this.hybridDataset(), this.i18n.locale())
  );

  readonly formatDistribution = computed<FormatDistributionItem[]>(
    () => computeFormatDistribution(this.hybridDataset()),
    { equal: isSameFormatDistribution }
  );

  readonly statusDistribution = computed<StatusDistributionSummary>(
    () => computeStatusDistribution(this.hybridDataset()),
    { equal: isSameStatusDistribution }
  );

  readonly ratingDistribution = computed<RatingDistributionSummary>(
    () => computeRatingDistribution(this.hybridDataset()),
    { equal: isSameRatingDistribution }
  );

  readonly authorRankings = computed<AuthorRankItem[]>(() =>
    computeAuthorRankings(this.hybridDataset())
  );

  readonly topAuthors = computed<AuthorRankItem[]>(() => this.authorRankings().slice(0, 5));

  readonly weekdayPace = computed<WeekdayPaceItem[]>(() =>
    computeWeekdayPace(this.hybridDataset())
  );

  readonly lengthAndLongevity = computed<LengthAndLongevitySummary>(() =>
    computeLengthAndLongevity(this.hybridDataset())
  );

  readonly publicationEras = computed<PublicationErasSummary>(() =>
    computePublicationEras(this.hybridDataset(), this.referenceDate())
  );

  readonly sessionDepth = computed<SessionDepthSummary>(
    () => computeSessionDepth(this.hybridDataset()),
    { equal: isSameSessionDepth }
  );

  readonly sagaAnalytics = computed<SagaAnalyticsSummary>(() =>
    computeSagaAnalytics(this.seriesService.sagas())
  );

  readonly backlogAndPublishers = computed<BacklogAndPublishersSummary>(() =>
    computeBacklogAndPublishers(
      this.hybridDataset(),
      this.referenceDate(),
      this.kpiSummary().pagesRead,
      this.appPreferences.readingSpeedWpm(),
      this.kpiSummary().averageSpeedPagesPerHour
    )
  );

  readonly ownershipSpending = computed<OwnershipSpendingSummary>(() =>
    computeOwnershipSpending(
      this.booksService.books(),
      this.periodWindow(),
      this.appPreferences.defaultPurchaseCurrency(),
      this.i18n.intlLocale()
    )
  );

  readonly allTimeRecords = computed<AllTimeRecordsSummary>(() =>
    computeAllTimeRecords(
      this.baseHybridData(),
      this.referenceDate(),
      (logs, ref) => this.readingStatsService.calculateStreakInfo(logs, ref),
      this.recordsScope()
    )
  );

  readonly highlights = computed<AnalyticsHighlights>(
    () => computeHighlights(this.hybridDataset()),
    { equal: isSameHighlights }
  );

  readonly topLongestBooks = computed<TopBookRankItem[]>(() =>
    computeTopLongestBooks(this.hybridDataset())
  );

  readonly topRatedBooks = computed<TopBookRankItem[]>(() =>
    computeTopRatedBooks(this.hybridDataset())
  );

  getDrilldownBooks(filter: AnalyticsDrilldownFilter): Book[] {
    return getAnalyticsDrilldownBooks(
      filter,
      this.hybridDataset(),
      this.referenceDate(),
      this.i18n.locale()
    );
  }

  getDrilldownItems(filter: AnalyticsDrilldownFilter): AnalyticsDrilldownItem[] {
    return getAnalyticsDrilldownItems(
      filter,
      this.hybridDataset(),
      this.referenceDate(),
      this.i18n.locale()
    );
  }

  setReferenceDate(date: Date): void {
    const nextDate = new Date(date.getTime());
    this.referenceDate.set(nextDate);
    if (this.periodMode() === 'current-year') {
      this.selectedYear.set(nextDate.getFullYear());
    }
  }

  setPeriodMode(mode: AnalyticsPeriodMode): void {
    this.periodMode.set(mode);
    if (mode === 'current-year') {
      this.selectedYear.set(this.referenceDate().getFullYear());
    }
  }

  selectYear(year: number): void {
    this.selectedYear.set(year);
    this.periodMode.set('specific-year');
  }

  setTrendMetric(metric: AnalyticsTrendMetric): void {
    this.trendMetric.set(metric);
  }

  setRecordsScope(scope: AllTimeRecordsScope): void {
    this.recordsScope.set(scope);
  }
}
