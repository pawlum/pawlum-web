import '../../../core/zod-config';
import * as z from 'zod';
import { AudiobookMetadataRecord } from '@domain/books/models/audiobook.model';
import {
  AUDIOBOOK_MAX_DURATION_SECONDS,
  AUDIOBOOK_MAX_SIZE_BYTES,
  AUDIOBOOK_MAX_TRACKS,
  AudiobookFormatSchema,
  AudiobookMetadataRecordSchema,
} from '@domain/books/schemas/audiobook.schema';
import { Book, BookStatus, ReadingGoals, ReadingLog } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { BookSchema, ReadingLogSchema } from '@domain/books/schemas/book.schema';
import { EbookFormatSchema } from '@domain/books/schemas/ebook.schema';
import { ReadingAnnotationSchema } from '@domain/books/schemas/reading-annotation.schema';
import {
  normalizeGenreList,
  normalizeShelfList,
  parseRawGenreInput,
} from '@domain/books/utils/tag-normalization.utils';
import {
  MIN_HISTORICAL_PUBLICATION_YEAR,
  getMaxAllowedYear,
  sanitizeFutureIsoDate,
  suggestCorrectedYear,
} from '../../books/utils/temporal-bounds.utils';
import { ReadingGoalsSchema } from '@domain/books/schemas/reading-goals.schema';
import { AppPreferencesSchema } from '../../../core/schemas/app-preferences.schema';
import { SeriesMetadata } from '@domain/series/models/series.model';
import { SeriesMetadataSchema } from '@domain/series/schemas/series.schema';
import {
  BackupAudiobookManifestEntry,
  BackupEbookManifestEntry,
  BackupPreferences,
} from '../models/data-portability.model';

export const BackupPreferencesSchema = z.object({
  locale: z.enum(['es', 'en']).optional(),
  theme: z.enum(['light', 'dark', 'amoled', 'system']).optional(),
  themePack: z.enum(['editorial', 'minimal', 'feline']).optional(),
  accent: z.enum(['blue', 'indigo', 'emerald', 'amber', 'rose']).optional(),
  desktopDockPosition: z.enum(['left', 'right', 'top', 'bottom']).optional(),
  mobileDockPosition: z.enum(['top', 'bottom']).optional(),
  catalogViewMode: z.enum(['grid', 'detailed', 'compact']).optional(),
  catalogSort: z
    .enum([
      'recent',
      'title-asc',
      'title-desc',
      'author-asc',
      'rating-desc',
      'progress-desc',
      'pages-desc',
    ])
    .optional(),
  appPreferences: AppPreferencesSchema.partial().optional(),
  confirmSuppressions: z
    .array(z.enum(['deleteReadingLog', 'unlinkSagaBook', 'manualAntiqueYear']))
    .max(16)
    .optional(),
});

export const ENCRYPTED_BACKUP_MIN_ITERATIONS = 100_000;
export const ENCRYPTED_BACKUP_MAX_ITERATIONS = 2_000_000;

export const EncryptedBackupEnvelopeSchema = z.object({
  format: z.literal('bookstack-encrypted-backup'),
  version: z.union([z.literal(1), z.literal(2)]),
  payloadType: z.enum(['json', 'zip']),
  kdf: z.literal('PBKDF2-SHA256'),
  iterations: z
    .number()
    .int()
    .min(ENCRYPTED_BACKUP_MIN_ITERATIONS)
    .max(ENCRYPTED_BACKUP_MAX_ITERATIONS),
  cipher: z.literal('AES-GCM-256'),
  salt: z.string().min(1).max(256),
  iv: z.string().min(1).max(256),
  ciphertext: z.string().min(1).max(140_000_000),
  exportedAt: z.string().min(1).max(64),
});

export function isEncryptedBackupPayload(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return false;
  }
  return (raw as Record<string, unknown>)['format'] === 'bookstack-encrypted-backup';
}

const MAX_BACKUP_RECORDS = 25_000;

