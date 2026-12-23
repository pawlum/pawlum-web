import { Book, BookOwnershipStatus, BookStatus } from '@domain/books/models/book.model';

export type AnalyticsPeriodMode = 'current-year' | 'last-12-months' | 'all-time' | 'specific-year';

export type AnalyticsTrendMetric = 'pages' | 'books' | 'time';

export type AnalyticsFormatKey = 'physical' | 'ebook' | 'audiobook';

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type HeatmapIntensityLevel = 0 | 1 | 2 | 3 | 4;

export type CriticProfile = 'generous' | 'balanced' | 'selective' | 'insufficient';

export type LengthBucketKey = 'short' | 'medium' | 'long' | 'epic';

export type PublicationEraKey =
  'pre-1950' | '1950s' | '1960s' | '1970s' | '1980s' | '1990s' | '2000s' | '2010s' | '2020s+';

export interface AnalyticsDeltaBadge {
  current: number;
  previous: number;
  deltaPercent: number | null;
  direction: 'up' | 'down' | 'flat';
}

export interface AnalyticsKpiDeltas {
  completedBooks: AnalyticsDeltaBadge;
  pagesRead: AnalyticsDeltaBadge;
  activeDaysCount: AnalyticsDeltaBadge;
  averageRating: AnalyticsDeltaBadge;
}

export interface AnalyticsKpiSummary {
  completedBooks: number;
  completionRatePercent: number;
  pagesRead: number;
  averagePagesPerDay: number;
  totalTimeMinutes: number;
  averageSpeedPagesPerHour: number;
  activeDaysCount: number;
  currentStreak: number;
  longestStreak: number;
  averageRating: number;
  averagePagesPerCompletedBook: number;
  totalSessionsCount: number;
  deltas: AnalyticsKpiDeltas | null;
}

export interface AnalyticsTrendPoint {
  key: string;
  label: string;
  pages: number;
  books: number;
  timeMinutes: number;
}

export interface FormatDistributionItem {
  formatKey: AnalyticsFormatKey;
  count: number;
  percentage: number;
  pages: number;
}

export interface StatusDistributionItem {
  status: BookStatus;
  count: number;
  percentage: number;
}

export interface StatusDistributionSummary {
  items: StatusDistributionItem[];
  completionRatePercent: number;
  abandonmentRatePercent: number;
}

export interface RatingBucketItem {
  label: string;
  min: number;
  max: number;
  count: number;
  percentage: number;
}

export interface RatingDistributionSummary {
  averageRating: number;
  medianRating: number;
  standardDeviation: number;
  criticProfile: CriticProfile;
  ratedBooksCount: number;
  buckets: RatingBucketItem[];
}

export interface AuthorRankItem {
  author: string;
  booksCount: number;
  completedBooksCount: number;
  pagesRead: number;
  averageRating: number;
  ratedBooksCount: number;
}

export interface WeekdayPaceItem {
  dayKey: WeekdayKey;
  pages: number;
  sessionsCount: number;
  percentageOfPeak: number;
  isPeakDay: boolean;
}

export interface AnalyticsHighlights {
  bestDay: { date: string; pages: number } | null;
  longestBookCompleted: { title: string; author: string; pages: number } | null;
  averageDaysToFinishBook: number | null;
  topRatedBook: { title: string; author: string; rating: number } | null;
}

export interface AnalyticsHeatmapCell {
  date: string;
  pages: number;
  booksCount: number;
  timeMinutes: number;
  intensityLevel: HeatmapIntensityLevel;
  inPeriod: boolean;
  hasInferredActivity?: boolean;
  isFullyInferred?: boolean;
}

export interface AnalyticsHeatmapSummary {
  cells: AnalyticsHeatmapCell[];
  weeks: AnalyticsHeatmapCell[][];
  activeDays: number;
  totalDays: number;
  consistencyPercent: number;
  periodLongestStreak: number;
  maxPagesDay: number;
  startDate: string;
  endDate: string;
}

export interface AnalyticsGoalProjection {
  year: number;
  targetBooks: number;
  targetPages: number;
  currentBooks: number;
  currentPages: number;
  elapsedYearPercent: number;
  booksPercent: number;
  pagesPercent: number;
  projectedBooks: number;
  projectedPages: number;
  booksAheadOrBehind: number;
  pagesAheadOrBehind: number;
  requiredPagesPerDay: number;
  onTrackBooks: boolean;
  onTrackPages: boolean;
}

export interface GenreStatItem {
  genre: string;
  booksCount: number;
  pagesRead: number;
  percentage: number;
  averageRating: number;
  ratedBooksCount: number;
}

export interface LengthBucketItem {
  key: LengthBucketKey;
  count: number;
  percentage: number;
  averageRating: number;
  ratedBooksCount: number;
}

export interface BookDurationRecord {
  bookId: string;
  title: string;
  author: string;
  days: number;
  coverUrl?: string;
}

export interface LongevitySummary {
  averageDays: number | null;
  medianDays: number | null;
  fastestBook: BookDurationRecord | null;
  slowestBook: BookDurationRecord | null;
  sampleSize: number;
}

