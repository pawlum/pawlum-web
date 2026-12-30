import '../../../core/zod-config';
import * as z from 'zod';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import {
  MIN_HISTORICAL_PUBLICATION_YEAR,
  getMaxAllowedYear,
} from '@core/utils/temporal-bounds.utils';
import { AudiobookSummarySchema } from '@domain/books/schemas/audiobook-summary.schema';
import { EbookSummarySchema } from '@domain/books/schemas/ebook.schema';

export const BookStatusSchema = z.enum([
  'pending',
  'reading',
  'completed',
  'abandoned',
  'discarded',
]);

export const LiteraryCategorySchema = z.enum(['fiction', 'non-fiction']);

export const BookOwnershipStatusSchema = z.enum(['owned', 'borrowed', 'wishlist', 'unowned']);

export const PURCHASE_CURRENCY_REGEX = /^[A-Z]{3}$/;

export const BookFormatSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(100),
});

export const BookSeriesSchema = z.object({
  id: z.string().min(1).max(128),
  name: z.string().min(1).max(300),
  volumeNumber: z.number().min(0).max(10_000).optional(),
  notes: z.string().max(5_000).optional(),
});

export const SeriesInfoSchema = z.object({
  seriesName: z.string().min(1).max(300),
  orderInSeries: z.number().min(0).max(10_000),
  prequelBookId: z.string().max(128).optional(),
  sequelBookId: z.string().max(128).optional(),
});

const ISO_DATE_STRING_REGEX = /^\d{4}-\d{2}-\d{2}(?:T.*)?$/;
const ID_128 = z.string().min(1).max(128);
const REQ_64 = z.string().min(1).max(64);
const ISO_DATE = z.string().min(10).max(64).regex(ISO_DATE_STRING_REGEX);
const ISO_DATE_OPT = ISO_DATE.optional();

const OPT_STR_300 = z.string().max(300).optional();
const OPT_RATING = z.number().min(0).max(10).optional();
const OPT_WORDS = z.number().min(0).max(100_000_000).optional();
const OPT_CHAPTER = z.number().min(0).max(50_000).optional();

export const BookReadSessionSchema = z.object({
  id: ID_128,
  startDate: ISO_DATE_OPT,
  finishDate: ISO_DATE,
  rating: OPT_RATING,
  notes: z.string().max(2_000).optional(),
});

export const BookLoanInfoSchema = z.object({
  borrower: z.string().trim().min(1).max(120),
  lentDate: ISO_DATE,
  notes: z.string().max(1_000).optional(),
});

const SAFE_RASTER_DATA_URL_REGEX =
  /^data:image\/(webp|jpeg|jpg|png|gif|avif);base64,[a-z0-9+/=\s]+$/i;

export function isSafeCoverUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) {
    return true;
  }

  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:') ||
    (trimmed.startsWith('idb-cover://') &&
      trimmed.length > 'idb-cover://'.length &&
      !/[\s<>"']/.test(trimmed)) ||
    SAFE_RASTER_DATA_URL_REGEX.test(trimmed)
  );
}

