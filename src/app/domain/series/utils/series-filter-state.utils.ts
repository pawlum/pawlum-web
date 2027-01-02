import { parseStoredSeriesMetadata } from '@domain/series/schemas/series.schema';
import { WritableSignal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { TabSyncService } from '@core/services/tab-sync.service';
import { UndoHistoryService } from '@core/services/undo-history.service';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import {
  SagaAggregation,
  SagaStatusCounts,
  SeriesMetadata,
  SeriesPublicationStatus,
  SeriesUserStatus,
} from '@domain/series/models/series.model';
import { buildUpsertedSeriesMetadata } from '@domain/series/utils/series-aggregation.utils';
import { normalizeSeriesKey } from '@domain/series/utils/series-key.utils';

export interface UpsertSeriesMetadataPayload {
  normalizedKey?: string;
  id?: string;
  name: string;
  expectedVolumes?: number | null;
  publicationStatus?: SeriesPublicationStatus | null;
  userStatus?: SeriesUserStatus | null;
  description?: string | null;
  notes?: string | null;
}

export async function upsertSeriesMetadata(
  payload: UpsertSeriesMetadataPayload,
  deps: {
    metadata: WritableSignal<SeriesMetadata[]>;
    booksService: BooksService;
    storage: StorageAdapterService;
    storeName: string;
    undoHistory: UndoHistoryService;
    i18n: I18nService;
    tabSync: TabSyncService;
  }
): Promise<SeriesMetadata> {
  const trimmedName = payload.name.trim();
  if (!trimmedName) {
    throw new Error('Series name cannot be empty.');
  }

  const targetNormalizedKey = normalizeSeriesKey(trimmedName);
  const lookupKeys = new Set<string>(
    [payload.normalizedKey, targetNormalizedKey].filter((k): k is string => Boolean(k))
  );

  const existing = deps
    .metadata()
    .find((item) => (payload.id && item.id === payload.id) || lookupKeys.has(item.normalizedKey));

  const matchingBooks = deps.booksService.books().filter((book) => {
    const bookKey = normalizeSeriesKey(book.series?.name);
    return (
      (payload.id && book.series?.id === payload.id) ||
      (existing && book.series?.id === existing.id) ||
      (bookKey && lookupKeys.has(bookKey))
    );
  });

  const canonicalId =
    existing?.id ??
    payload.id ??
    matchingBooks.find((b) => b.series?.id)?.series?.id ??
    crypto.randomUUID();

  const now = new Date().toISOString();
  const nextMetadata = buildUpsertedSeriesMetadata(
    payload,
    existing,
    canonicalId,
    targetNormalizedKey,
    trimmedName,
    now
  );

  await deps.storage.set(deps.storeName, nextMetadata);

  deps.metadata.update((current) => {
    const filtered = current.filter(
      (item) =>
        item.id !== nextMetadata.id &&
        item.normalizedKey !== targetNormalizedKey &&
        (!payload.normalizedKey || item.normalizedKey !== payload.normalizedKey)
    );
    return [...filtered, nextMetadata];
  });

  const modifiedBooksBefore: Book[] = [];
  const modifiedBooks: Book[] = [];
  for (const book of matchingBooks) {
    if (book.series?.name !== trimmedName || book.series?.id !== canonicalId) {
      modifiedBooksBefore.push(book);
      modifiedBooks.push({
        ...book,
        series: {
          ...book.series,
          id: canonicalId,
          name: trimmedName,
        },
        updatedAt: now,
      });
    }
  }

  if (modifiedBooks.length > 0) {
    await deps.booksService.updateMany(modifiedBooks);
  }

  deps.undoHistory.record({
    label: deps.i18n.t().undo.seriesUpdated.replace('{name}', trimmedName),
    undo: async () => {
      if (existing) {
        await deps.storage.set(deps.storeName, existing);
        deps.metadata.update((current) => [
          ...current.filter((item) => item.id !== nextMetadata.id && item.id !== existing.id),
          existing,
        ]);
      } else {
        await deps.storage.remove(deps.storeName, nextMetadata.id);
        deps.metadata.update((current) => current.filter((item) => item.id !== nextMetadata.id));
      }
      if (modifiedBooksBefore.length > 0) {
        await deps.booksService.updateMany(modifiedBooksBefore);
      }
      deps.tabSync.notify('seriesMetadata');
    },
    redo: async () => {
      await deps.storage.set(deps.storeName, nextMetadata);
      deps.metadata.update((current) => [
        ...current.filter((item) => item.id !== nextMetadata.id),
        nextMetadata,
      ]);
      if (modifiedBooks.length > 0) {
        await deps.booksService.updateMany(modifiedBooks);
      }
      deps.tabSync.notify('seriesMetadata');
    },
  });

  deps.tabSync.notify('seriesMetadata');
  return nextMetadata;
}

export function collectSagaMinutes(
  books: readonly Book[],
  logs: readonly ReadingLog[]
): ReadonlyMap<string, number> {
  const ids = new Set(books.filter((book) => book.series?.name?.trim()).map((book) => book.id));
  const result = new Map<string, number>();
  for (const log of logs) {
    if (log.timeSpentMinutes && log.timeSpentMinutes > 0 && ids.has(log.bookId)) {
      result.set(log.bookId, (result.get(log.bookId) ?? 0) + log.timeSpentMinutes);
    }
  }
  return result;
}

export function countSagaStatuses(sagas: readonly SagaAggregation[]): SagaStatusCounts {
  const counts: SagaStatusCounts = {
    all: 0,
    reading: 0,
    completed: 0,
    pending: 0,
    hasGaps: 0,
    dropped: 0,
  };
  for (const saga of sagas) {
    counts.all++;
    counts[saga.statusCategory]++;
    if (!saga.isDropped && saga.missingVolumes.length > 0) counts.hasGaps++;
  }
  return counts;
}

export function initializeSeriesMetadata(
  storage: StorageAdapterService,
  storeName: string,
  metadata: WritableSignal<SeriesMetadata[]>
): Promise<void> {
  return storage
    .getAll<unknown>(storeName)
    .then((stored) => {
      metadata.set(parseStoredSeriesMetadata(stored));
    })
    .catch((error: unknown) => {
      console.error('[SeriesService] Failed to initialize series metadata:', error);
      metadata.set([]);
    });
}

export async function rehydrateSeriesMetadata(
  storage: StorageAdapterService,
  storeName: string,
  metadata: WritableSignal<SeriesMetadata[]>
): Promise<void> {
  try {
    const stored = await storage.getAll<unknown>(storeName);
    metadata.set(parseStoredSeriesMetadata(stored));
  } catch (error: unknown) {
    console.error('[SeriesService] Failed to rehydrate series metadata from storage:', error);
  }
}
