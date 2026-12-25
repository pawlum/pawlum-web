import { Injectable, OnDestroy } from '@angular/core';
import { AppPreferences } from '../models/app-preferences.model';
import { AudiobookMetadataRecord, AudiobookTrackRecord } from '../models/audiobook-storage.model';
import { CatalogSortOption, CatalogViewMode } from '../models/catalog-preferences.model';
import { ConfirmSuppressionKey } from '../models/confirm-dialog.model';
import { BookCoverRecord, BookCoverStorageStats } from '../models/cover-blob.model';
import { EbookFileInfo, EbookFileRecord } from '../models/ebook-storage.model';
import { SagaSortOption, SagaViewMode } from '../models/series-preferences.model';
import { parseAppPreferences } from '../schemas/app-preferences.schema';
import {
  estimateBrowserStorageQuota,
  idbClear,
  idbDelete,
  idbGet,
  idbGetAll,
  idbGetAllByIndex,
  idbPutMany,
  isIndexedDbAvailable,
  openBookstackDatabase,
} from '../utils/indexeddb-client.utils';
import {
  getAllFromLocalStorageStore,
  getFromLocalStorageStore,
  getJsonItem,
  hasLocalStorageStoreKeys,
  removeStorageKey,
  setJsonItem,
} from '../utils/local-storage-prefs.utils';
import {
  clearBookCoversFromIdb,
  clearEbookFilesFromIdb,
  deleteManyBookCoversFromIdb,
  deleteManyEbookFilesFromIdb,
  getAllBookCoversFromIdb,
  getBookCoverFromIdb,
  getBookCoversStatsFromIdb,
  getEbookFileFromIdb,
  listBinaryAssetSizesFromIdb,
  listEbookFileInfosFromIdb,
  putManyBookCoversToIdb,
  putManyEbookFilesToIdb,
  replaceBookCoversInIdb,
} from '../utils/storage-adapter-binary.utils';
import {
  LegacyStoreCache,
  clearStoreWithFallback,
  filterLocalStorageByIndex,
  putManyWithFallback,
  removeManyWithFallback,
  removeWithFallback,
  replaceLibraryStoresWithFallback,
  replaceStoreWithFallback,
  setWithFallback,
} from '../utils/storage-adapter-idb.utils';
import {
  normalizeSuppressedConfirmKeys,
  resolveCatalogSort,
  resolveCatalogViewMode,
  resolveSagaSort,
  resolveSagaViewMode,
  toggleSuppressedConfirmKey,
} from '../utils/storage-adapter-prefs.utils';

@Injectable({ providedIn: 'root' })
export class StorageAdapterService implements OnDestroy {
  private readonly dbName = 'bookstackDB';
  private readonly dbVersion = 10;
  private dbPromise: Promise<IDBDatabase> | null = null;
  private readonly legacyLocalStorageStores = new Map<string, boolean>();
  readonly ebookFilesStoreName = 'ebookFiles';
  readonly ebookMetadataStoreName = 'ebookMetadata';
  readonly bookCoversStoreName = 'bookCovers';
  readonly readingAnnotationsStoreName = 'readingAnnotations';
  readonly metadataCacheStoreName = 'metadataCache';
  readonly settingsHandlesStoreName = 'settingsHandles';
  readonly audiobookFilesStoreName = 'audiobookFiles';
  readonly audiobookMetadataStoreName = 'audiobookMetadata';
  readonly goalsStorageKey = 'bookstack_reading_goals';
  readonly catalogViewModeKey = 'bookstack_catalog_view_mode';
  readonly catalogSortKey = 'bookstack_catalog_sort';
  readonly sagaSortKey = 'bookstack_saga_sort';
  readonly sagaViewModeKey = 'bookstack_saga_view_mode';
  readonly suppressedConfirmsKey = 'bookstack_suppressed_confirms_v1';
  readonly appPreferencesKey = 'bookstack_app_preferences_v1';

  private readonly getDbBound = (): Promise<IDBDatabase> => this.getDB();
  private readonly legacyCache: LegacyStoreCache = {
    hasKeys: (storeName) => this.hasLegacyLocalStorageKeys(storeName),
    set: (storeName, hasKeys) => this.legacyLocalStorageStores.set(storeName, hasKeys),
  };

  getDatabaseDiagnostics(): { dbName: string; version: number; objectStoresCount: number } {
    return { dbName: this.dbName, version: this.dbVersion, objectStoresCount: 11 };
  }

  ngOnDestroy(): void {
    const pendingDb = this.dbPromise;
    this.dbPromise = null;
    if (pendingDb) void pendingDb.then((db) => db.close()).catch(() => undefined);
  }

