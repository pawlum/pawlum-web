import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { SeriesService } from '@domain/series/services/series.service';
import { CoverBlobService } from '@core/services/cover-blob.service';
import { CoverColorService } from '@core/services/cover-color.service';
import { TabSyncService } from '@core/services/tab-sync.service';
import { Book } from '@domain/books/models/book.model';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { ReadingStatsService } from '@domain/books/services/reading-stats.service';
import {
  BackupPreferences,
  ImportConflictMode,
  ImportExecutionResult,
  ImportPreviewSummary,
} from '../models/data-portability.model';
import { prepareCoverRecordsForOverwrite } from './data-portability-covers.utils';
import {
  buildImportExecutionResult,
  resolveImportedCollections,
} from './data-portability-import.utils';
import {
  applyBackupPreferences,
  captureBackupPreferences,
  notifyLibraryTabSync,
  PreferenceStoreRefs,
} from './data-portability-reset.utils';
import {
  DataSnapshot,
  LibraryStoreAdapters,
  replaceLibraryCollections,
} from './data-portability-stores.utils';
import { restoreStagedZipAudiobooks, restoreStagedZipEbooks } from './zip-backup.utils';

export function buildLibraryStoreAdapters(refs: {
  storageAdapter: StorageAdapterService;
  booksService: BooksService;
  readingLogService: ReadingLogService;
  readingAnnotationsService: ReadingAnnotationsService;
  seriesService: SeriesService;
}): LibraryStoreAdapters {
  return {
    replaceLibraryStores:
      typeof refs.storageAdapter.replaceLibraryStores === 'function'
        ? (payload) => refs.storageAdapter.replaceLibraryStores(payload)
        : undefined,
    replaceBooks: (items, opts) => refs.booksService.replaceAll(items, opts),
    replaceLogs: (items, opts) => refs.readingLogService.replaceAll(items, opts),
    replaceAnnotations: (items, opts) => refs.readingAnnotationsService.replaceAll(items, opts),
    replaceSeriesMetadata: (items, opts) => refs.seriesService.replaceAllMetadata(items, opts),
  };
}

export async function captureLibrarySnapshot(
  includeCoverBlobs: boolean,
  deps: {
    ensureStoresReady: () => Promise<void>;
    coverBlobService: CoverBlobService;
    booksService: BooksService;
    readingLogService: ReadingLogService;
    readingAnnotationsService: ReadingAnnotationsService;
    seriesService: SeriesService;
    readingStatsService: ReadingStatsService;
    prefRefs: PreferenceStoreRefs;
  }
): Promise<DataSnapshot> {
  await deps.ensureStoresReady();
  const coverBlobs = includeCoverBlobs
    ? await deps.coverBlobService.getAllCoverRecords()
    : undefined;
  return {
    books: [...deps.booksService.books()],
    readingLogs: [...deps.readingLogService.readingLogs()],
    annotations: [...deps.readingAnnotationsService.annotations()],
    seriesMetadata: [...deps.seriesService.metadata()],
    readingGoals: { ...deps.readingStatsService.goals() },
    preferences: captureBackupPreferences(deps.prefRefs),
    ...(coverBlobs ? { coverBlobs } : {}),
  };
}

export interface ImportExecutionDeps {
  coverBlobService: CoverBlobService;
  coverColorService: CoverColorService;
  ebookStorage: EbookStorageService;
  audiobookStorage?: AudiobookStorageService | null;
  readingStatsService: ReadingStatsService;
  tabSync: TabSyncService;
  prefRefs: PreferenceStoreRefs;
  storeAdapters: LibraryStoreAdapters;
  getCurrentBooks: () => readonly Book[];
  captureSnapshot: (includeCoverBlobs: boolean) => Promise<DataSnapshot>;
}