export const BookSchema = z
  .object({
    id: ID_128,
    isbn: z.string().max(32).optional(),
    asin: z.string().trim().min(1).max(20).optional(),
    title: z.string().min(1).max(500),
    author: z.string().min(1).max(500),
    translators: z.array(z.string().trim().min(1).max(120)).max(15).optional(),
    language: z.string().trim().min(1).max(32).optional(),
    publisher: z.string().max(300).optional(),
    publicationYear: z
      .number()
      .int()
      .min(MIN_HISTORICAL_PUBLICATION_YEAR)
      .refine((year) => year <= getMaxAllowedYear(), {
        message: 'publicationYear cannot exceed currentYear + 1',
      })
      .optional(),
    literaryCategory: LiteraryCategorySchema.optional(),
    totalPages: z.number().int().min(1, 'totalPages must be at least 1').max(100_000),
    currentPage: z.number().int().min(0).max(100_000),
    totalWords: OPT_WORDS,
    totalCharacters: z.number().min(0).max(500_000_000).optional(),
    currentWords: OPT_WORDS,
    totalChapters: OPT_CHAPTER,
    currentChapter: OPT_CHAPTER,
    status: BookStatusSchema,
    discardReason: OPT_STR_300,
    ownershipStatus: BookOwnershipStatusSchema.optional(),
    purchasePrice: z.number().min(0).max(1_000_000).optional(),
    purchaseCurrency: z
      .string()
      .trim()
      .toUpperCase()
      .max(3)
      .regex(PURCHASE_CURRENCY_REGEX)
      .optional(),
    purchaseDate: ISO_DATE_OPT,
    format: z.union([BookFormatSchema, z.string().max(100)]).optional(),
    formats: z
      .array(z.union([BookFormatSchema, z.string().max(100)]))
      .max(10)
      .optional(),
    series: BookSeriesSchema.optional(),
    seriesInfo: SeriesInfoSchema.optional(),
    coverUrl: z
      .string()
      .max(500_000)
      .refine(isSafeCoverUrl, { message: 'Unsupported or unsafe cover URL scheme' })
      .optional(),
    rating: OPT_RATING,
    genre: z.array(z.string().max(100)).max(30).optional(),
    shelves: z.array(z.string().min(1).max(60)).max(20).optional(),
    loan: BookLoanInfoSchema.optional(),
    startDate: z.string().max(64).optional(),
    endDate: z.string().max(64).optional(),
    synopsis: z.string().max(10_000).optional(),
    notes: z.string().max(20_000).optional(),
    ebook: EbookSummarySchema.optional(),
    audiobook: AudiobookSummarySchema.optional(),
    readHistory: z.array(BookReadSessionSchema).max(50).optional(),
    createdAt: REQ_64,
    updatedAt: REQ_64,
  })
  .refine((data) => data.currentPage <= data.totalPages, {
    message: 'currentPage cannot exceed totalPages',
    path: ['currentPage'],
  });

const OPTIONAL_FRACTION_SCHEMA = z.number().min(0).max(1).optional();

export const ReadingLogSchema = z.object({
  id: ID_128,
  bookId: ID_128,
  date: REQ_64,
  pagesRead: z.number().min(0).max(100_000),
  timeSpentMinutes: z.number().min(0).max(10_080).optional(),
  notes: z.string().max(5_000).optional(),
  source: z.enum(['manual', 'ebook', 'audiobook']).optional(),
  progressPercentDelta: z.number().min(0).max(100).optional(),
  startFraction: OPTIONAL_FRACTION_SCHEMA,
  endFraction: OPTIONAL_FRACTION_SCHEMA,
  createdAt: REQ_64,
});

/**
 * Repairs legacy records saved from Explore with `totalPages: 0` when page counts were missing.
 */
function normalizeLegacyZeroPages(record: unknown): unknown {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return record;
  }
  const candidate = record as Record<string, unknown>;
  if (candidate['totalPages'] === 0) {
    const currentPage = candidate['currentPage'];
    return {
      ...candidate,
      totalPages: 1,
      ...(currentPage === 0 || currentPage === undefined ? { currentPage: 0 } : {}),
    };
  }
  return record;
}

/**
 * Validates raw persisted book records with Zod, discarding corrupted items safely.
 */
export function parseStoredBooks(records: unknown[]): Book[] {
  const validBooks: Book[] = [];

  for (const record of records) {
    const parsed = BookSchema.safeParse(normalizeLegacyZeroPages(record));
    if (parsed.success) {
      validBooks.push(parsed.data);
    } else {
      console.warn('[BookSchema] Discarded invalid stored book record:', parsed.error.issues);
    }
  }

  return validBooks;
}

/**
 * Validates raw persisted reading log records with Zod, discarding corrupted items safely.
 */
export function parseStoredReadingLogs(records: unknown[]): ReadingLog[] {
  const validLogs: ReadingLog[] = [];

  for (const record of records) {
    const parsed = ReadingLogSchema.safeParse(record);
    if (parsed.success) {
      validLogs.push(parsed.data);
    } else {
      console.warn('[ReadingLogSchema] Discarded invalid stored reading log:', parsed.error.issues);
    }
  }

  return validLogs;
}