export interface LengthAndLongevitySummary {
  lengthBuckets: LengthBucketItem[];
  longevity: LongevitySummary;
}

export interface PublicationEraItem {
  era: PublicationEraKey;
  count: number;
  percentage: number;
}

export interface BookPublicationRecord {
  bookId: string;
  title: string;
  author: string;
  publicationYear: number;
  coverUrl?: string;
  tiedCount: number;
  tiedBookIds: string[];
}

export interface PublicationErasSummary {
  eras: PublicationEraItem[];
  oldestBook: BookPublicationRecord | null;
  newestBook: BookPublicationRecord | null;
  averagePublicationYear: number | null;
  sampleSize: number;
}

export interface SessionRecord {
  date: string;
  pages: number;
  bookId: string;
  bookTitle: string;
}

export interface SessionDepthSummary {
  weekendPagesPercent: number;
  weekdayPagesPercent: number;
  averagePagesPerSession: number;
  longestSession: SessionRecord | null;
  totalSessions: number;
}

export interface SagaStatItem {
  sagaId: string;
  name: string;
  readPages: number;
  totalPages: number;
  progressPercent: number;
  completedCount: number;
  totalTargetVolumes: number;
  statusCategory: 'reading' | 'completed' | 'pending' | 'dropped';
}

export interface SagaAnalyticsSummary {
  totalSagas: number;
  completedSagas: number;
  activeSagas: number;
  overallCompletionPercent: number;
  volumesRead: number;
  volumesRemaining: number;
  topSagasByPages: SagaStatItem[];
}

export interface BacklogForecastSummary {
  pendingBooksCount: number;
  pendingPagesTotal: number;
  monthlyPagesPace: number;
  estimatedMonthsToClear: number | null;
  estimatedReadingHours: number | null;
  isHoursEstimatedFromWpm: boolean;
}

export interface PublisherStatItem {
  publisher: string;
  booksCount: number;
  pagesRead: number;
}

export interface BacklogAndPublishersSummary {
  backlog: BacklogForecastSummary;
  topPublishers: PublisherStatItem[];
}

export type OwnershipBreakdownKey = BookOwnershipStatus | 'unspecified';

export interface OwnershipBreakdownItem {
  key: OwnershipBreakdownKey;
  count: number;
  percentage: number;
}

export interface SpendTimelinePoint {
  key: string;
  label: string;
  amount: number;
  booksCount: number;
}

export interface CurrencySpendSummary {
  currency: string;
  periodSpend: number;
  periodBooksCount: number;
  allTimeSpend: number;
  allTimeBooksCount: number;
  averageCostPerBook: number;
  averageCostPerPage: number | null;
  estimatedDateCount: number;
  timeline: SpendTimelinePoint[];
}

export interface OwnershipSpendingSummary {
  totalBooks: number;
  hasOwnershipData: boolean;
  hasSpendingData: boolean;
  breakdown: OwnershipBreakdownItem[];
  currencies: CurrencySpendSummary[];
}

export interface BookPagesRecord {
  bookId: string;
  title: string;
  author: string;
  pages: number;
  coverUrl?: string;
  tiedCount: number;
  tiedBookIds: string[];
}

export interface BookRatingRecord {
  bookId: string;
  title: string;
  author: string;
  rating: number;
  coverUrl?: string;
  tiedCount: number;
  tiedBookIds: string[];
}

export type AllTimeRecordsScope = 'completed' | 'all';

export interface TopBookRankItem {
  bookId: string;
  title: string;
  author: string;
  coverUrl?: string;
  status: BookStatus;
  totalPages: number;
  rating: number | null;
}

export interface AllTimeRecordsSummary {
  longestBook: BookPagesRecord | null;
  shortestCompletedBook: BookPagesRecord | null;
  highestVolumeMonth: { monthKey: string; pages: number; booksCount: number } | null;
  bestSingleDay: { date: string; pages: number } | null;
  longestStreakAllTime: number;
  oldestPublicationBook: BookPublicationRecord | null;
  mostProlificYear: { year: number; booksCount: number; pagesRead: number } | null;
  highestRatedBook: BookRatingRecord | null;
}

export type AnalyticsDrilldownFilter =
  | { kind: 'genre'; genre: string }
  | { kind: 'author'; author: string }
  | { kind: 'format'; formatKey: AnalyticsFormatKey }
  | { kind: 'status'; status: BookStatus }
  | { kind: 'rating-bucket'; min: number; max: number; label: string }
  | { kind: 'length-bucket'; bucket: LengthBucketKey }
  | { kind: 'era'; era: PublicationEraKey }
  | { kind: 'date'; date: string }
  | { kind: 'publisher'; publisher: string }
  | { kind: 'book-ids'; bookIds: string[]; title: string };

export interface AnalyticsDrilldownItem {
  book: Book;
  pagesInContext?: number;
  minutesInContext?: number;
  isEstimated?: boolean;
  sagaId?: string;
  sagaName?: string;
}
