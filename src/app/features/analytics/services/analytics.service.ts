import { computed, inject, Injectable, signal } from '@angular/core';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { ReadingStatsService } from '@domain/books/services/reading-stats.service';
import { SeriesService } from '@domain/series/services/series.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../core/services/app-preferences.service';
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
  isSameFormatDistribution,
  isSameGoalProjection,
  isSameHighlights,
  isSameKpiSummary,
  isSameRatingDistribution,
  isSameSessionDepth,
  isSameStatusDistribution,
  isSameTrendMetrics,
} from '../utils/analytics-equality.utils';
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
