import { AudiobookMetadataRecord } from '@domain/books/models/audiobook.model';
import { isIdbCoverUrl } from '../../../core/utils/cover-blob.utils';
import { Book, ReadingGoals, ReadingLog } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { isValidIsbn } from '../../books/utils/isbn.utils';
import { SeriesMetadata } from '@domain/series/models/series.model';
import {
  convertSagaSnapshotToSeriesMetadata,
  convertShareableMetadataToBook,
  isEntityShareSnapshotPayload,
  normalizeSnapshotSlug,
  parseEntityShareSnapshot,
} from '@shared/schemas/entity-share-snapshot.schema';
import {
  BackupPreferences,
  BookstackBackupEnvelope,
  EncryptedBackupEnvelope,
  EncryptedBackupPayloadType,
  ImportPreviewSummary,
} from '../models/data-portability.model';
import { EncryptedBackupEnvelopeSchema, parseBackupJson } from '../schemas/backup.schema';
import { BackupCryptoError, decryptBackupPayload } from './backup-crypto.utils';
import { detectImportFormat, parseCsvCatalog } from './csv-catalog.utils';

import { countBookConflicts, countSnapshotBookConflicts } from './backup-merge-books.utils';

export function isEntityShareSnapshotPreset(preset?: string): boolean {
  return preset === 'pawlum-book-share' || preset === 'pawlum-saga-share';
}

export function computePostImportCoverageStats(allBooks: readonly Book[]): {
  missingCoversCount: number;
  missingCoversWithIsbnCount: number;
  incompleteMetadataCount: number;
} {
  const booksWithoutCovers = allBooks.filter((book) => !book.coverUrl?.trim());
  const missingCoversWithIsbnCount = booksWithoutCovers.filter((book) =>
    Boolean(book.isbn && isValidIsbn(book.isbn))
  ).length;
  const incompleteMetadataCount = allBooks.filter((book) => {
    const missingCover = !book.coverUrl?.trim();
    const missingPages = book.totalPages <= 1;
    const missingYear = !book.publicationYear;
    const missingPublisher = !book.publisher?.trim();
    const missingIsbn = !book.isbn || !isValidIsbn(book.isbn);
    return missingCover || missingPages || missingYear || missingPublisher || missingIsbn;
  }).length;

  return {
    missingCoversCount: booksWithoutCovers.length,
    missingCoversWithIsbnCount,
    incompleteMetadataCount,
  };
}