  private getDB(): Promise<IDBDatabase> {
    if (!isIndexedDbAvailable()) {
      return Promise.reject(new Error('IndexedDB is not available in this environment.'));
    }
    this.dbPromise ??= openBookstackDatabase(
      this.dbName,
      this.dbVersion,
      this.ebookFilesStoreName,
      this.ebookMetadataStoreName,
      () => {
        this.dbPromise = null;
      },
      this.bookCoversStoreName,
      this.readingAnnotationsStoreName,
      this.metadataCacheStoreName,
      this.settingsHandlesStoreName,
      this.audiobookFilesStoreName,
      this.audiobookMetadataStoreName
    ).catch((error: unknown) => {
      this.dbPromise = null;
      throw error;
    });
    return this.dbPromise;
  }

  private hasLegacyLocalStorageKeys(storeName: string): boolean {
    const cached = this.legacyLocalStorageStores.get(storeName);
    if (cached !== undefined) return cached;
    const hasKeys = hasLocalStorageStoreKeys(storeName);
    this.legacyLocalStorageStores.set(storeName, hasKeys);
    return hasKeys;
  }

  async get<T>(storeName: string, key: string): Promise<T | null> {
    try {
      return await idbGet<T>(await this.getDB(), storeName, key);
    } catch {
      return getFromLocalStorageStore<T>(storeName, key);
    }
  }

  async getAll<T>(storeName: string): Promise<T[]> {
    try {
      return await idbGetAll<T>(await this.getDB(), storeName);
    } catch {
      return getAllFromLocalStorageStore<T>(storeName);
    }
  }

  async getAllByIndex<T>(
    storeName: string,
    indexName: string,
    value: IDBValidKey | IDBKeyRange
  ): Promise<T[]> {
    try {
      return await idbGetAllByIndex<T>(await this.getDB(), storeName, indexName, value);
    } catch {
      return filterLocalStorageByIndex<T>(storeName, indexName, value);
    }
  }

  set<T extends { id: string }>(storeName: string, value: T): Promise<boolean> {
    return setWithFallback(this.getDbBound, this.legacyCache, storeName, value);
  }

  putMany<T extends { id: string }>(storeName: string, items: T[]): Promise<boolean> {
    return putManyWithFallback(this.getDbBound, this.legacyCache, storeName, items);
  }

  remove(storeName: string, key: string): Promise<void> {
    return removeWithFallback(this.getDbBound, this.legacyCache, storeName, key);
  }

  removeMany(storeName: string, keys: string[]): Promise<void> {
    return removeManyWithFallback(this.getDbBound, this.legacyCache, storeName, keys);
  }

  clearStore(storeName: string): Promise<void> {
    return clearStoreWithFallback(this.getDbBound, this.legacyCache, storeName);
  }

  getEbookFile(bookId: string): Promise<EbookFileRecord | null> {
    return getEbookFileFromIdb(this.getDbBound, this.ebookFilesStoreName, bookId);
  }

  putEbookFile(record: EbookFileRecord): Promise<void> {
    return this.putManyEbookFiles([record]);
  }

  putManyEbookFiles(records: EbookFileRecord[]): Promise<void> {
    return putManyEbookFilesToIdb(
      this.getDbBound,
      this.ebookFilesStoreName,
      this.ebookMetadataStoreName,
      records
    );
  }

  deleteEbookFile(bookId: string): Promise<void> {
    return this.deleteManyEbookFiles([bookId]);
  }

  deleteManyEbookFiles(bookIds: string[]): Promise<void> {
    return deleteManyEbookFilesFromIdb(
      this.getDbBound,
      this.ebookFilesStoreName,
      this.ebookMetadataStoreName,
      bookIds
    );
  }

  listEbookFileInfos(): Promise<EbookFileInfo[]> {
    return listEbookFileInfosFromIdb(this.getDbBound, this.ebookMetadataStoreName);
  }

  clearEbookFiles(): Promise<void> {
    return clearEbookFilesFromIdb(
      this.getDbBound,
      this.ebookFilesStoreName,
      this.ebookMetadataStoreName
    );
  }

  private audiobookUtilsPromise: Promise<
    typeof import('../utils/storage-adapter-audiobook.utils')
  > | null = null;

  private loadAudiobookUtils() {
    this.audiobookUtilsPromise ??= import('../utils/storage-adapter-audiobook.utils');
    return this.audiobookUtilsPromise;
  }