export async function restoreLibrarySnapshot(
  snapshot: DataSnapshot,
  deps: Pick<
    ImportExecutionDeps,
    'coverBlobService' | 'storeAdapters' | 'readingStatsService' | 'prefRefs'
  >
): Promise<void> {
  try {
    if (snapshot.coverBlobs) await deps.coverBlobService.replaceAll(snapshot.coverBlobs);
    await replaceLibraryCollections(deps.storeAdapters, snapshot, false);
    deps.readingStatsService.saveGoals(snapshot.readingGoals);
    applyBackupPreferences(deps.prefRefs, snapshot.preferences);
  } catch (rollbackError) {
    console.error('[DataPortabilityService] Snapshot rollback failed:', rollbackError);
  }
}

export async function runLibraryImport(
  preview: ImportPreviewSummary,
  mode: ImportConflictMode,
  applyPreferences: boolean,
  deps: ImportExecutionDeps
): Promise<ImportExecutionResult> {
  const canStoreCoverBlobs = await deps.coverBlobService.canStoreBlobs();
  const snapshot = await deps.captureSnapshot(mode === 'overwrite' && canStoreCoverBlobs);
  const stagedEbooks = preview.stagedEbooks ?? [];

  try {
    const resolved = resolveImportedCollections(preview, snapshot, mode);
    let nextBooks = resolved.nextBooks;
    const ebooksImported =
      stagedEbooks.length > 0
        ? await restoreStagedZipEbooks(stagedEbooks, mode, resolved.idRemap, deps.ebookStorage)
        : 0;

    if (canStoreCoverBlobs) {
      if (resolved.effectiveMode === 'overwrite') {
        const offloaded = prepareCoverRecordsForOverwrite(nextBooks);
        nextBooks = offloaded.books;
        if (!(await deps.coverBlobService.replaceAll(offloaded.records))) {
          throw new Error('Failed to persist imported cover blobs.');
        }
      } else {
        nextBooks = (await deps.coverBlobService.offloadBooksInlineCovers(nextBooks)).books;
      }
    }

    await replaceLibraryCollections(
      deps.storeAdapters,
      {
        books: nextBooks,
        readingLogs: resolved.nextLogs,
        seriesMetadata: resolved.nextSeriesMetadata,
        annotations: resolved.nextAnnotations,
      },
      true
    );

    if (resolved.effectiveMode === 'overwrite') {
      if (stagedEbooks.length === 0) await deps.ebookStorage.clearAll();
      deps.coverColorService.clearCache();
    }

    const validAudiobookMetadata = preview.validAudiobookMetadata ?? [];
    const stagedAudiobooks = preview.stagedAudiobooks ?? [];
    let audiobookMetadataImported = 0;
    let audiobooksImported = 0;
    if (
      deps.audiobookStorage &&
      (validAudiobookMetadata.length > 0 ||
        stagedAudiobooks.length > 0 ||
        resolved.effectiveMode === 'overwrite')
    ) {
      const validBookIds = new Set(nextBooks.map((book) => book.id));
      const audioResult = await restoreStagedZipAudiobooks(
        stagedAudiobooks,
        validAudiobookMetadata,
        validBookIds,
        resolved.effectiveMode,
        resolved.idRemap,
        deps.audiobookStorage
      );
      audiobookMetadataImported = audioResult.metadataImported;
      audiobooksImported = audioResult.tracksImported;
    }

    const goalsRestored = preview.readingGoals
      ? deps.readingStatsService.saveGoals(preview.readingGoals)
      : false;
    const preferencesRestored =
      Boolean(preview.preferences) && applyPreferences
        ? (applyBackupPreferences(deps.prefRefs, preview.preferences as BackupPreferences), true)
        : false;
    notifyLibraryTabSync(deps.tabSync, preferencesRestored);
    return buildImportExecutionResult(preview, resolved.effectiveMode, deps.getCurrentBooks(), {
      goalsRestored,
      preferencesRestored,
      ebooksImported,
      audiobookMetadataImported,
      audiobooksImported,
    });
  } catch (error) {
    await restoreLibrarySnapshot(snapshot, deps);
    throw error;
  }
}