export const BackupEbookManifestEntrySchema = z.object({
  bookId: z.string().min(1).max(128),
  path: z.string().min(1).max(300),
  fileName: z.string().min(1).max(500),
  mimeType: z.string().min(1).max(160),
  format: EbookFormatSchema,
  sizeBytes: z.number().int().nonnegative().max(1_073_741_824),
  uploadedAt: z.string().min(1).max(64),
});

export const BackupAudiobookManifestEntrySchema = z.object({
  bookId: z.string().min(1).max(128),
  trackId: z.string().min(1).max(256),
  trackIndex: z
    .number()
    .int()
    .min(0)
    .max(AUDIOBOOK_MAX_TRACKS - 1),
  path: z.string().min(1).max(400),
  title: z.string().min(1).max(500),
  fileName: z.string().min(1).max(500),
  mimeType: z.string().min(1).max(128),
  format: AudiobookFormatSchema,
  durationSeconds: z.number().min(0).max(AUDIOBOOK_MAX_DURATION_SECONDS),
  sizeBytes: z.number().int().nonnegative().max(AUDIOBOOK_MAX_SIZE_BYTES),
  uploadedAt: z.string().min(1).max(64),
});

export const BackupEnvelopeSchema = z.object({
  schemaVersion: z.literal(1),
  app: z.literal('BookStack'),
  exportedAt: z.string().min(1).max(64),
  books: z.array(z.unknown()).max(MAX_BACKUP_RECORDS),
  readingLogs: z
    .array(z.unknown())
    .max(MAX_BACKUP_RECORDS * 5)
    .default([]),
  annotations: z.array(z.unknown()).max(100_000).optional(),
  seriesMetadata: z.array(z.unknown()).max(MAX_BACKUP_RECORDS).default([]),
  readingGoals: ReadingGoalsSchema.nullable().optional(),
  preferences: BackupPreferencesSchema.optional(),
  ebooks: z.array(BackupEbookManifestEntrySchema).max(MAX_BACKUP_RECORDS).optional(),
  audiobookMetadata: z.array(z.unknown()).max(MAX_BACKUP_RECORDS).optional(),
  audiobooks: z.array(BackupAudiobookManifestEntrySchema).max(100_000).optional(),
});

export interface ParsedBackupPayload {
  validBooks: Book[];
  validReadingLogs: ReadingLog[];
  validAnnotations?: ReadingAnnotation[];
  validSeriesMetadata: SeriesMetadata[];
  validAudiobookMetadata?: AudiobookMetadataRecord[];
  readingGoals: ReadingGoals | null;
  preferences: BackupPreferences | null;
  ebooksManifest?: BackupEbookManifestEntry[];
  audiobooksManifest?: BackupAudiobookManifestEntry[];
  invalidBooksCount: number;
  invalidLogsCount: number;
  invalidAnnotationsCount?: number;
  invalidSeriesMetadataCount: number;
  invalidAudiobookMetadataCount?: number;
}

export type BackupParseResult =
  { success: true; data: ParsedBackupPayload } | { success: false; error: string };

const STATUS_ALIAS_MAP: Record<string, BookStatus> = {
  pending: 'pending',
  pendiente: 'pending',
  'por leer': 'pending',
  'to-read': 'pending',
  'to read': 'pending',
  unread: 'pending',
  reading: 'reading',
  leyendo: 'reading',
  'en lectura': 'reading',
  'currently-reading': 'reading',
  'currently reading': 'reading',
  completed: 'completed',
  completado: 'completed',
  terminado: 'completed',
  finished: 'completed',
  leido: 'completed',
  leído: 'completed',
  read: 'completed',
  abandoned: 'abandoned',
  abandonado: 'abandoned',
  dropped: 'abandoned',
  dnf: 'abandoned',
  discarded: 'discarded',
  descartado: 'discarded',
  vetoed: 'discarded',
  vetado: 'discarded',
  skipped: 'discarded',
  omitido: 'discarded',
};

function generateFallbackUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `book-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function parseFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return undefined;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function normalizeStatusValue(value: unknown): BookStatus {
  if (typeof value !== 'string') {
    return 'pending';
  }
  const normalized = value.trim().toLowerCase();
  return STATUS_ALIAS_MAP[normalized] ?? 'pending';
}

function cleanOptionalFields(normalized: Record<string, unknown>): void {
  const nullableStringFields = [
    'isbn',
    'asin',
    'language',
    'publisher',
    'literaryCategory',
    'ownershipStatus',
    'purchaseCurrency',
    'purchaseDate',
    'coverUrl',
    'startDate',
    'endDate',
    'notes',
    'discardReason',
  ] as const;

  for (const field of nullableStringFields) {
    const val = normalized[field];
    if (val === null || (typeof val === 'string' && val.trim() === '')) {
      delete normalized[field];
    }
  }

  if (normalized['series'] === null) {
    delete normalized['series'];
  }
  if (normalized['seriesInfo'] === null) {
    delete normalized['seriesInfo'];
  }
  if (normalized['format'] === null || normalized['format'] === '') {
    delete normalized['format'];
  }
  if (normalized['formats'] === null) {
    delete normalized['formats'];
  }
  if (normalized['shelves'] === null) {
    delete normalized['shelves'];
  }
  if (normalized['loan'] === null) {
    delete normalized['loan'];
  }
  if (normalized['readHistory'] === null) {
    delete normalized['readHistory'];
  }
  if (normalized['translators'] === null) {
    delete normalized['translators'];
  }
  if (normalized['purchasePrice'] === null || normalized['purchasePrice'] === '') {
    delete normalized['purchasePrice'];
  }
  if (normalized['totalChapters'] === null || normalized['totalChapters'] === '') {
    delete normalized['totalChapters'];
  }
  if (normalized['currentChapter'] === null || normalized['currentChapter'] === '') {
    delete normalized['currentChapter'];
  }
}

/**
 * Normalizes external or AI-generated book records prior to strict Zod validation so
 * missing IDs, timestamps, status aliases, numeric strings, or unknown `totalPages`
 * are safely defaulted instead of discarding valid catalog entries.
 */
export function normalizeImportedBookCandidate(raw: unknown): unknown {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return raw;
  }

  const record = raw as Record<string, unknown>;
  const title = typeof record['title'] === 'string' ? record['title'].trim() : '';
  const author = typeof record['author'] === 'string' ? record['author'].trim() : '';

  if (!title || !author) {
    return raw;
  }

  const nowIso = new Date().toISOString();
  const normalized: Record<string, unknown> = {
    ...record,
    title,
    author,
    id:
      typeof record['id'] === 'string' && record['id'].trim().length > 0
        ? record['id'].trim()
        : generateFallbackUuid(),
    createdAt:
      typeof record['createdAt'] === 'string' && record['createdAt'].trim().length > 0
        ? record['createdAt'].trim()
        : nowIso,
    updatedAt:
      typeof record['updatedAt'] === 'string' && record['updatedAt'].trim().length > 0
        ? record['updatedAt'].trim()
        : nowIso,
    status: normalizeStatusValue(record['status']),
  };

  cleanOptionalFields(normalized);

  if (typeof normalized['startDate'] === 'string' && normalized['startDate'].trim().length > 0) {
    normalized['startDate'] = sanitizeFutureIsoDate(normalized['startDate']);
  }
  if (typeof normalized['endDate'] === 'string' && normalized['endDate'].trim().length > 0) {
    normalized['endDate'] = sanitizeFutureIsoDate(normalized['endDate']);
  }

  const parsedCurrentPage = parseFiniteNumber(record['currentPage']);
  let currentPage =
    parsedCurrentPage !== undefined && parsedCurrentPage >= 0 ? Math.floor(parsedCurrentPage) : 0;

  const parsedTotalPages = parseFiniteNumber(record['totalPages']);
  const totalPages =
    parsedTotalPages !== undefined && parsedTotalPages >= 1
      ? Math.floor(parsedTotalPages)
      : Math.max(1, currentPage);

  if (currentPage > totalPages && totalPages > 1) {
    currentPage = totalPages;
  }

  normalized['currentPage'] = currentPage;
  normalized['totalPages'] = totalPages;

  const parsedYear = parseFiniteNumber(record['publicationYear']);
  if (parsedYear !== undefined) {
    const truncatedYear = Math.trunc(parsedYear);
    if (truncatedYear > getMaxAllowedYear()) {
      normalized['publicationYear'] = suggestCorrectedYear(truncatedYear);
    } else if (truncatedYear >= MIN_HISTORICAL_PUBLICATION_YEAR) {
      normalized['publicationYear'] = truncatedYear;
    } else {
      delete normalized['publicationYear'];
    }
  } else if (record['publicationYear'] === null || record['publicationYear'] === '') {
    delete normalized['publicationYear'];
  }

  const parsedRating = parseFiniteNumber(record['rating']);
  if (parsedRating !== undefined) {
    normalized['rating'] = parsedRating;
  } else if (record['rating'] === null || record['rating'] === '') {
    delete normalized['rating'];
  }

  const parsedPurchasePrice = parseFiniteNumber(record['purchasePrice']);
  if (parsedPurchasePrice !== undefined) {
    normalized['purchasePrice'] = parsedPurchasePrice;
  } else if (record['purchasePrice'] === null || record['purchasePrice'] === '') {
    delete normalized['purchasePrice'];
  }

  const parsedTotalChapters = parseFiniteNumber(record['totalChapters']);
  if (parsedTotalChapters !== undefined) {
    normalized['totalChapters'] = parsedTotalChapters;
  } else if (record['totalChapters'] === null || record['totalChapters'] === '') {
    delete normalized['totalChapters'];
  }

  const parsedCurrentChapter = parseFiniteNumber(record['currentChapter']);
  if (parsedCurrentChapter !== undefined) {
    normalized['currentChapter'] = parsedCurrentChapter;
  } else if (record['currentChapter'] === null || record['currentChapter'] === '') {
    delete normalized['currentChapter'];
  }

  if (typeof normalized['purchaseCurrency'] === 'string') {
    const trimmedCurrency = normalized['purchaseCurrency'].trim().toUpperCase();
    if (trimmedCurrency) {
      normalized['purchaseCurrency'] = trimmedCurrency;
    } else {
      delete normalized['purchaseCurrency'];
    }
  }

  if (
    typeof normalized['purchaseDate'] === 'string' &&
    normalized['purchaseDate'].trim().length > 0
  ) {
    normalized['purchaseDate'] = sanitizeFutureIsoDate(normalized['purchaseDate']);
  }

  if (typeof normalized['literaryCategory'] === 'string') {
    const trimmedCategory = normalized['literaryCategory'].trim().toLowerCase();
    if (trimmedCategory) {
      normalized['literaryCategory'] = trimmedCategory;
    } else {
      delete normalized['literaryCategory'];
    }
  }

  if (typeof normalized['ownershipStatus'] === 'string') {
    const trimmedOwnership = normalized['ownershipStatus'].trim().toLowerCase();
    if (trimmedOwnership) {
      normalized['ownershipStatus'] = trimmedOwnership;
    } else {
      delete normalized['ownershipStatus'];
    }
  }

  const rawTranslators = record['translators'];
  if (typeof rawTranslators === 'string') {
    const translators = rawTranslators
      .split('|')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (translators.length > 0) {
      normalized['translators'] = translators;
    } else {
      delete normalized['translators'];
    }
  } else if (Array.isArray(rawTranslators)) {
    const translators = rawTranslators
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (translators.length > 0) {
      normalized['translators'] = translators;
    } else {
      delete normalized['translators'];
    }
  } else if (rawTranslators === null) {
    delete normalized['translators'];
  }

  const rawGenreSource = record['genre'] ?? record['genres'] ?? record['tags'];
  delete normalized['genres'];
  delete normalized['tags'];

  if (typeof rawGenreSource === 'string') {
    const items = parseRawGenreInput(rawGenreSource);
    if (items.length > 0) {
      normalized['genre'] = items;
    } else {
      delete normalized['genre'];
    }
  } else if (Array.isArray(rawGenreSource)) {
    const items = normalizeGenreList(
      rawGenreSource.filter((item): item is string => typeof item === 'string')
    );
    if (items.length > 0) {
      normalized['genre'] = items;
    } else {
      delete normalized['genre'];
    }
  } else if (rawGenreSource === null) {
    delete normalized['genre'];
  }

  const rawShelvesSource = record['shelves'];
  if (typeof rawShelvesSource === 'string') {
    const shelves = normalizeShelfList(rawShelvesSource.split(/[,;|]/));
    if (shelves.length > 0) {
      normalized['shelves'] = shelves;
    } else {
      delete normalized['shelves'];
    }
  } else if (Array.isArray(rawShelvesSource)) {
    const shelves = normalizeShelfList(
      rawShelvesSource.filter((item): item is string => typeof item === 'string')
    );
    if (shelves.length > 0) {
      normalized['shelves'] = shelves;
    } else {
      delete normalized['shelves'];
    }
  }

  if (
    normalized['loan'] &&
    typeof normalized['loan'] === 'object' &&
    !Array.isArray(normalized['loan'])
  ) {
    const rawLoan = normalized['loan'] as Record<string, unknown>;
    const borrower = typeof rawLoan['borrower'] === 'string' ? rawLoan['borrower'].trim() : '';
    const lentDate = typeof rawLoan['lentDate'] === 'string' ? rawLoan['lentDate'].trim() : '';
    const notes = typeof rawLoan['notes'] === 'string' ? rawLoan['notes'].trim() : '';
    if (borrower && lentDate) {
      normalized['loan'] = {
        borrower,
        lentDate,
        ...(notes ? { notes } : {}),
      };
    } else {
      delete normalized['loan'];
    }
  }

  return normalized;
}

function filterBooks(rawBooks: unknown[]): { validBooks: Book[]; invalidBooksCount: number } {
  const validBooks: Book[] = [];
  let invalidBooksCount = 0;

  for (const item of rawBooks) {
    const parsed = BookSchema.safeParse(normalizeImportedBookCandidate(item));
    if (parsed.success) {
      validBooks.push(parsed.data);
    } else {
      invalidBooksCount += 1;
    }
  }

  return { validBooks, invalidBooksCount };
}

function filterReadingLogs(rawLogs: unknown[]): {
  validReadingLogs: ReadingLog[];
  invalidLogsCount: number;
} {
  const validReadingLogs: ReadingLog[] = [];
  let invalidLogsCount = 0;

  for (const item of rawLogs) {
    const candidate =
      item !== null &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      typeof (item as Record<string, unknown>)['date'] === 'string'
        ? {
            ...(item as Record<string, unknown>),
            date: sanitizeFutureIsoDate((item as Record<string, unknown>)['date'] as string),
          }
        : item;
    const parsed = ReadingLogSchema.safeParse(candidate);
    if (parsed.success) {
      validReadingLogs.push(parsed.data);
    } else {
      invalidLogsCount += 1;
    }
  }

  return { validReadingLogs, invalidLogsCount };
}

function filterReadingAnnotations(rawAnnotations: unknown[] | undefined): {
  validAnnotations: ReadingAnnotation[];
  invalidAnnotationsCount: number;
} {
  if (!rawAnnotations || rawAnnotations.length === 0) {
    return { validAnnotations: [], invalidAnnotationsCount: 0 };
  }
  const validAnnotations: ReadingAnnotation[] = [];
  let invalidAnnotationsCount = 0;

  for (const item of rawAnnotations) {
    const parsed = ReadingAnnotationSchema.safeParse(item);
    if (parsed.success) {
      validAnnotations.push(parsed.data);
    } else {
      invalidAnnotationsCount += 1;
    }
  }

  return { validAnnotations, invalidAnnotationsCount };
}

function filterSeriesMetadata(rawSeriesMetadata: unknown[]): {
  validSeriesMetadata: SeriesMetadata[];
  invalidSeriesMetadataCount: number;
} {
  const validSeriesMetadata: SeriesMetadata[] = [];
  let invalidSeriesMetadataCount = 0;

  for (const item of rawSeriesMetadata) {
    const parsed = SeriesMetadataSchema.safeParse(item);
    if (parsed.success) {
      validSeriesMetadata.push(parsed.data);
    } else {
      invalidSeriesMetadataCount += 1;
    }
  }

  return { validSeriesMetadata, invalidSeriesMetadataCount };
}

function filterAudiobookMetadata(rawAudiobookMetadata: unknown[] | undefined): {
  validAudiobookMetadata: AudiobookMetadataRecord[];
  invalidAudiobookMetadataCount: number;
} {
  if (!rawAudiobookMetadata || rawAudiobookMetadata.length === 0) {
    return { validAudiobookMetadata: [], invalidAudiobookMetadataCount: 0 };
  }
  const validAudiobookMetadata: AudiobookMetadataRecord[] = [];
  let invalidAudiobookMetadataCount = 0;

  for (const item of rawAudiobookMetadata) {
    const parsed = AudiobookMetadataRecordSchema.safeParse(item);
    if (parsed.success) {
      validAudiobookMetadata.push(parsed.data);
    } else {
      invalidAudiobookMetadataCount += 1;
    }
  }

  return { validAudiobookMetadata, invalidAudiobookMetadataCount };
}

/**
 * Parses either a full BookStack versioned backup envelope or a legacy raw Book[] array,
 * validating individual book, reading log, and series metadata records without rejecting
 * the entire payload when a subset of entries is malformed.
 */
export function parseBackupJson(raw: unknown): BackupParseResult {
  if (Array.isArray(raw)) {
    if (raw.length > MAX_BACKUP_RECORDS) {
      return {
        success: false,
        error: `Backup exceeds maximum record limit (${MAX_BACKUP_RECORDS}).`,
      };
    }
    const { validBooks, invalidBooksCount } = filterBooks(raw);
    return {
      success: true,
      data: {
        validBooks,
        validReadingLogs: [],
        validAnnotations: [],
        validSeriesMetadata: [],
        readingGoals: null,
        preferences: null,
        invalidBooksCount,
        invalidLogsCount: 0,
        invalidAnnotationsCount: 0,
        invalidSeriesMetadataCount: 0,
      },
    };
  }

  const envelope = BackupEnvelopeSchema.safeParse(raw);
  if (!envelope.success) {
    return {
      success: false,
      error: envelope.error.issues.map((issue) => issue.message).join('; '),
    };
  }

  const { validBooks, invalidBooksCount } = filterBooks(envelope.data.books);
  const { validReadingLogs, invalidLogsCount } = filterReadingLogs(envelope.data.readingLogs);
  const { validAnnotations, invalidAnnotationsCount } = filterReadingAnnotations(
    envelope.data.annotations
  );
  const { validSeriesMetadata, invalidSeriesMetadataCount } = filterSeriesMetadata(
    envelope.data.seriesMetadata
  );
  const { validAudiobookMetadata, invalidAudiobookMetadataCount } = filterAudiobookMetadata(
    envelope.data.audiobookMetadata
  );

  return {
    success: true,
    data: {
      validBooks,
      validReadingLogs,
      validAnnotations,
      validSeriesMetadata,
      validAudiobookMetadata,
      readingGoals: envelope.data.readingGoals ?? null,
      preferences: envelope.data.preferences ?? null,
      ebooksManifest: envelope.data.ebooks ?? [],
      audiobooksManifest: envelope.data.audiobooks ?? [],
      invalidBooksCount,
      invalidLogsCount,
      invalidAnnotationsCount,
      invalidSeriesMetadataCount,
      invalidAudiobookMetadataCount,
    },
  };
}
