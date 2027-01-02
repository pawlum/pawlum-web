import { AudiobookMetadataRecord } from '@domain/books/models/audiobook.model';
import { AudiobookMetadataRecordSchema } from '@domain/books/schemas/audiobook.schema';
import { Book, ReadingGoals, ReadingLog } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { BookSchema, ReadingLogSchema } from '@domain/books/schemas/book.schema';
import { ReadingAnnotationSchema } from '@domain/books/schemas/reading-annotation.schema';
import { sanitizeFutureIsoDate } from '../../books/utils/temporal-bounds.utils';
import { SeriesMetadata } from '@domain/series/models/series.model';
import { SeriesMetadataSchema } from '@domain/series/schemas/series.schema';
import {
  BackupAudiobookManifestEntry,
  BackupEbookManifestEntry,
  BackupPreferences,
} from '../models/data-portability.model';
import { BackupEnvelopeSchema, MAX_BACKUP_RECORDS } from './backup-payload.schema';
import { normalizeImportedBookCandidate } from './backup-book-normalization.utils';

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