  getAudiobookTracksByBookId(bookId: string): Promise<AudiobookTrackRecord[]> {
    return this.loadAudiobookUtils().then((u) =>
      u.getAudiobookTracksByBookIdFromIdb(this.getDbBound, this.audiobookFilesStoreName, bookId)
    );
  }
  getAudiobookTrackBlob(trackId: string): Promise<AudiobookTrackRecord | null> {
    return this.loadAudiobookUtils().then((u) =>
      u.getAudiobookTrackBlobFromIdb(this.getDbBound, this.audiobookFilesStoreName, trackId)
    );
  }
  putAudiobookBundle(
    tracks: AudiobookTrackRecord[],
    metadata: AudiobookMetadataRecord
  ): Promise<void> {
    return this.loadAudiobookUtils().then((u) =>
      u.putAudiobookBundleToIdb(
        this.getDbBound,
        this.audiobookFilesStoreName,
        this.audiobookMetadataStoreName,
        tracks,
        metadata
      )
    );
  }
  putAudiobookMetadata(metadata: AudiobookMetadataRecord): Promise<void> {
    return this.loadAudiobookUtils().then((u) =>
      u.putAudiobookMetadataToIdb(this.getDbBound, this.audiobookMetadataStoreName, metadata)
    );
  }
  deleteAudiobook(bookId: string): Promise<void> {
    return this.deleteManyAudiobooks([bookId]);
  }
  deleteManyAudiobooks(bookIds: string[]): Promise<void> {
    return this.loadAudiobookUtils().then((u) =>
      u.deleteManyAudiobooksFromIdb(
        this.getDbBound,
        this.audiobookFilesStoreName,
        this.audiobookMetadataStoreName,
        bookIds
      )
    );
  }
  listAudiobookMetadata(): Promise<AudiobookMetadataRecord[]> {
    return this.loadAudiobookUtils().then((u) =>
      u.listAudiobookMetadataFromIdb(this.getDbBound, this.audiobookMetadataStoreName)
    );
  }
  listAudiobookFileSizes(): Promise<Array<{ bookId: string; sizeBytes: number }>> {
    return listBinaryAssetSizesFromIdb(this.getDbBound, this.audiobookFilesStoreName);
  }
  clearAudiobooks(): Promise<void> {
    return this.loadAudiobookUtils().then((u) =>
      u.clearAudiobooksFromIdb(
        this.getDbBound,
        this.audiobookFilesStoreName,
        this.audiobookMetadataStoreName
      )
    );
  }

  getBookCover(bookId: string): Promise<BookCoverRecord | null> {
    return getBookCoverFromIdb(this.getDbBound, this.bookCoversStoreName, bookId);
  }

  getAllBookCovers(): Promise<BookCoverRecord[]> {
    return getAllBookCoversFromIdb(this.getDbBound, this.bookCoversStoreName);
  }

  listEbookFileSizes(): Promise<Array<{ bookId: string; sizeBytes: number }>> {
    return listBinaryAssetSizesFromIdb(this.getDbBound, this.ebookFilesStoreName);
  }

  listBookCoverSizes(): Promise<Array<{ bookId: string; sizeBytes: number }>> {
    return listBinaryAssetSizesFromIdb(this.getDbBound, this.bookCoversStoreName);
  }

  getBookCoversStats(): Promise<BookCoverStorageStats> {
    return getBookCoversStatsFromIdb(this.getDbBound, this.bookCoversStoreName);
  }

  putBookCover(record: BookCoverRecord): Promise<boolean> {
    return this.putManyBookCovers([record]);
  }

  putManyBookCovers(records: BookCoverRecord[]): Promise<boolean> {
    return putManyBookCoversToIdb(this.getDbBound, this.bookCoversStoreName, records);
  }

  deleteBookCover(bookId: string): Promise<void> {
    return this.deleteManyBookCovers([bookId]);
  }

  async getDatabase(): Promise<IDBDatabase | null> {
    if (!isIndexedDbAvailable()) return null;
    try {
      return await this.getDB();
    } catch {
      return null;
    }
  }

  deleteManyBookCovers(bookIds: string[]): Promise<void> {
    return deleteManyBookCoversFromIdb(this.getDbBound, this.bookCoversStoreName, bookIds);
  }

  clearBookCovers(): Promise<void> {
    return clearBookCoversFromIdb(this.getDbBound, this.bookCoversStoreName);
  }

  replaceBookCovers(records: BookCoverRecord[]): Promise<boolean> {
    return replaceBookCoversInIdb(this.getDbBound, this.bookCoversStoreName, records);
  }

  replaceStore<T extends { id: string }>(storeName: string, items: T[]): Promise<boolean> {
    return replaceStoreWithFallback(this.getDbBound, this.legacyCache, storeName, items);
  }

  replaceLibraryStores(collections: {
    books: ReadonlyArray<{ id: string }>;
    readingLogs: ReadonlyArray<{ id: string }>;
    seriesMetadata: ReadonlyArray<{ id: string }>;
    annotations?: ReadonlyArray<{ id: string }>;
  }): Promise<boolean> {
    const entries: Array<{ storeName: string; items: ReadonlyArray<{ id: string }> }> = [
      { storeName: 'books', items: collections.books },
      { storeName: 'readingLogs', items: collections.readingLogs },
      { storeName: 'seriesMetadata', items: collections.seriesMetadata },
      ...(collections.annotations !== undefined
        ? [{ storeName: this.readingAnnotationsStoreName, items: collections.annotations }]
        : []),
    ];
    return replaceLibraryStoresWithFallback(this.getDbBound, this.legacyCache, entries);
  }

