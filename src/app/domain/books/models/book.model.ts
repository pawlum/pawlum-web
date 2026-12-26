import { BookStatus } from '@core/models/book-status.model';
import { AudiobookSummary } from '@domain/books/models/audiobook.model';
import { EbookSummary } from '@domain/books/models/ebook.model';

export {
  BOOK_RATING_MAX,
  BOOK_RATING_MIN,
  BOOK_RATING_STEP,
  BOOK_STATUS_CONFIG,
} from '@core/models/book-status.model';
export type { BookStatus, StatusBadgeConfig } from '@core/models/book-status.model';

// ==========================================
// Book Domain Model
// ==========================================

export interface BookFormat {
  id: string;
  name: string;
}

export interface BookSeries {
  id: string;
  name: string;
  volumeNumber?: number;
  notes?: string;
}

export interface SeriesInfo {
  seriesName: string;
  orderInSeries: number;
  prequelBookId?: string;
  sequelBookId?: string;
}

export interface BookReadSession {
  id: string;
  startDate?: string;
  finishDate: string;
  rating?: number;
  notes?: string;
}

export interface BookLoanInfo {
  borrower: string;
  lentDate: string;
  notes?: string;
}

export type LiteraryCategory = 'fiction' | 'non-fiction';

export type BookOwnershipStatus = 'owned' | 'borrowed' | 'wishlist' | 'unowned';

export const SUPPORTED_PURCHASE_CURRENCIES = [
  'EUR',
  'USD',
  'GBP',
  'MXN',
  'ARS',
  'COP',
  'CLP',
  'CAD',
  'BRL',
  'JPY',
] as const;

export type PurchaseCurrency = (typeof SUPPORTED_PURCHASE_CURRENCIES)[number];

export interface Book {
  id: string;
  isbn?: string;
  asin?: string;
  title: string;
  author: string;
  translators?: string[];
  language?: string;
  publisher?: string;
  publicationYear?: number;
  literaryCategory?: LiteraryCategory;

  totalPages: number;
  currentPage: number;
  totalWords?: number;
  totalCharacters?: number;
  currentWords?: number;
  totalChapters?: number;
  currentChapter?: number;

  status: BookStatus;
  discardReason?: string;
  ownershipStatus?: BookOwnershipStatus;
  purchasePrice?: number;
  purchaseCurrency?: string;
  purchaseDate?: string;
  format?: BookFormat | string;
  formats?: (BookFormat | string)[];
  series?: BookSeries;
  seriesInfo?: SeriesInfo;
  coverUrl?: string;
  rating?: number;
  genre?: string[];
  shelves?: string[];
  loan?: BookLoanInfo;

  startDate?: string;
  endDate?: string;
  synopsis?: string;
  notes?: string;
  ebook?: EbookSummary;
  audiobook?: AudiobookSummary;
  readHistory?: BookReadSession[];

  createdAt: string;
  updatedAt: string;
}

export interface BookCreateDto {
  title: string;
  author: string;
  isbn?: string;
  asin?: string;
  translators?: string[];
  language?: string;
  publisher?: string;
  publicationYear?: number;
  literaryCategory?: LiteraryCategory;
  totalPages: number;
  currentPage: number;
  totalCharacters?: number;
  totalChapters?: number;
  currentChapter?: number;
  status: BookStatus;
  discardReason?: string;
  ownershipStatus?: BookOwnershipStatus;
  purchasePrice?: number;
  purchaseCurrency?: string;
  purchaseDate?: string;
  format?: BookFormat | string;
  formats?: (BookFormat | string)[];
  series?: BookSeries;
  coverUrl?: string;
  rating?: number;
  genre?: string[];
  shelves?: string[];
  loan?: BookLoanInfo;
  startDate?: string;
  endDate?: string;
  synopsis?: string;
  notes?: string;
  ebook?: EbookSummary;
  audiobook?: AudiobookSummary;
  readHistory?: BookReadSession[];
}

export interface BookUpdateDto extends Partial<BookCreateDto> {
  id: string;
  updatedAt: string;
}

export type ReadingLogSource = 'manual' | 'ebook' | 'audiobook';

export interface ReadingLog {
  id: string;
  bookId: string;
  date: string;
  pagesRead: number;
  timeSpentMinutes?: number;
  notes?: string;
  source?: ReadingLogSource;
  progressPercentDelta?: number;
  startFraction?: number;
  endFraction?: number;
  createdAt: string;
}

export interface ReadingGoals {
  year: number;
  targetBooks: number;
  targetPages: number;
}

export const DEFAULT_READING_GOALS: ReadingGoals = {
  year: new Date().getFullYear(),
  targetBooks: 12,
  targetPages: 3000,
};

export interface DayActivity {
  dayIndex: number;
  dayKey: 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
  date: string;
  active: boolean;
  isToday: boolean;
}

export interface StreakInfo {
  currentStreak: number;
  longestStreak: number;
  hasReadToday: boolean;
  weeklyActivity: DayActivity[];
}

export interface AnnualProgress {
  year: number;
  completedBooks: number;
  pagesRead: number;
}

export interface ReadingStats {
  totalBooks: number;
  completedBooks: number;
  readingBooks: number;
  pendingBooks: number;
  totalPagesRead: number;
  totalTimeSpentMinutes: number;
  averagePagesPerDay: number;
  averageReadingSpeedPagesPerHour: number;
  monthlyPages: { month: string; pages: number }[];
  statusDistribution: { status: BookStatus; count: number }[];
  streakInfo: StreakInfo;
  annualProgress: AnnualProgress;
}

// ==========================================
// Presentation & Localization Constants
// ==========================================

export const BOOK_STATUS_LABELS: Record<BookStatus, string> = {
  pending: 'Por leer',
  reading: 'Leyendo',
  completed: 'Completado',
  abandoned: 'Abandonado',
  discarded: 'Descartado',
};
