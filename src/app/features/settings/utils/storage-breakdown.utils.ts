import { Book, ReadingGoals, ReadingLog } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { SeriesMetadata } from '@domain/series/models/series.model';
import {
  BackupPreferences,
  PersistentStorageRequestResult,
  StorageBreakdownSummary,
  StorageHealthStatus,
  StoragePersistenceStatus,
} from '../models/data-portability.model';

const UTF8_ENCODER = new TextEncoder();
const LOCALSTORAGE_NEAR_LIMIT_BYTES = 4 * 1024 * 1024;

function measureUtf8Bytes(value: string): number {
  return UTF8_ENCODER.encode(value).byteLength;
}

export function resolveStorageHealthStatus(
  usingIndexedDb: boolean,
  totalBookstackBytes: number,
  browserUsageBytes: number | null,
  browserQuotaBytes: number | null
): StorageHealthStatus {
  if (!usingIndexedDb && totalBookstackBytes > LOCALSTORAGE_NEAR_LIMIT_BYTES) {
    return 'near-limit';
  }

  if (browserQuotaBytes !== null && browserQuotaBytes > 0) {
    const usage = browserUsageBytes ?? totalBookstackBytes;
    const ratio = usage / browserQuotaBytes;
    if (ratio > 0.85) return 'near-limit';
    if (ratio >= 0.6) return 'moderate';
  }

  return 'healthy';
}

export async function requestNavigatorPersistentStorage(): Promise<PersistentStorageRequestResult> {
  if (
    typeof navigator === 'undefined' ||
    !('storage' in navigator) ||
    typeof navigator.storage?.persist !== 'function'
  ) {
    return 'unsupported';
  }

  try {
    const granted = await navigator.storage.persist();
    return granted ? 'persisted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export async function queryStoragePersistenceStatus(): Promise<StoragePersistenceStatus> {
  if (
    typeof navigator === 'undefined' ||
    !('storage' in navigator) ||
    typeof navigator.storage?.persisted !== 'function'
  ) {
    return 'unsupported';
  }

  try {
    const isPersisted = await navigator.storage.persisted();
    return isPersisted ? 'persisted' : 'best-effort';
  } catch {
    return 'unsupported';
  }
}

export interface StorageBreakdownInput {
  books: readonly Book[];
  readingLogs: readonly ReadingLog[];
  annotations?: readonly ReadingAnnotation[];
  seriesMetadata: readonly SeriesMetadata[];
  readingGoals: ReadingGoals;
  preferences: BackupPreferences;
  coverTintsBytes?: number;
  storedCoverBlobsBytes?: number;
  storedCoverBlobsCount?: number;
  ebookFilesBytes: number;
  ebookFilesCount: number;
  audiobookFilesBytes?: number;
  audiobookFilesCount?: number;
  usingIndexedDb: boolean;
  quotaEstimate: { usageBytes: number | null; quotaBytes: number | null };
  persistenceStatus: StoragePersistenceStatus;
  indexedDbInfo: { dbName: string; version: number; objectStoresCount: number };
}

export function computeStorageBreakdownSummary(
  input: StorageBreakdownInput
): StorageBreakdownSummary {
  let coversBase64Bytes = input.storedCoverBlobsBytes ?? 0;
  let coversCount = input.storedCoverBlobsCount ?? 0;

  const booksWithoutDataCovers = input.books.map((book) => {
    if (book.coverUrl && book.coverUrl.startsWith('data:image/')) {
      coversBase64Bytes += measureUtf8Bytes(book.coverUrl);
      coversCount++;
      const { coverUrl: _coverUrl, ...rest } = book;
      return rest;
    }
    return book;
  });

  const booksMetadataBytes =
    measureUtf8Bytes(JSON.stringify(booksWithoutDataCovers)) +
    measureUtf8Bytes(JSON.stringify(input.seriesMetadata));
  const readingLogsBytes = measureUtf8Bytes(JSON.stringify(input.readingLogs));
  const annotationsBytes = measureUtf8Bytes(JSON.stringify(input.annotations ?? []));
  const preferencesBytes =
    measureUtf8Bytes(JSON.stringify({ readingGoals: input.readingGoals, ...input.preferences })) +
    (input.coverTintsBytes ?? 0);
  const audiobookFilesBytes = input.audiobookFilesBytes ?? 0;
  const totalBookstackBytes =
    booksMetadataBytes +
    coversBase64Bytes +
    input.ebookFilesBytes +
    audiobookFilesBytes +
    readingLogsBytes +
    annotationsBytes +
    preferencesBytes;

  const healthStatus = resolveStorageHealthStatus(
    input.usingIndexedDb,
    totalBookstackBytes,
    input.quotaEstimate.usageBytes,
    input.quotaEstimate.quotaBytes
  );

  return {
    engine: input.usingIndexedDb ? 'indexeddb' : 'localstorage',
    persistenceStatus: input.persistenceStatus,
    indexedDbInfo: input.indexedDbInfo,
    totalBookstackBytes,
    booksMetadataBytes,
    coversBase64Bytes,
    ebookFilesBytes: input.ebookFilesBytes,
    audiobookFilesBytes,
    readingLogsBytes,
    annotationsBytes,
    preferencesBytes,
    booksCount: input.books.length,
    coversCount,
    ebookFilesCount: input.ebookFilesCount,
    audiobookFilesCount: input.audiobookFilesCount ?? 0,
    readingLogsCount: input.readingLogs.length,
    annotationsCount: input.annotations?.length ?? 0,
    browserUsageBytes: input.quotaEstimate.usageBytes,
    browserQuotaBytes: input.quotaEstimate.quotaBytes,
    healthStatus,
  };
}

export function triggerBrowserFileDownload(
  doc: Document,
  content: string | Uint8Array,
  filename: string,
  mimeType: string
): void {
  const blobPart: BlobPart = content instanceof Uint8Array ? new Uint8Array(content) : content;
  const blob = new Blob([blobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = url;
  link.download = filename;
  try {
    doc.body.appendChild(link);
    link.click();
  } finally {
    if (link.parentNode) {
      link.parentNode.removeChild(link);
    }
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
