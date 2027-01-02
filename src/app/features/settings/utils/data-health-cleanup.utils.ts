import { I18nService } from '@core/i18n/i18n.service';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
import { TabSyncService } from '@core/services/tab-sync.service';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { publishRepairBatch } from './data-health-autofix.utils';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { DataHealthIssue } from '../models/data-health.model';
import {
  extractBookIdFromTintCacheKey,
  interpolateHealthTemplate,
} from './data-health-analyzers.utils';
import { WritableSignal } from '@angular/core';
import { CoverBlobService } from '@core/services/cover-blob.service';
import { CoverColorService } from '@core/services/cover-color.service';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { OrphanAssetsSnapshot } from './data-health-analyzers.utils';

export interface HealthCleanupRefs {
  booksService: BooksService;
  readingAnnotationsService: ReadingAnnotationsService;
  storageAdapter: StorageAdapterService;
  ebookStorage: EbookStorageService;
  audiobookStorage: AudiobookStorageService | null;
  coverBlobService: CoverBlobService;
  coverColorService: CoverColorService;
  orphanAssetsSnapshot: () => OrphanAssetsSnapshot;
  lastReclaimedBytes: WritableSignal<number>;
  refreshOrphanAssets: () => Promise<void>;
  readingLogService: ReadingLogService;
  tabSync: TabSyncService;
}

export async function cleanupOrphans(
  refs: HealthCleanupRefs,
  options: {
    assets: boolean;
    annotations: boolean;
    reclaimedBytes: number;
    books?: Book[];
    logs?: ReadingLog[];
  }
): Promise<boolean> {
  await Promise.all([
    refs.ebookStorage.ensureInitialized(),
    refs.audiobookStorage?.ensureInitialized(),
    refs.readingAnnotationsService.ensureInitialized(),
  ]);
  const validBookIds = new Set(refs.booksService.books().map((book) => book.id));
  const snapshot = refs.orphanAssetsSnapshot();
  const ids = (entries: readonly { bookId: string }[]) =>
    entries.filter((entry) => !validBookIds.has(entry.bookId)).map((entry) => entry.bookId);
  const ebookIds = options.assets
    ? [
        ...new Set([
          ...ids(snapshot.ebookFiles),
          ...ids(snapshot.ebookMetadata),
          ...ids([...refs.ebookStorage.ebookIndex().values()]),
        ]),
      ]
    : [];
  const audiobookIds = options.assets
    ? [
        ...new Set([
          ...ids(snapshot.audiobookFiles ?? []),
          ...ids(snapshot.audiobookMetadata ?? []),
          ...ids([...(refs.audiobookStorage?.audiobookIndex().values() ?? [])]),
        ]),
      ]
    : [];
  const coverIds = options.assets ? [...new Set(ids(snapshot.bookCovers))] : [];
  const annotations = options.annotations
    ? refs.readingAnnotationsService
        .annotations()
        .filter((item) => !validBookIds.has(item.bookId))
        .map(({ id, bookId }) => ({ id, bookId }))
    : [];
  const tintOwnerIds = options.assets
    ? [
        ...new Set(
          snapshot.tintCacheKeys
            .map(extractBookIdFromTintCacheKey)
            .filter((id) => !validBookIds.has(id))
        ),
      ]
    : [];
  const books = options.books ?? [];
  const logs = options.logs ?? [];
  const result = await refs.storageAdapter.commitOrphanCleanup({
    ebookIds,
    audiobookIds,
    coverIds,
    tintOwnerIds,
    annotations,
    books,
    logs,
  });
  if (!result) return false;

  const removeFromIndex = <T>(current: Map<string, T>, removed: string[]): Map<string, T> => {
    if (!removed.length) return current;
    const next = new Map(current);
    for (const id of removed) next.delete(id);
    return next;
  };
  refs.ebookStorage.ebookIndex.update((current) => removeFromIndex(current, result.ebookIds));
  refs.audiobookStorage?.audiobookIndex.update((current) =>
    removeFromIndex(current, result.audiobookIds)
  );
  for (const id of result.coverIds) refs.coverBlobService.revokeCoverUrl(id);
  if (result.annotationIds.length) {
    const removed = new Set(result.annotationIds);
    await refs.readingAnnotationsService.replaceAll(
      refs.readingAnnotationsService.annotations().filter((item) => !removed.has(item.id)),
      { skipStorageWrite: true }
    );
    refs.tabSync.notify('annotations');
  }
  if (result.audiobookIds.length) refs.tabSync.notify('audiobooks');
  if (books.length || logs.length)
    await publishRepairBatch(books, logs, refs.booksService, refs.readingLogService, refs.tabSync);
  if (options.assets)
    refs.coverColorService.pruneOrphanKeys(
      new Set([...refs.booksService.books().map((book) => book.id), ...result.protectedBookIds])
    );
  const allRemoved =
    result.protectedBookIds.length === 0 &&
    result.ebookIds.length === ebookIds.length &&
    result.audiobookIds.length === audiobookIds.length &&
    result.coverIds.length === coverIds.length &&
    result.annotationIds.length === annotations.length;
  refs.lastReclaimedBytes.set(allRemoved ? options.reclaimedBytes : 0);
  await refs.refreshOrphanAssets();
  return true;
}

export interface DuplicateFixRefs {
  booksService: BooksService;
  readingLogService: ReadingLogService;
  confirmDialogService: ConfirmDialogService;
  i18n: I18nService;
}

export async function confirmAndFixDuplicateIssue(
  refs: DuplicateFixRefs,
  issue: DataHealthIssue
): Promise<boolean> {
  if (issue.affectedBookIds.length < 2) {
    return false;
  }

  const keeperId = issue.affectedBookIds[0];
  const duplicateIds = issue.affectedBookIds.slice(1);
  const keeper = refs.booksService.books().find((b) => b.id === keeperId);
  if (!keeper) {
    return false;
  }

  const t = refs.i18n.t().settings.dataHealth;
  const confirmed = await refs.confirmDialogService.confirm({
    title: t.confirmDuplicateTitle,
    message: interpolateHealthTemplate(t.confirmDuplicateMessage, {
      keeper: keeper.title,
      count: duplicateIds.length,
    }),
    confirmLabel: t.confirmDuplicateAction,
    cancelLabel: t.cancelAction,
    severity: 'warning',
  });

  if (!confirmed) {
    return false;
  }

  const duplicateSet = new Set(duplicateIds);
  const migratedLogs = refs.readingLogService
    .readingLogs()
    .filter((log) => duplicateSet.has(log.bookId))
    .map((log) => ({ ...log, bookId: keeperId }));

  if (migratedLogs.length > 0) {
    const migrated = await refs.readingLogService.updateMany(migratedLogs);
    if (!migrated) {
      return false;
    }
  }

  await refs.booksService.removeMany(duplicateIds);

  return true;
}