export function analyzeImportFileContent(
  fileName: string,
  rawContent: string,
  existingBooks: readonly Book[]
): ImportPreviewSummary {
  const format = detectImportFormat(fileName, rawContent);

  if (format === 'json') {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawContent);
    } catch {
      throw new Error('Invalid JSON syntax in backup file.');
    }

    if (isEntityShareSnapshotPayload(parsedJson)) {
      const snapshotResult = parseEntityShareSnapshot(parsedJson);
      if (!snapshotResult.success) {
        throw new Error(snapshotResult.error);
      }

      const nowIso = new Date().toISOString();
      const snapshot = snapshotResult.data;
      let validBooks: Book[];
      let validSeriesMetadata: SeriesMetadata[] = [];

      if (snapshot.type === 'pawlum-book-share') {
        const slug = normalizeSnapshotSlug(snapshot.book.title);
        validBooks = [
          convertShareableMetadataToBook(snapshot.book, `share-book-${slug}-0`, nowIso),
        ];
      } else {
        const sagaSlug = normalizeSnapshotSlug(snapshot.saga.name);
        validSeriesMetadata = [convertSagaSnapshotToSeriesMetadata(snapshot.saga, nowIso)];
        validBooks = snapshot.volumes.map((volume, idx) =>
          convertShareableMetadataToBook(
            {
              ...volume,
              series: volume.series ?? {
                id: `series-${sagaSlug}`,
                name: snapshot.saga.name,
                volumeNumber: idx + 1,
              },
            },
            `share-saga-${sagaSlug}-${idx}`,
            nowIso
          )
        );
      }

      const { duplicateBooksCount, newBooksCount } = countSnapshotBookConflicts(
        existingBooks,
        validBooks
      );

      return {
        format: 'json',
        detectedSourcePreset: snapshot.type,
        fileName,
        validBooks,
        validReadingLogs: [],
        validAnnotations: [],
        validSeriesMetadata,
        readingGoals: null,
        preferences: null,
        hasPreferences: false,
        invalidBooksCount: 0,
        invalidLogsCount: 0,
        invalidAnnotationsCount: 0,
        invalidSeriesMetadataCount: 0,
        duplicateBooksCount,
        newBooksCount,
      };
    }

    const validation = parseBackupJson(parsedJson);
    if (!validation.success) throw new Error(validation.error);

    const { duplicateBooksCount, newBooksCount } = countBookConflicts(
      existingBooks,
      validation.data.validBooks
    );

    return {
      format: 'json',
      fileName,
      validBooks: validation.data.validBooks,
      validReadingLogs: validation.data.validReadingLogs,
      validAnnotations: validation.data.validAnnotations ?? [],
      validSeriesMetadata: validation.data.validSeriesMetadata,
      validAudiobookMetadata: validation.data.validAudiobookMetadata ?? [],
      readingGoals: validation.data.readingGoals,
      preferences: validation.data.preferences,
      hasPreferences: validation.data.preferences !== null,
      invalidBooksCount: validation.data.invalidBooksCount,
      invalidLogsCount: validation.data.invalidLogsCount,
      invalidAnnotationsCount: validation.data.invalidAnnotationsCount ?? 0,
      invalidSeriesMetadataCount: validation.data.invalidSeriesMetadataCount,
      invalidAudiobookMetadataCount: validation.data.invalidAudiobookMetadataCount ?? 0,
      duplicateBooksCount,
      newBooksCount,
    };
  }

  const csvResult = parseCsvCatalog(rawContent);
  const { duplicateBooksCount, newBooksCount } = countBookConflicts(
    existingBooks,
    csvResult.validBooks
  );

  return {
    format: 'csv',
    ...(csvResult.detectedSourcePreset
      ? { detectedSourcePreset: csvResult.detectedSourcePreset }
      : {}),
    fileName,
    validBooks: csvResult.validBooks,
    validReadingLogs: [],
    validAnnotations: [],
    validSeriesMetadata: [],
    readingGoals: null,
    preferences: null,
    hasPreferences: false,
    invalidBooksCount: csvResult.invalidBooksCount,
    invalidLogsCount: 0,
    invalidAnnotationsCount: 0,
    invalidSeriesMetadataCount: 0,
    duplicateBooksCount,
    newBooksCount,
  };
}

export function buildBookstackBackupEnvelope(input: {
  books: readonly Book[];
  readingLogs: readonly ReadingLog[];
  annotations?: readonly ReadingAnnotation[];
  seriesMetadata: readonly SeriesMetadata[];
  audiobookMetadata?: readonly AudiobookMetadataRecord[];
  readingGoals: ReadingGoals;
  includeCovers: boolean;
  preferences?: BackupPreferences;
}): BookstackBackupEnvelope {
  const books = input.books.map((book) => {
    const isLocalCover = book.coverUrl?.startsWith('data:image/') || isIdbCoverUrl(book.coverUrl);
    if (input.includeCovers || !isLocalCover) return { ...book };
    const stripped = { ...book };
    delete stripped.coverUrl;
    return stripped;
  });

  return {
    schemaVersion: 1,
    app: 'BookStack',
    exportedAt: new Date().toISOString(),
    books,
    readingLogs: [...input.readingLogs],
    ...(input.annotations !== undefined ? { annotations: [...input.annotations] } : {}),
    seriesMetadata: [...input.seriesMetadata],
    ...(input.audiobookMetadata && input.audiobookMetadata.length > 0
      ? { audiobookMetadata: [...input.audiobookMetadata] }
      : {}),
    readingGoals: { ...input.readingGoals },
    ...(input.preferences ? { preferences: input.preferences } : {}),
  };
}

export async function decryptEncryptedBackupContent(
  rawContent: string,
  password: string,
  decryptor: (
    envelope: EncryptedBackupEnvelope,
    password: string
  ) => Promise<{
    payloadType: EncryptedBackupPayloadType;
    bytes: Uint8Array;
    text: string | null;
  }> = decryptBackupPayload
) {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawContent);
  } catch {
    throw new BackupCryptoError(
      'UNSUPPORTED_FORMAT',
      'Invalid JSON syntax in encrypted backup file.'
    );
  }

  const validated = EncryptedBackupEnvelopeSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new BackupCryptoError(
      'UNSUPPORTED_FORMAT',
      'Unsupported or malformed encrypted backup envelope.'
    );
  }

  return decryptor(validated.data, password);
}
