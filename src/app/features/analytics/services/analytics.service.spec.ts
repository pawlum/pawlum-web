import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { I18nService } from '../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../core/services/app-preferences.service';
import { Book, ReadingGoals, ReadingLog } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { ReadingStatsService } from '@domain/books/services/reading-stats.service';
import { SagaAggregation } from '@domain/series/models/series.model';
import { SeriesService } from '@domain/series/services/series.service';
import { AnalyticsService } from './analytics.service';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let booksSignal: ReturnType<typeof signal<Book[]>>;
  let logsSignal: ReturnType<typeof signal<ReadingLog[]>>;
  let goalsSignal: ReturnType<typeof signal<ReadingGoals>>;
  let sagasSignal: ReturnType<typeof signal<SagaAggregation[]>>;
  let appPreferences: AppPreferencesService;
  let i18nService: I18nService;

  const createBook = (overrides: Partial<Book> & { id: string; title: string }): Book => ({
    author: 'Default Author',
    totalPages: 300,
    currentPage: 0,
    status: 'pending',
    format: 'Físico',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  });

  const createLog = (
    overrides: Partial<ReadingLog> & { id: string; bookId: string; date: string; pagesRead: number }
  ): ReadingLog => ({
    createdAt: `${overrides.date}T10:00:00.000Z`,
    ...overrides,
  });

  beforeEach(() => {
    localStorage.clear();
    booksSignal = signal<Book[]>([]);
    logsSignal = signal<ReadingLog[]>([]);
    goalsSignal = signal<ReadingGoals>({ year: 2026, targetBooks: 12, targetPages: 3650 });
    sagasSignal = signal<SagaAggregation[]>([]);

    TestBed.configureTestingModule({
      providers: [
        AnalyticsService,
        { provide: BooksService, useValue: { books: booksSignal.asReadonly() } },
        { provide: ReadingLogService, useValue: { readingLogs: logsSignal.asReadonly() } },
        {
          provide: ReadingStatsService,
          useValue: {
            goals: goalsSignal.asReadonly(),
            calculateStreakInfo: (logs: readonly ReadingLog[]) => {
              const dates = new Set(logs.filter((l) => l.pagesRead > 0).map((l) => l.date));
              return { currentStreak: dates.size > 0 ? 1 : 0, longestStreak: dates.size };
            },
          },
        },
        { provide: SeriesService, useValue: { sagas: sagasSignal.asReadonly() } },
      ],
    });

    service = TestBed.inject(AnalyticsService);
    appPreferences = TestBed.inject(AppPreferencesService);
    i18nService = TestBed.inject(I18nService);
    service.setReferenceDate(new Date('2026-11-13T12:00:00'));
  });

  it('returns clean empty-library defaults', () => {
    expect(service.periodMode()).toBe('current-year');
    expect(service.trendMetric()).toBe('pages');
    expect(service.availableYears()).toEqual([2026]);
    expect(service.showTimeMetrics()).toBe(false);
    expect(service.availableTrendMetrics()).toEqual(['pages', 'books']);

    expect(service.kpiSummary()).toEqual({
      completedBooks: 0,
      completionRatePercent: 0,
      pagesRead: 0,
      averagePagesPerDay: 0,
      totalTimeMinutes: 0,
      averageSpeedPagesPerHour: 0,
      activeDaysCount: 0,
      currentStreak: 0,
      longestStreak: 0,
      averageRating: 0,
      averagePagesPerCompletedBook: 0,
      totalSessionsCount: 0,
      deltas: {
        completedBooks: { current: 0, previous: 0, deltaPercent: 0, direction: 'flat' },
        pagesRead: { current: 0, previous: 0, deltaPercent: 0, direction: 'flat' },
        activeDaysCount: { current: 0, previous: 0, deltaPercent: 0, direction: 'flat' },
        averageRating: { current: 0, previous: 0, deltaPercent: 0, direction: 'flat' },
      },
    });

    expect(service.trendPoints()).toHaveLength(12);
    expect(service.trendPoints().every((point) => point.pages === 0 && point.books === 0)).toBe(
      true
    );
    expect(service.ratingDistribution()).toMatchObject({
      averageRating: 0,
      ratedBooksCount: 0,
    });
    expect(service.topAuthors()).toEqual([]);
    expect(service.weekdayPace().every((item) => item.pages === 0 && !item.isPeakDay)).toBe(true);
    expect(service.highlights()).toEqual({
      bestDay: null,
      longestBookCompleted: null,
      averageDaysToFinishBook: null,
      topRatedBook: null,
    });
  });

  it('computes hybrid pages combining ReadingLogs and unlogged direct book progress', () => {
    booksSignal.set([
      // Logged fully via sessions (200 logged, currentPage 200) -> 0 residual
      createBook({
        id: 'b-logged',
        title: 'Logged Book',
        author: 'Author A',
        totalPages: 200,
        currentPage: 200,
        status: 'completed',
        startDate: '2026-02-01',
        endDate: '2026-02-10',
      }),
      // Marked completed directly without logs (0 logged, currentPage 320) -> 320 residual on endDate
      createBook({
        id: 'b-direct',
        title: 'Direct Completed',
        author: 'Author B',
        totalPages: 320,
        currentPage: 320,
        status: 'completed',
        endDate: '2026-03-15',
      }),
      // Mixed book: 40 logged + 60 unlogged progress -> 60 residual on updatedAt
      createBook({
        id: 'b-mixed',
        title: 'Mixed Progress',
        author: 'Author A',
        totalPages: 400,
        currentPage: 100,
        status: 'reading',
        format: 'Ebook',
        updatedAt: '2026-04-05T15:00:00.000Z',
      }),
      // Legacy completed book with currentPage = 0 -> falls back to totalPages (150)
      createBook({
        id: 'b-legacy',
        title: 'Legacy Completed',
        author: 'Author C',
        totalPages: 150,
        currentPage: 0,
        status: 'completed',
        endDate: '2026-05-02',
      }),
    ]);

    logsSignal.set([
      createLog({
        id: 'l-1',
        bookId: 'b-logged',
        date: '2026-02-02',
        pagesRead: 120,
        timeSpentMinutes: 120,
      }),
      createLog({
        id: 'l-2',
        bookId: 'b-logged',
        date: '2026-02-10',
        pagesRead: 80,
        timeSpentMinutes: 60,
      }),
      createLog({
        id: 'l-3',
        bookId: 'b-mixed',
        date: '2026-04-01',
        pagesRead: 40,
        timeSpentMinutes: 60,
      }),
    ]);

    const kpis = service.kpiSummary();
    expect(kpis.completedBooks).toBe(3);
    expect(kpis.completionRatePercent).toBe(100);
    // 120 + 80 + 320 + 40 + 60 + 150 = 770
    expect(kpis.pagesRead).toBe(770);
    expect(kpis.totalTimeMinutes).toBe(240);
    // Timed logs: 240 pages / 240 minutes = 60 pages/h
    expect(kpis.averageSpeedPagesPerHour).toBe(60);
    // Distinct active dates: Feb 02, Feb 10, Mar 15, Apr 01, Apr 05, May 02 -> 6
    expect(kpis.activeDaysCount).toBe(6);

    const trend = service.trendPoints();
    expect(trend).toHaveLength(12);
    expect(trend.find((p) => p.key === '2026-02')).toMatchObject({
      pages: 200,
      books: 1,
      timeMinutes: 180,
    });
    expect(trend.find((p) => p.key === '2026-03')).toMatchObject({
      pages: 320,
      books: 1,
      timeMinutes: 0,
    });
    expect(trend.find((p) => p.key === '2026-04')).toMatchObject({
      pages: 100,
      books: 0,
      timeMinutes: 60,
    });
    expect(trend.find((p) => p.key === '2026-05')).toMatchObject({
      pages: 150,
      books: 1,
      timeMinutes: 0,
    });
  });

  it('filters periods across current-year, last-12-months, specific-year, and all-time', () => {
    booksSignal.set([
      createBook({
        id: 'b-2024',
        title: 'Old Classic',
        author: 'Author 2024',
        totalPages: 250,
        currentPage: 250,
        status: 'completed',
        endDate: '2024-07-20',
      }),
      createBook({
        id: 'b-2025-dec',
        title: 'December Read',
        author: 'Author 2025',
        totalPages: 180,
        currentPage: 180,
        status: 'completed',
        endDate: '2025-12-12',
      }),
      createBook({
        id: 'b-2026',
        title: 'Current Year Read',
        author: 'Author 2026',
        totalPages: 300,
        currentPage: 300,
        status: 'completed',
        endDate: '2026-06-15',
      }),
    ]);

    logsSignal.set([
      createLog({
        id: 'l-2024',
        bookId: 'b-2024',
        date: '2024-07-10',
        pagesRead: 100,
        timeSpentMinutes: 90,
      }),
      createLog({
        id: 'l-2025',
        bookId: 'b-2025-dec',
        date: '2025-12-10',
        pagesRead: 180,
        timeSpentMinutes: 120,
      }),
      createLog({
        id: 'l-2026',
        bookId: 'b-2026',
        date: '2026-06-15',
        pagesRead: 300,
        timeSpentMinutes: 200,
      }),
    ]);

    expect(service.availableYears()).toEqual([2026, 2025, 2024]);

    // Default: current-year (2026)
    expect(service.kpiSummary().completedBooks).toBe(1);
    expect(service.kpiSummary().pagesRead).toBe(300);

    // Last 12 months from 2026-11 -> 2025-12 through 2026-11
    service.setPeriodMode('last-12-months');
    expect(service.kpiSummary().completedBooks).toBe(2);
    expect(service.kpiSummary().pagesRead).toBe(480);
    const rollingTrend = service.trendPoints();
    expect(rollingTrend).toHaveLength(12);
    expect(rollingTrend[0].key).toBe('2025-12');
    expect(rollingTrend[11].key).toBe('2026-11');

    // Specific year: 2024
    service.selectYear(2024);
    expect(service.periodMode()).toBe('specific-year');
    expect(service.selectedYear()).toBe(2024);
    expect(service.kpiSummary().completedBooks).toBe(1);
    expect(service.kpiSummary().pagesRead).toBe(250);
    expect(service.trendPoints()).toHaveLength(12);
    expect(service.trendPoints().find((p) => p.key === '2024-07')?.pages).toBe(250);

    // All-time with multiple years -> yearly chronological buckets (2024, 2025, 2026)
    service.setPeriodMode('all-time');
    expect(service.kpiSummary().completedBooks).toBe(3);
    expect(service.kpiSummary().pagesRead).toBe(730);
    const allTimeTrend = service.trendPoints();
    expect(allTimeTrend.map((p) => p.key)).toEqual(['2024', '2025', '2026']);
    expect(allTimeTrend.map((p) => p.pages)).toEqual([250, 180, 300]);

    // Switching back to current-year resets selectedYear to referenceDate year
    service.setPeriodMode('current-year');
    expect(service.selectedYear()).toBe(2026);
  });

  it('computes format, status, rating distributions and top authors ranking', () => {
    booksSignal.set([
      createBook({
        id: 'b-1',
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: 600,
        currentPage: 600,
        status: 'completed',
        format: 'Físico',
        rating: 9.5,
        endDate: '2026-01-20',
      }),
      createBook({
        id: 'b-2',
        title: 'Dune Messiah',
        author: 'Frank Herbert',
        totalPages: 300,
        currentPage: 300,
        status: 'completed',
        format: { id: 'ebook', name: 'Ebook' },
        rating: 8.5,
        endDate: '2026-02-20',
      }),
      createBook({
        id: 'b-3',
        title: 'Project Hail Mary',
        author: 'Andy Weir',
        totalPages: 450,
        currentPage: 200,
        status: 'reading',
        format: 'Audiolibro',
        rating: 9,
        updatedAt: '2026-03-01T10:00:00.000Z',
      }),
      createBook({
        id: 'b-4',
        title: 'Slow Start',
        author: 'Author D',
        totalPages: 220,
        currentPage: 50,
        status: 'abandoned',
        format: 'Físico',
        rating: 4,
        endDate: '2026-04-01',
      }),
      createBook({
        id: 'b-5',
        title: 'Queued Book',
        author: 'Author E',
        totalPages: 280,
        currentPage: 0,
        status: 'pending',
        format: 'Ebook',
        rating: 0,
        createdAt: '2026-05-01T10:00:00.000Z',
        updatedAt: '2026-05-01T10:00:00.000Z',
      }),
    ]);

    expect(service.formatDistribution()).toEqual([
      { formatKey: 'physical', count: 2, percentage: 40, pages: 650 },
      { formatKey: 'ebook', count: 2, percentage: 40, pages: 300 },
      { formatKey: 'audiobook', count: 1, percentage: 20, pages: 200 },
    ]);

    expect(service.statusDistribution()).toEqual({
      items: [
        { status: 'completed', count: 2, percentage: 40 },
        { status: 'reading', count: 1, percentage: 20 },
        { status: 'pending', count: 1, percentage: 20 },
        { status: 'abandoned', count: 1, percentage: 20 },
      ],
      completionRatePercent: 67,
      abandonmentRatePercent: 33,
    });

    const ratings = service.ratingDistribution();
    expect(ratings.ratedBooksCount).toBe(4);
    expect(ratings.averageRating).toBe(7.8);
    expect(ratings.buckets).toEqual([
      { label: '9–10', min: 9, max: 10, count: 2, percentage: 50 },
      { label: '7–8.5', min: 7, max: 8.5, count: 1, percentage: 25 },
      { label: '5–6.5', min: 5, max: 6.5, count: 0, percentage: 0 },
      { label: '< 5', min: 0, max: 4.5, count: 1, percentage: 25 },
    ]);

    expect(service.topAuthors()).toEqual([
      {
        author: 'Frank Herbert',
        booksCount: 2,
        completedBooksCount: 2,
        pagesRead: 900,
        averageRating: 9,
        ratedBooksCount: 2,
      },
      {
        author: 'Andy Weir',
        booksCount: 1,
        completedBooksCount: 0,
        pagesRead: 200,
        averageRating: 9,
        ratedBooksCount: 1,
      },
      {
        author: 'Author D',
        booksCount: 1,
        completedBooksCount: 0,
        pagesRead: 50,
        averageRating: 4,
        ratedBooksCount: 1,
      },
      {
        author: 'Author E',
        booksCount: 1,
        completedBooksCount: 0,
        pagesRead: 0,
        averageRating: 0,
        ratedBooksCount: 0,
      },
    ]);
  });

  it('computes weekday reading pace with peak day detection and period highlights', () => {
    booksSignal.set([
      createBook({
        id: 'b-1',
        title: 'Short Novel',
        author: 'Author One',
        totalPages: 240,
        currentPage: 240,
        status: 'completed',
        rating: 8.5,
        startDate: '2026-03-01',
        endDate: '2026-03-05',
      }),
      createBook({
        id: 'b-2',
        title: 'Epic Tome',
        author: 'Author Two',
        totalPages: 840,
        currentPage: 840,
        status: 'completed',
        rating: 9.5,
        startDate: '2026-04-01',
        endDate: '2026-04-11',
      }),
      createBook({
        id: 'b-3',
        title: 'Undated Read',
        author: 'Author Three',
        totalPages: 300,
        currentPage: 300,
        status: 'completed',
        endDate: '2026-06-01',
      }),
    ]);

    // 2026-03-02 = Monday (50p), 2026-03-04 = Wednesday (120p), 2026-03-07 = Saturday (60p)
    // 2026-03-11 = Wednesday (40p) -> Wednesday total = 160p (peak day)
    logsSignal.set([
      createLog({ id: 'l-1', bookId: 'b-1', date: '2026-03-02', pagesRead: 50 }),
      createLog({ id: 'l-2', bookId: 'b-1', date: '2026-03-04', pagesRead: 120 }),
      createLog({ id: 'l-3', bookId: 'b-1', date: '2026-03-07', pagesRead: 60 }),
      createLog({ id: 'l-4', bookId: 'b-1', date: '2026-03-11', pagesRead: 40 }),
    ]);

    const pace = service.weekdayPace();
    expect(pace).toHaveLength(7);
    expect(pace.reduce((sum, item) => sum + item.pages, 0)).toBe(service.kpiSummary().pagesRead);
    expect(pace.find((item) => item.dayKey === 'wed')?.pages).toBe(312);
    expect(pace.find((item) => item.dayKey === 'wed')?.sessionsCount).toBe(4);
    expect(pace.find((item) => item.dayKey === 'mon')?.isPeakDay).toBe(true);
    expect(pace.filter((item) => item.isPeakDay)).toHaveLength(1);

    const highlights = service.highlights();
    // b-2 distributes 840 pages across Apr 1-11; undated b-3 puts 300 pages on 2026-06-01 -> bestDay
    expect(highlights.bestDay).toEqual({ date: '2026-06-01', pages: 300 });
    expect(highlights.longestBookCompleted).toEqual({
      title: 'Epic Tome',
      author: 'Author Two',
      pages: 840,
    });
    // b-1: 4 days (Mar 1 -> Mar 5), b-2: 10 days (Apr 1 -> Apr 11) -> average = 7 days
    expect(highlights.averageDaysToFinishBook).toBe(7);
    expect(highlights.topRatedBook).toEqual({
      title: 'Epic Tome',
      author: 'Author Two',
      rating: 9.5,
    });
  });

  it('localizes trend labels when language switches between Spanish and English', async () => {
    service.setTrendMetric('time');
    expect(service.trendMetric()).toBe('time');

    await i18nService.setLocale('en');
    const enLabels = service.trendPoints().map((point) => point.label);
    expect(enLabels[0]).toBe('Jan');

    await i18nService.setLocale('es');
    const esLabels = service.trendPoints().map((point) => point.label);
    expect(esLabels[0]).toBe('Ene');
  });

  it('ignores out-of-range typo years (e.g. 2925, 0025) in availableYears and all-time trendPoints', () => {
    booksSignal.set([
      createBook({
        id: 'b-valid',
        title: 'Valid 2025 Book',
        status: 'completed',
        totalPages: 200,
        currentPage: 200,
        startDate: '2025-05-01',
        endDate: '2025-05-10',
        createdAt: '2025-05-01T10:00:00.000Z',
        updatedAt: '2025-05-10T10:00:00.000Z',
      }),
      createBook({
        id: 'b-typo-future',
        title: 'Typo Future Book',
        status: 'completed',
        totalPages: 300,
        currentPage: 300,
        startDate: '2925-05-01',
        endDate: '2925-05-15',
        createdAt: '2026-05-01T10:00:00.000Z',
        updatedAt: '2026-05-02T10:00:00.000Z',
      }),
      createBook({
        id: 'b-typo-past',
        title: 'Typo Past Book',
        status: 'reading',
        totalPages: 150,
        currentPage: 50,
        startDate: '0025-01-01',
        createdAt: '2026-05-01T10:00:00.000Z',
        updatedAt: '2026-05-02T10:00:00.000Z',
      }),
    ]);

    logsSignal.set([
      createLog({ id: 'l-typo', bookId: 'b-typo-future', date: '2925-05-02', pagesRead: 40 }),
      createLog({ id: 'l-valid', bookId: 'b-valid', date: '2025-05-03', pagesRead: 50 }),
    ]);

    const years = service.availableYears();
    expect(years).toEqual([2026, 2025]);
    expect(years).not.toContain(2925);
    expect(years).not.toContain(25);

    service.setPeriodMode('all-time');
    const allTimePoints = service.trendPoints();
    expect(allTimePoints.map((p) => p.key)).toEqual(['2025', '2026']);
    expect(allTimePoints.length).toBeLessThanOrEqual(2);
    // effectiveSpanDays should be anchored to 2025-05-01, not 0025-01-01
    expect(service.kpiSummary().averagePagesPerDay).toBeGreaterThan(0.1);
  });

  it('handles adaptive time metrics disclosure and effectiveTrendMetric fallback', () => {
    booksSignal.set([
      createBook({
        id: 'b-time',
        title: 'Timed Book',
        status: 'reading',
        totalPages: 300,
        currentPage: 100,
      }),
    ]);
    logsSignal.set([
      createLog({
        id: 'l-1',
        bookId: 'b-time',
        date: '2026-03-01',
        pagesRead: 60,
        timeSpentMinutes: 90,
      }),
    ]);

    appPreferences.updatePreferences({ trackReadingTime: true });
    service.setTrendMetric('time');
    expect(service.showTimeMetrics()).toBe(true);
    expect(service.availableTrendMetrics()).toEqual(['pages', 'books', 'time']);
    expect(service.effectiveTrendMetric()).toBe('time');

    appPreferences.updatePreferences({ trackReadingTime: false });
    expect(service.showTimeMetrics()).toBe(false);
    expect(service.availableTrendMetrics()).toEqual(['pages', 'books']);
    expect(service.effectiveTrendMetric()).toBe('pages');

    appPreferences.updatePreferences({ trackReadingTime: true });
    logsSignal.set([
      createLog({
        id: 'l-no-time',
        bookId: 'b-time',
        date: '2026-03-01',
        pagesRead: 60,
      }),
    ]);
    expect(service.showTimeMetrics()).toBe(false);
    expect(service.effectiveTrendMetric()).toBe('pages');
  });

  it('computes period-over-period YTD deltas and returns null deltas for all-time', () => {
    booksSignal.set([
      createBook({
        id: 'b-2025-ytd',
        title: '2025 YTD Book',
        status: 'completed',
        totalPages: 200,
        currentPage: 200,
        rating: 8,
        startDate: '2025-02-01',
        endDate: '2025-02-10',
        createdAt: '2025-02-01T10:00:00.000Z',
        updatedAt: '2025-02-10T10:00:00.000Z',
      }),
      createBook({
        id: 'b-2025-late',
        title: '2025 December Book (outside YTD)',
        status: 'completed',
        totalPages: 500,
        currentPage: 500,
        rating: 10,
        startDate: '2025-12-01',
        endDate: '2025-12-10',
        createdAt: '2025-12-01T10:00:00.000Z',
        updatedAt: '2025-12-10T10:00:00.000Z',
      }),
      createBook({
        id: 'b-2026-1',
        title: '2026 Book 1',
        status: 'completed',
        totalPages: 300,
        currentPage: 300,
        rating: 9,
        startDate: '2026-03-01',
        endDate: '2026-03-10',
      }),
      createBook({
        id: 'b-2026-2',
        title: '2026 Book 2',
        status: 'completed',
        totalPages: 100,
        currentPage: 100,
        rating: 9,
        startDate: '2026-04-01',
        endDate: '2026-04-05',
      }),
    ]);

    const deltas = service.kpiSummary().deltas;
    expect(deltas).not.toBeNull();
    expect(deltas!.completedBooks).toEqual({
      current: 2,
      previous: 1,
      deltaPercent: 100,
      direction: 'up',
    });
    expect(deltas!.pagesRead).toEqual({
      current: 400,
      previous: 200,
      deltaPercent: 100,
      direction: 'up',
    });

    service.setPeriodMode('all-time');
    expect(service.kpiSummary().deltas).toBeNull();
  });

  it('computes heatmap, goalProjection, genres, authors, length/longevity, eras, critic profile, sessionDepth, sagas, TBR, records & drilldowns', () => {
    booksSignal.set([
      createBook({
        id: 'b1',
        title: 'Dune',
        author: 'Frank Herbert',
        publisher: 'Ace',
        publicationYear: 1965,
        totalPages: 600,
        currentPage: 600,
        status: 'completed',
        format: 'Físico',
        rating: 9.5,
        genre: ['Sci-Fi', 'Classic'],
        startDate: '2026-01-01',
        endDate: '2026-01-11',
      }),
      createBook({
        id: 'b2',
        title: 'Foundation',
        author: 'Isaac Asimov',
        publisher: 'Gnome',
        publicationYear: 1951,
        totalPages: 240,
        currentPage: 240,
        status: 'completed',
        format: 'eBook',
        rating: 8.5,
        genre: ['  sci-fi  '],
        startDate: '2026-02-01',
        endDate: '2026-02-03',
      }),
      createBook({
        id: 'b3',
        title: 'Hyperion',
        author: 'Dan Simmons',
        publisher: 'Ace',
        publicationYear: 1989,
        totalPages: 480,
        currentPage: 480,
        status: 'completed',
        format: 'Físico',
        rating: 8.0,
        genre: ['Sci-Fi'],
        startDate: '2026-03-01',
        endDate: '2026-03-05',
      }),
      createBook({
        id: 'b4',
        title: 'Pending Tome',
        author: 'Frank Herbert',
        totalPages: 400,
        currentPage: 0,
        status: 'pending',
        createdAt: '2026-05-01T10:00:00.000Z',
        updatedAt: '2026-05-01T10:00:00.000Z',
      }),
    ]);

    logsSignal.set([
      // 2026-01-03 is Saturday (weekend), 2026-01-05 is Monday (weekday)
      createLog({
        id: 'l1',
        bookId: 'b1',
        date: '2026-01-03',
        pagesRead: 120,
        timeSpentMinutes: 120,
      }),
      createLog({
        id: 'l2',
        bookId: 'b1',
        date: '2026-01-05',
        pagesRead: 80,
        timeSpentMinutes: 80,
      }),
    ]);

    sagasSignal.set([
      {
        id: 's1',
        normalizedKey: 'dune',
        name: 'Dune Chronicles',
        authors: ['Frank Herbert'],
        books: [],
        timelineSlots: [],
        ownedCount: 2,
        totalTargetVolumes: 3,
        completedCount: 1,
        readingCount: 1,
        pendingCount: 0,
        abandonedCount: 0,
        discardedCount: 0,
        isDropped: false,
        missingVolumes: [3],
        totalPages: 1000,
        readPages: 600,
        progressPercent: 60,
        totalReadingMinutes: 200,
        nextBookToRead: null,
        statusCategory: 'reading',
        bentoScale: 'medium',
        lastActivityAt: '2026-01-11',
      },
    ]);

    // Heatmap
    const heatmap = service.heatmapData();
    expect(heatmap.weeks.length).toBeGreaterThanOrEqual(52);
    expect(heatmap.maxPagesDay).toBeGreaterThan(0);
    expect(heatmap.activeDays).toBeGreaterThanOrEqual(4);

    // Goal projection
    const goal = service.goalProjection();
    expect(goal.currentBooks).toBe(3);
    expect(goal.currentPages).toBe(1320);
    expect(goal.requiredPagesPerDay).toBeGreaterThan(0);

    // Genres DNA (canonical Root Genre unification of 'Sci-Fi' and '  sci-fi  ')
    const genres = service.genreDistribution();
    expect(genres[0].genre).toBe('Ciencia ficción');
    expect(genres[0].booksCount).toBe(3);

    // Length & longevity
    const { lengthBuckets, longevity } = service.lengthAndLongevity();
    expect(lengthBuckets.find((b) => b.key === 'short')?.count).toBe(1);
    expect(lengthBuckets.find((b) => b.key === 'medium')?.count).toBe(2);
    expect(lengthBuckets.find((b) => b.key === 'long')?.count).toBe(1);
    expect(longevity.sampleSize).toBe(3);
    expect(longevity.fastestBook?.title).toBe('Foundation');
    expect(longevity.slowestBook?.title).toBe('Dune');

    // Publication eras
    const eras = service.publicationEras();
    expect(eras.sampleSize).toBe(3);
    expect(eras.oldestBook?.publicationYear).toBe(1951);
    expect(eras.newestBook?.publicationYear).toBe(1989);

    // Rating distribution + critic profile
    const ratings = service.ratingDistribution();
    expect(ratings.ratedBooksCount).toBe(3);
    expect(ratings.medianRating).toBe(8.5);
    expect(ratings.criticProfile).toBe('generous');

    // Session depth
    const sessionDepth = service.sessionDepth();
    expect(sessionDepth.totalSessions).toBe(2);
    expect(sessionDepth.weekendPagesPercent).toBe(60);
    expect(sessionDepth.weekdayPagesPercent).toBe(40);
    expect(sessionDepth.longestSession?.pages).toBe(120);
    expect(sessionDepth.longestSession?.bookTitle).toBe('Dune');

    // Saga analytics
    const sagas = service.sagaAnalytics();
    expect(sagas.totalSagas).toBe(1);
    expect(sagas.activeSagas).toBe(1);
    expect(sagas.volumesRead).toBe(1);
    expect(sagas.volumesRemaining).toBe(2);

    // Backlog & publishers
    const backlogPubs = service.backlogAndPublishers();
    expect(backlogPubs.backlog.pendingBooksCount).toBe(1);
    expect(backlogPubs.backlog.pendingPagesTotal).toBe(400);
    expect(backlogPubs.backlog.estimatedMonthsToClear).toBeGreaterThan(0);
    expect(backlogPubs.topPublishers[0]).toMatchObject({ publisher: 'Ace', booksCount: 2 });

    // All-time records
    const records = service.allTimeRecords();
    expect(records.longestBook?.title).toBe('Dune');
    expect(records.shortestCompletedBook?.title).toBe('Foundation');
    expect(records.oldestPublicationBook?.publicationYear).toBe(1951);
    expect(records.highestRatedBook?.title).toBe('Dune');

    // Drill-down filters
    expect(service.getDrilldownBooks({ kind: 'genre', genre: 'sci-fi' })).toHaveLength(3);
    expect(service.getDrilldownBooks({ kind: 'era', era: '1960s' }).map((b) => b.id)).toEqual([
      'b1',
    ]);
    expect(
      service.getDrilldownBooks({ kind: 'length-bucket', bucket: 'short' }).map((b) => b.id)
    ).toEqual(['b2']);
    expect(service.getDrilldownBooks({ kind: 'publisher', publisher: 'Ace' })).toHaveLength(2);
    expect(
      service.getDrilldownBooks({ kind: 'date', date: '2026-01-03' }).map((b) => b.id)
    ).toEqual(['b1']);
  });

  it('distributes unlogged and partial books proportionally across span days and counts inferred sessions', () => {
    booksSignal.set([
      createBook({
        id: 'unlogged-book',
        title: 'Distributed Novel',
        totalPages: 100,
        currentPage: 100,
        status: 'completed',
        startDate: '2026-05-01',
        endDate: '2026-05-04',
      }),
      createBook({
        id: 'partial-book',
        title: 'Partial Novel',
        totalPages: 150,
        currentPage: 150,
        status: 'completed',
        startDate: '2026-05-10',
        endDate: '2026-05-12',
      }),
    ]);

    logsSignal.set([
      createLog({ id: 'l-p1', bookId: 'partial-book', date: '2026-05-10', pagesRead: 50 }),
    ]);

    const kpi = service.kpiSummary();
    expect(kpi.pagesRead).toBe(250);
    // 4 inferred sessions (May 1-4) + 1 explicit (May 10) + 2 inferred (May 11-12)
    expect(kpi.totalSessionsCount).toBe(7);
    expect(kpi.activeDaysCount).toBe(7);

    const heatmap = service.heatmapData();
    const inferredCell = heatmap.cells.find((c) => c.date === '2026-05-02');
    const explicitCell = heatmap.cells.find((c) => c.date === '2026-05-10');
    expect(inferredCell?.pages).toBe(25);
    expect(inferredCell?.isFullyInferred).toBe(true);
    expect(explicitCell?.pages).toBe(50);
    expect(explicitCell?.isFullyInferred).toBe(false);

    expect(
      service.getDrilldownBooks({ kind: 'date', date: '2026-05-02' }).map((b) => b.id)
    ).toEqual(['unlogged-book']);
    expect(
      service.getDrilldownBooks({ kind: 'date', date: '2026-05-11' }).map((b) => b.id)
    ).toEqual(['partial-book']);
  });

  it('computes topLongestBooks and topRatedBooks with deterministic tie-breakers and period filtering', () => {
    booksSignal.set([
      createBook({
        id: 'b-long-low',
        title: 'Alpha Tome',
        totalPages: 900,
        rating: 3,
        status: 'completed',
        endDate: '2026-02-10',
      }),
      createBook({
        id: 'b-long-high',
        title: 'Zeta Tome',
        totalPages: 900,
        rating: 5,
        status: 'completed',
        endDate: '2026-03-10',
      }),
      createBook({
        id: 'b-mid-best',
        title: 'Mid Masterpiece',
        totalPages: 500,
        rating: 5,
        status: 'completed',
        endDate: '2026-04-10',
      }),
      createBook({
        id: 'b-zero-pages',
        title: 'No Pages',
        totalPages: 0,
        rating: 4,
        status: 'completed',
        endDate: '2026-04-12',
      }),
      createBook({
        id: 'b-old-year',
        title: 'Old Giant',
        totalPages: 1200,
        rating: 5,
        status: 'completed',
        endDate: '2024-06-01',
      }),
    ]);
    logsSignal.set([]);

    // Current year (2026) excludes 2024 book
    expect(service.topLongestBooks().map((b) => b.bookId)).toEqual([
      'b-long-high',
      'b-long-low',
      'b-mid-best',
    ]);
    expect(service.topRatedBooks().map((b) => b.bookId)).toEqual([
      'b-long-high',
      'b-mid-best',
      'b-zero-pages',
      'b-long-low',
    ]);

    // All-time includes 2024 book at the top
    service.periodMode.set('all-time');
    expect(service.topLongestBooks()[0]?.bookId).toBe('b-old-year');
  });

  it('does not recompute allTimeRecords when switching periodMode', () => {
    booksSignal.set([
      createBook({
        id: 'b-1',
        title: 'Dune',
        totalPages: 500,
        rating: 5,
        status: 'completed',
        endDate: '2026-02-10',
      }),
    ]);
    logsSignal.set([
      {
        id: 'l-1',
        bookId: 'b-1',
        date: '2026-02-10',
        pagesRead: 50,
        createdAt: '2026-02-10T10:00:00Z',
      },
    ]);

    const initialRecords = service.allTimeRecords();
    service.periodMode.set('all-time');
    expect(service.allTimeRecords()).toBe(initialRecords);

    service.periodMode.set('last-12-months');
    expect(service.allTimeRecords()).toBe(initialRecords);
  });

  it('excludes pending books from Hall of Fame records by default and includes them when toggled to all', () => {
    booksSignal.set([
      createBook({
        id: 'b-pending-giant',
        title: 'Unread Tome',
        totalPages: 1200,
        publicationYear: 1850,
        rating: 10,
        status: 'pending',
      }),
      createBook({
        id: 'b-completed-mid',
        title: 'Completed Classic',
        totalPages: 420,
        publicationYear: 1965,
        rating: 9,
        status: 'completed',
        endDate: '2026-03-10',
      }),
    ]);
    logsSignal.set([]);

    const defaultRecords = service.allTimeRecords();
    expect(defaultRecords.longestBook?.bookId).toBe('b-completed-mid');
    expect(defaultRecords.oldestPublicationBook?.bookId).toBe('b-completed-mid');
    expect(defaultRecords.highestRatedBook?.bookId).toBe('b-completed-mid');

    service.setRecordsScope('all');
    const allRecords = service.allTimeRecords();
    expect(allRecords.longestBook?.bookId).toBe('b-pending-giant');
    expect(allRecords.oldestPublicationBook?.bookId).toBe('b-pending-giant');
    expect(allRecords.highestRatedBook?.bookId).toBe('b-pending-giant');
  });

  it('tracks deterministic ties on highestRatedBook and resolves book-ids drilldown in order', () => {
    booksSignal.set([
      createBook({
        id: 'b-10-short',
        title: 'Alpha Ten',
        totalPages: 250,
        rating: 10,
        status: 'completed',
        endDate: '2026-02-01',
      }),
      createBook({
        id: 'b-10-long',
        title: 'Zeta Ten',
        totalPages: 700,
        rating: 10,
        status: 'completed',
        endDate: '2026-03-01',
      }),
      createBook({
        id: 'b-10-mid',
        title: 'Beta Ten',
        totalPages: 250,
        rating: 10,
        status: 'completed',
        endDate: '2026-04-01',
      }),
      createBook({
        id: 'b-9',
        title: 'Nine Book',
        totalPages: 800,
        rating: 9,
        status: 'completed',
        endDate: '2026-05-01',
      }),
    ]);
    logsSignal.set([]);

    const records = service.allTimeRecords();
    expect(records.highestRatedBook?.bookId).toBe('b-10-long');
    expect(records.highestRatedBook?.tiedCount).toBe(3);
    expect(records.highestRatedBook?.tiedBookIds).toEqual(['b-10-long', 'b-10-short', 'b-10-mid']);

    const drilldownBooks = service.getDrilldownBooks({
      kind: 'book-ids',
      bookIds: records.highestRatedBook!.tiedBookIds,
      title: 'Highest rated',
    });
    expect(drilldownBooks.map((b) => b.id)).toEqual(['b-10-long', 'b-10-short', 'b-10-mid']);
    expect(service.topRatedBooks().map((b) => b.bookId)).toEqual([
      'b-10-long',
      'b-10-short',
      'b-10-mid',
      'b-9',
    ]);
  });

  it('excludes discarded books from TBR backlog, DNF rate, rankings, compositions, and all-time records', () => {
    booksSignal.set([
      createBook({
        id: 'b-comp',
        title: 'Completed Classic',
        author: 'Author One',
        totalPages: 300,
        currentPage: 300,
        status: 'completed',
        rating: 8,
        genre: ['Fantasy'],
        format: 'physical',
        endDate: '2026-03-01',
      }),
      createBook({
        id: 'b-pend',
        title: 'Active TBR',
        author: 'Author Two',
        totalPages: 250,
        currentPage: 0,
        status: 'pending',
        genre: ['Fantasy'],
        format: 'ebook',
      }),
      createBook({
        id: 'b-disc',
        title: 'Vetoed Giant',
        author: 'Vetoed Author',
        totalPages: 1200,
        currentPage: 0,
        status: 'discarded',
        discardReason: 'Saga dropped',
        rating: 10,
        publicationYear: 1901,
        genre: ['Horror'],
        format: 'audiobook',
      }),
    ]);
    logsSignal.set([
      {
        id: 'log-1',
        bookId: 'b-comp',
        date: '2026-03-01',
        pagesRead: 300,
        createdAt: '2026-03-01T10:00:00Z',
      },
    ]);

    service.setPeriodMode('all-time');
    service.setRecordsScope('all');

    expect(service.kpiSummary().completionRatePercent).toBe(100);
    expect(service.statusDistribution().abandonmentRatePercent).toBe(0);
    expect(service.backlogAndPublishers().backlog.pendingBooksCount).toBe(1);
    expect(service.backlogAndPublishers().backlog.pendingPagesTotal).toBe(250);
    expect(service.topLongestBooks().map((b) => b.bookId)).not.toContain('b-disc');
    expect(service.topRatedBooks().map((b) => b.bookId)).not.toContain('b-disc');
    expect(service.genreDistribution().map((g) => g.genre)).not.toContain('Horror');
    expect(service.formatDistribution().find((f) => f.formatKey === 'audiobook')?.count).toBe(0);
    expect(service.allTimeRecords().longestBook?.bookId).toBe('b-comp');
    expect(service.allTimeRecords().highestRatedBook?.bookId).toBe('b-comp');
  });

  it('excludes dropped sagas from remaining volume pressure while preserving completed volumes', () => {
    sagasSignal.set([
      {
        id: 'saga-dropped',
        normalizedKey: 'dropped trilogy',
        name: 'Dropped Trilogy',
        authors: ['Author'],
        books: [],
        timelineSlots: [],
        ownedCount: 3,
        totalTargetVolumes: 3,
        completedCount: 1,
        readingCount: 0,
        pendingCount: 0,
        abandonedCount: 0,
        discardedCount: 2,
        isDropped: true,
        missingVolumes: [],
        totalPages: 900,
        readPages: 300,
        progressPercent: 100,
        totalReadingMinutes: 120,
        nextBookToRead: null,
        statusCategory: 'dropped',
        bentoScale: 'compact',
        lastActivityAt: '2026-03-01T10:00:00Z',
      },
    ]);

    const sagas = service.sagaAnalytics();
    expect(sagas.activeSagas).toBe(0);
    expect(sagas.volumesRead).toBe(1);
    expect(sagas.volumesRemaining).toBe(0);
    expect(sagas.overallCompletionPercent).toBe(100);
  });

  it('includes readHistory completions in both historical and current year KPIs', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-06-15T12:00:00'));

      booksSignal.set([
        {
          id: 'reread-analytics-1',
          title: 'The Hobbit',
          author: 'J.R.R. Tolkien',
          totalPages: 310,
          currentPage: 310,
          status: 'completed',
          startDate: '2026-03-01',
          endDate: '2026-03-10',
          readHistory: [
            {
              id: 'rh-2024-1',
              startDate: '2024-07-01',
              finishDate: '2024-07-12',
              rating: 9,
            },
          ],
          createdAt: '2024-07-01T10:00:00Z',
          updatedAt: '2026-03-10T10:00:00Z',
        },
      ]);

      expect(service.availableYears()).toContain(2024);
      service.setPeriodMode('current-year');
      expect(service.kpiSummary().completedBooks).toBe(1);

      service.selectYear(2024);
      expect(service.kpiSummary().completedBooks).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('estimates backlog reading hours from readingSpeedWpm when logged pace lacks duration', () => {
    booksSignal.set([
      {
        id: 'tbr-wpm-1',
        title: 'Unread Tome',
        author: 'Author',
        totalPages: 260,
        currentPage: 0,
        status: 'pending',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ]);
    logsSignal.set([]);

    const prefs = TestBed.inject(AppPreferencesService);
    prefs.setReadingSpeedWpm(260);
    const backlog = service.backlogAndPublishers().backlog;
    expect(backlog.pendingPagesTotal).toBe(260);
    expect(backlog.isHoursEstimatedFromWpm).toBe(true);
    // 260 pages * 260 words/page / 260 WPM = 260 min = 4.3 hours
    expect(backlog.estimatedReadingHours).toBe(4.3);
  });
});