  async isUsingIndexedDb(): Promise<boolean> {
    try {
      await this.getDB();
      return true;
    } catch {
      return false;
    }
  }

  estimateBrowserQuota(): Promise<{ usageBytes: number | null; quotaBytes: number | null }> {
    return estimateBrowserStorageQuota();
  }

  getItem<T>(key: string): T | null {
    return getJsonItem<T>(key);
  }

  setItem<T>(key: string, value: T): boolean {
    return setJsonItem(key, value);
  }

  getReadingGoals(): unknown | null {
    return this.getItem<unknown>(this.goalsStorageKey);
  }

  saveReadingGoals(goals: unknown): boolean {
    return this.setItem(this.goalsStorageKey, goals);
  }

  getCatalogViewMode(): CatalogViewMode {
    return resolveCatalogViewMode(this.getItem<unknown>(this.catalogViewModeKey));
  }

  setCatalogViewMode(viewMode: CatalogViewMode): boolean {
    return this.setItem(this.catalogViewModeKey, viewMode);
  }

  getCatalogSort(): CatalogSortOption {
    return resolveCatalogSort(this.getItem<unknown>(this.catalogSortKey));
  }

  setCatalogSort(sort: CatalogSortOption): boolean {
    return this.setItem(this.catalogSortKey, sort);
  }

  getSagaSort(): SagaSortOption {
    return resolveSagaSort(this.getItem<unknown>(this.sagaSortKey));
  }

  setSagaSort(sort: SagaSortOption): boolean {
    return this.setItem(this.sagaSortKey, sort);
  }

  clearSagaSort(): void {
    removeStorageKey(this.sagaSortKey, 'clear saga sort');
  }

  getSagaViewMode(): SagaViewMode {
    return resolveSagaViewMode(this.getItem<unknown>(this.sagaViewModeKey));
  }

  setSagaViewMode(viewMode: SagaViewMode): boolean {
    return this.setItem(this.sagaViewModeKey, viewMode);
  }

  clearSagaViewMode(): void {
    removeStorageKey(this.sagaViewModeKey, 'clear saga view mode');
  }

  getSuppressedConfirms(): ConfirmSuppressionKey[] {
    return normalizeSuppressedConfirmKeys(this.getItem<unknown>(this.suppressedConfirmsKey));
  }

  isConfirmSuppressed(key: ConfirmSuppressionKey): boolean {
    return this.getSuppressedConfirms().includes(key);
  }

  setConfirmSuppressed(key: ConfirmSuppressionKey, suppressed: boolean): void {
    this.setSuppressedConfirms(
      toggleSuppressedConfirmKey(this.getSuppressedConfirms(), key, suppressed)
    );
  }

  resetSuppressedConfirms(): void {
    removeStorageKey(this.suppressedConfirmsKey, 'reset suppressed confirms');
  }

  setSuppressedConfirms(keys: ConfirmSuppressionKey[]): void {
    const validKeys = normalizeSuppressedConfirmKeys(keys);
    if (validKeys.length === 0) {
      this.resetSuppressedConfirms();
      return;
    }
    this.setItem(this.suppressedConfirmsKey, validKeys);
  }

  loadAppPreferences(): AppPreferences {
    return parseAppPreferences(this.getItem<unknown>(this.appPreferencesKey));
  }

  saveAppPreferences(preferences: AppPreferences): boolean {
    return this.setItem(this.appPreferencesKey, parseAppPreferences(preferences));
  }

  clearAppPreferences(): void {
    removeStorageKey(this.appPreferencesKey, 'clear app preferences');
  }
  async getSettingsHandle<T = unknown>(id: string): Promise<T | null> {
    try {
      const rec = await idbGet<{ id: string; handle: T }>(
        await this.getDB(),
        this.settingsHandlesStoreName,
        id
      );
      return rec ? rec.handle : null;
    } catch {
      return null;
    }
  }
  async putSettingsHandle<T = unknown>(id: string, handle: T): Promise<void> {
    await idbPutMany(await this.getDB(), this.settingsHandlesStoreName, [{ id, handle }]);
  }
  async deleteSettingsHandle(id: string): Promise<void> {
    await idbDelete(await this.getDB(), this.settingsHandlesStoreName, id).catch(() => undefined);
  }
  async clearSettingsHandles(): Promise<void> {
    await idbClear(await this.getDB(), this.settingsHandlesStoreName).catch(() => undefined);
  }
}
