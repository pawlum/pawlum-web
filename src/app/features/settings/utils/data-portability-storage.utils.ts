import { CoverBlobService } from '@core/services/cover-blob.service';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { ReadingStatsService } from '@domain/books/services/reading-stats.service';
import { SeriesService } from '@domain/series/services/series.service';
import { StorageBreakdownSummary } from '../models/data-portability.model';
import {
  captureBackupPreferences,
  PreferenceStoreRefs,
  readCoverTintsBytes,
} from './data-portability-reset.utils';
import {
  computeStorageBreakdownSummary,
  queryStoragePersistenceStatus,
} from './storage-breakdown.utils';

export async function computeLibraryStorageBreakdown(
  doc: Document,
  prefRefs: PreferenceStoreRefs,
  deps: {
    ensureStoresReady: () => Promise<void>;
    ebookStorage: EbookStorageService;
    audiobookStorage?: AudiobookStorageService;
    storageAdapter: StorageAdapterService;
    coverBlobService: CoverBlobService;
    booksService: BooksService;
    readingLogService: ReadingLogService;
    readingAnnotationsService: ReadingAnnotationsService;
    seriesService: SeriesService;
    readingStatsService: ReadingStatsService;
  }
): Promise<StorageBreakdownSummary> {
  await Promise.all([
    deps.ensureStoresReady(),
    deps.ebookStorage.ensureInitialized(),
    deps.audiobookStorage?.ensureInitialized() ?? Promise.resolve(),
  ]);
  const [usingIndexedDb, quotaEstimate, persistenceStatus, coverStats] = await Promise.all([
    deps.storageAdapter.isUsingIndexedDb(),
    deps.storageAdapter.estimateBrowserQuota(),
    queryStoragePersistenceStatus(),
    deps.coverBlobService.getCoverStorageStats(),
  ]);
  return computeStorageBreakdownSummary({
    books: deps.booksService.books(),
    readingLogs: deps.readingLogService.readingLogs(),
    annotations: deps.readingAnnotationsService.annotations(),
    seriesMetadata: deps.seriesService.metadata(),
    readingGoals: deps.readingStatsService.goals(),
    preferences: captureBackupPreferences(prefRefs),
    coverTintsBytes: readCoverTintsBytes(doc),
    storedCoverBlobsBytes: coverStats.totalBytes,
    storedCoverBlobsCount: coverStats.count,
    ebookFilesBytes: deps.ebookStorage.totalBytes(),
    ebookFilesCount: deps.ebookStorage.fileCount(),
    audiobookFilesBytes: deps.audiobookStorage?.totalBytes() ?? 0,
    audiobookFilesCount: deps.audiobookStorage?.fileCount() ?? 0,
    usingIndexedDb,
    quotaEstimate,
    persistenceStatus,
    indexedDbInfo: deps.storageAdapter.getDatabaseDiagnostics(),
  });
}
