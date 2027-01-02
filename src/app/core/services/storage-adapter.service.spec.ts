import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { StorageAdapterService } from './storage-adapter.service';

interface TestRecord {
  id: string;
  label: string;
}

describe('StorageAdapterService', () => {
  let service: StorageAdapterService;
  const originalIndexedDb = globalThis.indexedDB;

  beforeEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    service = TestBed.inject(StorageAdapterService);
  });

  afterEach(async () => {
    Object.defineProperty(globalThis, 'indexedDB', {
      writable: true,
      configurable: true,
      value: originalIndexedDb,
    });
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('should store, read, list, and remove records in IndexedDB without duplicating into localStorage', async () => {
    const record: TestRecord = { id: 'book-1', label: 'El Quijote' };

    const persisted = await service.set('books', record);
    expect(persisted).toBe(true);
    expect(localStorage.getItem('books_book-1')).toBeNull();

    const loaded = await service.get<TestRecord>('books', 'book-1');
    expect(loaded).toEqual(record);

    const all = await service.getAll<TestRecord>('books');
    expect(all).toContainEqual(record);

    await service.remove('books', 'book-1');
    const afterDelete = await service.get<TestRecord>('books', 'book-1');
    expect(afterDelete).toBeNull();
  });

  it('should fall back to localStorage when IndexedDB is unavailable', async () => {
    Object.defineProperty(globalThis, 'indexedDB', {
      writable: true,
      configurable: true,
      value: undefined,
    });

    const record: TestRecord = { id: 'fallback-1', label: 'Fallback Book' };
    const persisted = await service.set('books', record);
    expect(persisted).toBe(true);
    expect(localStorage.getItem('books_fallback-1')).not.toBeNull();

    const loaded = await service.get<TestRecord>('books', 'fallback-1');
    expect(loaded).toEqual(record);

    const all = await service.getAll<TestRecord>('books');
    expect(all).toEqual([record]);

    await service.remove('books', 'fallback-1');
    expect(await service.get<TestRecord>('books', 'fallback-1')).toBeNull();
  });

  it('refuses atomic orphan cleanup when legacy records are present', async () => {
    localStorage.setItem(
      'readingAnnotations_local',
      JSON.stringify({ id: 'local', bookId: 'missing' })
    );
    const result = await service.commitOrphanCleanup({
      ebookIds: [],
      audiobookIds: [],
      coverIds: [],
      tintOwnerIds: [],
      annotations: [{ id: 'local', bookId: 'missing' }],
      books: [],
      logs: [],
    });
    expect(result).toBeNull();
    expect(localStorage.getItem('readingAnnotations_local')).not.toBeNull();
  });

  it('should return null when localStorage contains malformed JSON', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    localStorage.setItem('corrupt_key', '{broken');

    expect(service.getItem<TestRecord>('corrupt_key')).toBeNull();
  });

  it('should handle QuotaExceededError gracefully when setItem fails', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    const result = service.setItem('big_key', { data: 'x' });
    expect(result).toBe(false);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('should save and retrieve reading goals payload using dedicated helpers', () => {
    const goals = { year: 2026, targetBooks: 20, targetPages: 5000 };
    expect(service.getReadingGoals()).toBeNull();

    const saved = service.saveReadingGoals(goals);
    expect(saved).toBe(true);

    expect(service.getReadingGoals()).toEqual(goals);
  });

  describe('Catalog preferences persistence', () => {
    it('should default viewMode to "detailed" when nothing or invalid value is stored', () => {
      expect(service.getCatalogViewMode()).toBe('detailed');

      localStorage.setItem(service.catalogViewModeKey, JSON.stringify('invalid-mode'));
      expect(service.getCatalogViewMode()).toBe('detailed');
    });

    it('should persist and retrieve valid CatalogViewMode', () => {
      expect(service.setCatalogViewMode('grid')).toBe(true);
      expect(service.getCatalogViewMode()).toBe('grid');

      expect(service.setCatalogViewMode('compact')).toBe(true);
      expect(service.getCatalogViewMode()).toBe('compact');
    });

    it('should default sortOption to "recent" when nothing or invalid value is stored', () => {
      expect(service.getCatalogSort()).toBe('recent');

      localStorage.setItem(service.catalogSortKey, JSON.stringify('unsupported-sort'));
      expect(service.getCatalogSort()).toBe('recent');
    });

    it('should persist and retrieve valid CatalogSortOption', () => {
      expect(service.setCatalogSort('title-asc')).toBe(true);
      expect(service.getCatalogSort()).toBe('title-asc');

      expect(service.setCatalogSort('rating-desc')).toBe(true);
      expect(service.getCatalogSort()).toBe('rating-desc');
    });

    it('should default sagaSort to "recent" on missing or invalid value and persist valid SagaSortOption', () => {
      expect(service.getSagaSort()).toBe('recent');

      localStorage.setItem(service.sagaSortKey, JSON.stringify('invalid-saga-sort'));
      expect(service.getSagaSort()).toBe('recent');

      expect(service.setSagaSort('completed-first')).toBe(true);
      expect(service.getSagaSort()).toBe('completed-first');

      expect(service.setSagaSort('missing-desc')).toBe(true);
      expect(service.getSagaSort()).toBe('missing-desc');

      service.clearSagaSort();
      expect(localStorage.getItem(service.sagaSortKey)).toBeNull();
      expect(service.getSagaSort()).toBe('recent');
    });

    it('should default sagaViewMode to "showcase" on missing or invalid value, persist valid mode, and clear cleanly', () => {
      expect(service.getSagaViewMode()).toBe('showcase');

      localStorage.setItem(service.sagaViewModeKey, JSON.stringify('invalid-saga-mode'));
      expect(service.getSagaViewMode()).toBe('showcase');

      expect(service.setSagaViewMode('compact')).toBe(true);
      expect(service.getSagaViewMode()).toBe('compact');

      expect(service.setSagaViewMode('showcase')).toBe(true);
      expect(service.getSagaViewMode()).toBe('showcase');

      service.clearSagaViewMode();
      expect(localStorage.getItem(service.sagaViewModeKey)).toBeNull();
      expect(service.getSagaViewMode()).toBe('showcase');
    });
  });

  describe('Batch store primitives & quota estimation', () => {
    it('should replaceStore and clearStore in IndexedDB while preserving unrelated localStorage keys', async () => {
      localStorage.setItem('books_stale', JSON.stringify({ id: 'stale' }));
      localStorage.setItem('bookstack_catalog_view_mode', JSON.stringify('grid'));

      await service.set('books', { id: 'old-1', label: 'Old Book' });

      const replaced = await service.replaceStore<TestRecord>('books', [
        { id: 'new-1', label: 'New Book 1' },
        { id: 'new-2', label: 'New Book 2' },
      ]);

      expect(replaced).toBe(true);
      const allAfterReplace = await service.getAll<TestRecord>('books');
      expect(allAfterReplace).toHaveLength(2);
      expect(allAfterReplace.map((r) => r.id).sort()).toEqual(['new-1', 'new-2']);
      expect(localStorage.getItem('books_stale')).toBeNull();
      expect(localStorage.getItem('bookstack_catalog_view_mode')).not.toBeNull();

      await service.clearStore('books');
      expect(await service.getAll<TestRecord>('books')).toEqual([]);
      expect(localStorage.getItem('bookstack_catalog_view_mode')).not.toBeNull();
    });

    it('should fall back to localStorage for replaceStore and clearStore when IndexedDB is unavailable', async () => {
      Object.defineProperty(globalThis, 'indexedDB', {
        writable: true,
        configurable: true,
        value: undefined,
      });

      localStorage.setItem('books_legacy', JSON.stringify({ id: 'legacy', label: 'Legacy' }));

      const replaced = await service.replaceStore<TestRecord>('books', [
        { id: 'fb-1', label: 'Fallback 1' },
      ]);
      expect(replaced).toBe(true);
      expect(localStorage.getItem('books_legacy')).toBeNull();
      expect(await service.getAll<TestRecord>('books')).toEqual([
        { id: 'fb-1', label: 'Fallback 1' },
      ]);

      await service.clearStore('books');
      expect(await service.getAll<TestRecord>('books')).toEqual([]);
    });

    it('should report isUsingIndexedDb accurately based on IndexedDB availability', async () => {
      expect(await service.isUsingIndexedDb()).toBe(true);

      Object.defineProperty(globalThis, 'indexedDB', {
        writable: true,
        configurable: true,
        value: undefined,
      });
      const fallbackService = TestBed.resetTestingModule().inject(StorageAdapterService);
      expect(await fallbackService.isUsingIndexedDb()).toBe(false);
    });

    it('should safely estimate browser quota or return nulls when unsupported', async () => {
      const estimateSpy = vi.fn().mockResolvedValue({ usage: 1024, quota: 5242880 });
      Object.defineProperty(navigator, 'storage', {
        configurable: true,
        value: { estimate: estimateSpy },
      });

      expect(await service.estimateBrowserQuota()).toEqual({
        usageBytes: 1024,
        quotaBytes: 5242880,
      });

      estimateSpy.mockRejectedValueOnce(new Error('Storage estimate blocked'));
      expect(await service.estimateBrowserQuota()).toEqual({
        usageBytes: null,
        quotaBytes: null,
      });

      Object.defineProperty(navigator, 'storage', {
        configurable: true,
        value: undefined,
      });
      expect(await service.estimateBrowserQuota()).toEqual({
        usageBytes: null,
        quotaBytes: null,
      });
    });

    it('should provision the seriesMetadata object store on IndexedDB v2', async () => {
      await service.clearStore('seriesMetadata');
      const metadataRecord: TestRecord = { id: 'series-1', label: 'Cosmere' };

      const persisted = await service.set('seriesMetadata', metadataRecord);
      expect(persisted).toBe(true);
      expect(await service.get<TestRecord>('seriesMetadata', 'series-1')).toEqual(metadataRecord);
      expect(await service.getAll<TestRecord>('seriesMetadata')).toEqual([metadataRecord]);

      await service.replaceStore('seriesMetadata', [{ id: 'series-2', label: 'Dune' }]);
      expect(await service.getAll<TestRecord>('seriesMetadata')).toEqual([
        { id: 'series-2', label: 'Dune' },
      ]);

      await service.clearStore('seriesMetadata');
      expect(await service.getAll<TestRecord>('seriesMetadata')).toEqual([]);
    });

    it('should persist multiple items with putMany in IndexedDB and handle empty arrays', async () => {
      expect(await service.putMany<TestRecord>('books', [])).toBe(true);

      const batch: TestRecord[] = [
        { id: 'batch-1', label: 'First' },
        { id: 'batch-2', label: 'Second' },
      ];
      expect(await service.putMany('books', batch)).toBe(true);

      expect(await service.get<TestRecord>('books', 'batch-1')).toEqual(batch[0]);
      expect(await service.get<TestRecord>('books', 'batch-2')).toEqual(batch[1]);
    });

    it('should fall back to localStorage for putMany when IndexedDB is unavailable', async () => {
      Object.defineProperty(globalThis, 'indexedDB', {
        writable: true,
        configurable: true,
        value: undefined,
      });
      const fallbackService = TestBed.resetTestingModule().inject(StorageAdapterService);

      const batch: TestRecord[] = [
        { id: 'ls-batch-1', label: 'LS First' },
        { id: 'ls-batch-2', label: 'LS Second' },
      ];
      expect(await fallbackService.putMany('books', batch)).toBe(true);
      expect(await fallbackService.getAll<TestRecord>('books')).toEqual(batch);
    });

    it('should reset dbPromise when an open IndexedDB connection closes unexpectedly', async () => {
      expect(await service.set('books', { id: 'reopen-1', label: 'Before close' })).toBe(true);

      const internalService = service as unknown as { dbPromise: Promise<IDBDatabase> | null };
      const db = await internalService.dbPromise;
      expect(db).not.toBeNull();
      db?.onclose?.(new Event('close'));
      expect(internalService.dbPromise).toBeNull();

      expect(await service.get<TestRecord>('books', 'reopen-1')).toEqual({
        id: 'reopen-1',
        label: 'Before close',
      });
    });

    it('should report version 10 with 11 object stores including audiobook stores', async () => {
      const diagnostics = service.getDatabaseDiagnostics();
      expect(diagnostics.version).toBe(10);
      expect(diagnostics.objectStoresCount).toBe(11);
    });

    it('should store, inspect stats via cursor, delete, and clear bookCovers in v5', async () => {
      const blobA = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/webp' });
      const blobB = new Blob([new Uint8Array([5, 6, 7, 8, 9, 10])], { type: 'image/png' });

      expect(
        await service.putManyBookCovers([
          {
            bookId: 'book-a',
            blob: blobA,
            mimeType: 'image/webp',
            sizeBytes: blobA.size,
            updatedAt: '2026-12-13T10:00:00.000Z',
          },
          {
            bookId: 'book-b',
            blob: blobB,
            mimeType: 'image/png',
            sizeBytes: blobB.size,
            updatedAt: '2026-12-13T10:00:00.000Z',
          },
        ])
      ).toBe(true);

      const loadedA = await service.getBookCover('book-a');
      expect(loadedA?.bookId).toBe('book-a');
      expect(loadedA?.mimeType).toBe('image/webp');
      expect(loadedA?.sizeBytes).toBe(4);

      const stats = await service.getBookCoversStats();
      expect(stats).toEqual({ count: 2, totalBytes: 10 });

      await service.deleteBookCover('book-a');
      expect(await service.getBookCover('book-a')).toBeNull();
      expect(await service.getBookCoversStats()).toEqual({ count: 1, totalBytes: 6 });

      await service.clearBookCovers();
      expect(await service.getBookCoversStats()).toEqual({ count: 0, totalBytes: 0 });
    });

    it('should migrate existing v3 ebookFiles into ebookMetadata on v4 upgrade and read infos from ebookMetadata', async () => {
      // Seed a v3 database directly before StorageAdapterService opens v4
      const seedDbName = 'bookstackDB_v3_upgrade_test';
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open(seedDbName, 3);
        req.onupgradeneeded = () => {
          const db = req.result;
          db.createObjectStore('books', { keyPath: 'id' });
          db.createObjectStore('readingLogs', { keyPath: 'id' });
          db.createObjectStore('seriesMetadata', { keyPath: 'id' });
          db.createObjectStore('ebookFiles', { keyPath: 'bookId' });
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('ebookFiles', 'readwrite');
          const blob = new Blob(['v3-binary'], { type: 'application/epub+zip' });
          tx.objectStore('ebookFiles').put({
            bookId: 'legacy-book-1',
            fileName: 'legacy.epub',
            mimeType: 'application/epub+zip',
            format: 'epub',
            sizeBytes: blob.size,
            uploadedAt: '2026-11-01T10:00:00.000Z',
            blob,
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });

      const { openBookstackDatabase, idbGetAll } = await import('../utils/indexeddb-client.utils');
      const upgradedDb = await openBookstackDatabase(
        seedDbName,
        4,
        'ebookFiles',
        'ebookMetadata',
        () => {}
      );
      expect(upgradedDb.objectStoreNames.contains('ebookMetadata')).toBe(true);
      const migratedInfos = await idbGetAll<Record<string, unknown>>(upgradedDb, 'ebookMetadata');
      expect(migratedInfos).toHaveLength(1);
      expect(migratedInfos[0]['bookId']).toBe('legacy-book-1');
      expect(migratedInfos[0]).not.toHaveProperty('blob');
      upgradedDb.close();
    });

    it('should store, read, list info without blob, delete, and clear eBook files in IndexedDB only', async () => {
      await service.clearEbookFiles();
      const blob = new Blob(['fake-epub-content'], { type: 'application/epub+zip' });
      await service.putEbookFile({
        bookId: 'ebook-1',
        fileName: 'dune.epub',
        mimeType: 'application/epub+zip',
        format: 'epub',
        sizeBytes: blob.size,
        uploadedAt: '2026-12-04T10:00:00.000Z',
        blob,
      });

      expect(localStorage.getItem('ebookFiles_ebook-1')).toBeNull();

      const loaded = await service.getEbookFile('ebook-1');
      expect(loaded?.bookId).toBe('ebook-1');
      expect(loaded?.fileName).toBe('dune.epub');
      expect(loaded?.sizeBytes).toBe(blob.size);
      expect(loaded?.blob).toBeDefined();

      const infos = await service.listEbookFileInfos();
      expect(infos).toHaveLength(1);
      expect(infos[0]).not.toHaveProperty('blob');
      expect(infos[0].bookId).toBe('ebook-1');

      await service.deleteEbookFile('ebook-1');
      expect(await service.getEbookFile('ebook-1')).toBeNull();

      await service.putEbookFile({
        bookId: 'ebook-2',
        fileName: 'foundation.epub',
        mimeType: 'application/epub+zip',
        format: 'epub',
        sizeBytes: blob.size,
        uploadedAt: '2026-12-04T10:00:00.000Z',
        blob,
      });
      await service.clearEbookFiles();
      expect(await service.listEbookFileInfos()).toEqual([]);
    });

    it('should throw INDEXEDDB_UNAVAILABLE when putEbookFile is called without IndexedDB', async () => {
      Object.defineProperty(globalThis, 'indexedDB', {
        writable: true,
        configurable: true,
        value: undefined,
      });
      const fallbackService = TestBed.resetTestingModule().inject(StorageAdapterService);
      const blob = new Blob(['test'], { type: 'application/epub+zip' });

      await expect(
        fallbackService.putEbookFile({
          bookId: 'ebook-unavail',
          fileName: 'test.epub',
          mimeType: 'application/epub+zip',
          format: 'epub',
          sizeBytes: blob.size,
          uploadedAt: '2026-12-04T10:00:00.000Z',
          blob,
        })
      ).rejects.toMatchObject({ code: 'INDEXEDDB_UNAVAILABLE' });
      expect(localStorage.length).toBe(0);
    });

    it('should upgrade v5 database to v6, preserve records, and create by_bookId, by_date, and by_status indexes', async () => {
      const seedDbName = 'bookstackDB_v5_upgrade_test';
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open(seedDbName, 5);
        req.onupgradeneeded = () => {
          const db = req.result;
          db.createObjectStore('books', { keyPath: 'id' });
          db.createObjectStore('readingLogs', { keyPath: 'id' });
          db.createObjectStore('seriesMetadata', { keyPath: 'id' });
          db.createObjectStore('ebookFiles', { keyPath: 'bookId' });
          db.createObjectStore('ebookMetadata', { keyPath: 'bookId' });
          db.createObjectStore('bookCovers', { keyPath: 'bookId' });
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['books', 'readingLogs'], 'readwrite');
          tx.objectStore('books').put({ id: 'b-1', title: 'Dune', status: 'reading' });
          tx.objectStore('readingLogs').put({
            id: 'log-1',
            bookId: 'b-1',
            date: '2026-12-10',
            pagesRead: 42,
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });

      const mutableService = service as unknown as {
        dbName: string;
        dbPromise: Promise<IDBDatabase> | null;
      };
      mutableService.dbName = seedDbName;
      mutableService.dbPromise = null;

      const books = await service.getAllByIndex<{ id: string; title: string; status: string }>(
        'books',
        'by_status',
        'reading'
      );
      expect(books).toEqual([{ id: 'b-1', title: 'Dune', status: 'reading' }]);

      const logsByBook = await service.getAllByIndex<{
        id: string;
        bookId: string;
        date: string;
        pagesRead: number;
      }>('readingLogs', 'by_bookId', 'b-1');
      expect(logsByBook).toHaveLength(1);
      expect(logsByBook[0].id).toBe('log-1');

      const logsByDate = await service.getAllByIndex<{ id: string }>(
        'readingLogs',
        'by_date',
        '2026-12-10'
      );
      expect(logsByDate.map((item) => item.id)).toEqual(['log-1']);

      const upgradedDb = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open(seedDbName);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const tx = upgradedDb.transaction(['books', 'readingLogs'], 'readonly');
      expect(tx.objectStore('books').indexNames.contains('by_status')).toBe(true);
      expect(tx.objectStore('readingLogs').indexNames.contains('by_bookId')).toBe(true);
      expect(tx.objectStore('readingLogs').indexNames.contains('by_date')).toBe(true);
      upgradedDb.close();
    });

    it('should query exact matching records via getAllByIndex in IndexedDB and localStorage fallback', async () => {
      await service.putMany('readingLogs', [
        { id: 'l1', bookId: 'book-1', date: '2026-12-01', pagesRead: 10 },
        { id: 'l2', bookId: 'book-2', date: '2026-12-01', pagesRead: 20 },
        { id: 'l3', bookId: 'book-1', date: '2026-12-02', pagesRead: 30 },
      ]);

      const forBook1 = await service.getAllByIndex<{ id: string }>(
        'readingLogs',
        'by_bookId',
        'book-1'
      );
      expect(forBook1.map((l) => l.id).sort()).toEqual(['l1', 'l3']);

      const forDate = await service.getAllByIndex<{ id: string }>(
        'readingLogs',
        'by_date',
        '2026-12-01'
      );
      expect(forDate.map((l) => l.id).sort()).toEqual(['l1', 'l2']);

      Object.defineProperty(globalThis, 'indexedDB', {
        writable: true,
        configurable: true,
        value: undefined,
      });
      const fallbackService = TestBed.resetTestingModule().inject(StorageAdapterService);
      await fallbackService.putMany('books', [
        { id: 'fb-1', status: 'finished' },
        { id: 'fb-2', status: 'reading' },
      ]);

      const finishedBooks = await fallbackService.getAllByIndex<{ id: string; status: string }>(
        'books',
        'by_status',
        'finished'
      );
      expect(finishedBooks).toEqual([{ id: 'fb-1', status: 'finished' }]);
    });

    it('should skip redundant localStorage.removeItem calls in putMany when no legacy fallback keys exist', async () => {
      const removeSpy = vi.spyOn(Storage.prototype, 'removeItem');

      await service.putMany('books', [
        { id: 'fast-1', title: 'Book 1' },
        { id: 'fast-2', title: 'Book 2' },
        { id: 'fast-3', title: 'Book 3' },
      ]);

      expect(removeSpy).not.toHaveBeenCalled();

      // Now seed a legacy fallback key on a fresh service instance and verify cleanup still runs
      localStorage.setItem('books_legacy-1', JSON.stringify({ id: 'legacy-1', title: 'Old' }));
      const freshService = TestBed.resetTestingModule().inject(StorageAdapterService);

      await freshService.putMany('books', [{ id: 'legacy-1', title: 'Migrated' }]);
      expect(removeSpy).toHaveBeenCalledWith('books_legacy-1');
      expect(localStorage.getItem('books_legacy-1')).toBeNull();
    });

    it('should upgrade v6 database to v7 creating readingAnnotations with by_bookId and by_type indexes without data loss', async () => {
      const seedDbName = 'bookstackDB_v6_upgrade_test';
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open(seedDbName, 6);
        req.onupgradeneeded = () => {
          const db = req.result;
          const books = db.createObjectStore('books', { keyPath: 'id' });
          books.createIndex('by_status', 'status', { unique: false });
          const logs = db.createObjectStore('readingLogs', { keyPath: 'id' });
          logs.createIndex('by_bookId', 'bookId', { unique: false });
          logs.createIndex('by_date', 'date', { unique: false });
          db.createObjectStore('seriesMetadata', { keyPath: 'id' });
          db.createObjectStore('ebookFiles', { keyPath: 'bookId' });
          db.createObjectStore('ebookMetadata', { keyPath: 'bookId' });
          db.createObjectStore('bookCovers', { keyPath: 'bookId' });
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('books', 'readwrite');
          tx.objectStore('books').put({ id: 'keep-book-1', title: 'Preserved' });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });

      const upgradedService = TestBed.resetTestingModule().inject(StorageAdapterService);
      Object.defineProperty(upgradedService, 'dbName', { value: seedDbName });

      expect(
        await upgradedService.get<{ id: string; title: string }>('books', 'keep-book-1')
      ).toEqual({ id: 'keep-book-1', title: 'Preserved' });

      await upgradedService.putMany(upgradedService.readingAnnotationsStoreName, [
        { id: 'ann-1', bookId: 'keep-book-1', type: 'quote', content: 'Quote 1' },
        { id: 'ann-2', bookId: 'keep-book-1', type: 'note', content: 'Note 1' },
      ]);

      const byBook = await upgradedService.getAllByIndex<{ id: string }>(
        upgradedService.readingAnnotationsStoreName,
        'by_bookId',
        'keep-book-1'
      );
      expect(byBook).toHaveLength(2);

      const byType = await upgradedService.getAllByIndex<{ id: string }>(
        upgradedService.readingAnnotationsStoreName,
        'by_type',
        'quote'
      );
      expect(byType.map((item) => item.id)).toEqual(['ann-1']);

      await new Promise<void>((resolve) => {
        const delReq = indexedDB.deleteDatabase(seedDbName);
        delReq.onsuccess = () => resolve();
        delReq.onerror = () => resolve();
        delReq.onblocked = () => resolve();
      });
    });

    it('should upgrade v8 database to v9 creating settingsHandles and support put/get/delete/clear', async () => {
      const seedDbName = 'bookstackDB_v8_upgrade_test';
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open(seedDbName, 8);
        req.onupgradeneeded = () => {
          const db = req.result;
          const books = db.createObjectStore('books', { keyPath: 'id' });
          books.createIndex('by_status', 'status', { unique: false });
          const logs = db.createObjectStore('readingLogs', { keyPath: 'id' });
          logs.createIndex('by_bookId', 'bookId', { unique: false });
          logs.createIndex('by_date', 'date', { unique: false });
          db.createObjectStore('seriesMetadata', { keyPath: 'id' });
          db.createObjectStore('ebookFiles', { keyPath: 'bookId' });
          db.createObjectStore('ebookMetadata', { keyPath: 'bookId' });
          db.createObjectStore('bookCovers', { keyPath: 'bookId' });
          const annotations = db.createObjectStore('readingAnnotations', { keyPath: 'id' });
          annotations.createIndex('by_bookId', 'bookId', { unique: false });
          annotations.createIndex('by_type', 'type', { unique: false });
          const cache = db.createObjectStore('metadataCache', { keyPath: 'key' });
          cache.createIndex('by_expiresAt', 'expiresAt', { unique: false });
          cache.createIndex('by_lastAccessedAt', 'lastAccessedAt', { unique: false });
        };
        req.onsuccess = () => {
          req.result.close();
          resolve();
        };
        req.onerror = () => reject(req.error);
      });

      const upgradedService = TestBed.resetTestingModule().inject(StorageAdapterService);
      Object.defineProperty(upgradedService, 'dbName', { value: seedDbName });

      const sampleRecord = { name: 'Backups', linkedAt: '2026-12-24T10:00:00.000Z' };
      await upgradedService.putSettingsHandle('backup-directory', sampleRecord);
      expect(await upgradedService.getSettingsHandle('backup-directory')).toEqual(sampleRecord);

      await upgradedService.putSettingsHandle('secondary-handle', { name: 'Other' });
      await upgradedService.deleteSettingsHandle('backup-directory');
      expect(await upgradedService.getSettingsHandle('backup-directory')).toBeNull();
      expect(await upgradedService.getSettingsHandle('secondary-handle')).toEqual({
        name: 'Other',
      });

      await upgradedService.clearSettingsHandles();
      expect(await upgradedService.getSettingsHandle('secondary-handle')).toBeNull();

      await new Promise<void>((resolve) => {
        const delReq = indexedDB.deleteDatabase(seedDbName);
        delReq.onsuccess = () => resolve();
        delReq.onerror = () => resolve();
        delReq.onblocked = () => resolve();
      });
    });

    it('should upgrade v9 database to v10 creating audiobookFiles (by_bookId) and audiobookMetadata and support ACID bundle CRUD', async () => {
      const seedDbName = 'bookstackDB_v9_upgrade_test';
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open(seedDbName, 9);
        req.onupgradeneeded = () => {
          const db = req.result;
          const books = db.createObjectStore('books', { keyPath: 'id' });
          books.createIndex('by_status', 'status', { unique: false });
          const logs = db.createObjectStore('readingLogs', { keyPath: 'id' });
          logs.createIndex('by_bookId', 'bookId', { unique: false });
          logs.createIndex('by_date', 'date', { unique: false });
          db.createObjectStore('seriesMetadata', { keyPath: 'id' });
          db.createObjectStore('ebookFiles', { keyPath: 'bookId' });
          db.createObjectStore('ebookMetadata', { keyPath: 'bookId' });
          db.createObjectStore('bookCovers', { keyPath: 'bookId' });
          const annotations = db.createObjectStore('readingAnnotations', { keyPath: 'id' });
          annotations.createIndex('by_bookId', 'bookId', { unique: false });
          annotations.createIndex('by_type', 'type', { unique: false });
          const cache = db.createObjectStore('metadataCache', { keyPath: 'key' });
          cache.createIndex('by_expiresAt', 'expiresAt', { unique: false });
          cache.createIndex('by_lastAccessedAt', 'lastAccessedAt', { unique: false });
          db.createObjectStore('settingsHandles', { keyPath: 'id' });
        };
        req.onsuccess = () => {
          req.result.close();
          resolve();
        };
        req.onerror = () => reject(req.error);
      });

      const upgradedService = TestBed.resetTestingModule().inject(StorageAdapterService);
      Object.defineProperty(upgradedService, 'dbName', { value: seedDbName });

      const makeTrack = (bookId: string, id: string, trackIndex: number, payload: string) => {
        const blob = new Blob([payload], { type: 'audio/mpeg' });
        return {
          id,
          bookId,
          trackIndex,
          title: `Chapter ${trackIndex + 1}`,
          fileName: `ch${trackIndex + 1}.mp3`,
          mimeType: 'audio/mpeg',
          format: 'mp3' as const,
          durationSeconds: 120,
          sizeBytes: blob.size,
          uploadedAt: '2026-12-25T10:00:00.000Z',
          blob,
        };
      };

      const t1 = makeTrack('ab-1', 'ab-1::t1', 0, 'audio-track-1');
      const t2 = makeTrack('ab-1', 'ab-1::t2', 1, 'audio-track-2-longer');
      const tOther = makeTrack('ab-2', 'ab-2::t1', 0, 'other-book');
      const toInfo = ({ blob: _blob, ...info }: typeof t1) => info;

      const meta1 = {
        bookId: 'ab-1',
        format: 'mp3' as const,
        narrator: 'Narrator A',
        totalDurationSeconds: 240,
        totalSizeBytes: t1.sizeBytes + t2.sizeBytes,
        trackCount: 2,
        tracks: [toInfo(t1), toInfo(t2)],
        chapters: [{ id: 'ch-1', title: 'Opening', startSeconds: 0, trackIndex: 0 }],
        positionSeconds: 15,
        playbackRate: 1.25,
        bookmarks: [],
        uploadedAt: '2026-12-25T10:00:00.000Z',
        updatedAt: '2026-12-25T10:00:00.000Z',
      };
      const meta2 = {
        bookId: 'ab-2',
        format: 'mp3' as const,
        totalDurationSeconds: 120,
        totalSizeBytes: tOther.sizeBytes,
        trackCount: 1,
        tracks: [toInfo(tOther)],
        chapters: [],
        positionSeconds: 0,
        bookmarks: [],
        uploadedAt: '2026-12-25T10:00:00.000Z',
        updatedAt: '2026-12-25T10:00:00.000Z',
      };

      await upgradedService.putAudiobookBundle([t2, t1], meta1);
      await upgradedService.putAudiobookBundle([tOther], meta2);

      const loadedTracks = await upgradedService.getAudiobookTracksByBookId('ab-1');
      expect(loadedTracks.map((t) => t.id)).toEqual(['ab-1::t1', 'ab-1::t2']);
      expect((await upgradedService.getAudiobookTrackBlob('ab-1::t2'))?.sizeBytes).toBe(
        t2.sizeBytes
      );
      expect((await upgradedService.listAudiobookMetadata()).map((m) => m.bookId).sort()).toEqual([
        'ab-1',
        'ab-2',
      ]);

      // Replace bundle with fewer tracks — stale track must be deleted atomically
      const meta1Replaced = {
        ...meta1,
        trackCount: 1,
        totalSizeBytes: t1.sizeBytes,
        totalDurationSeconds: 120,
        tracks: [toInfo(t1)],
      };
      await upgradedService.putAudiobookBundle([t1], meta1Replaced);
      expect((await upgradedService.getAudiobookTracksByBookId('ab-1')).map((t) => t.id)).toEqual([
        'ab-1::t1',
      ]);
      expect(await upgradedService.getAudiobookTrackBlob('ab-1::t2')).toBeNull();

      // Update lightweight metadata only
      await upgradedService.putAudiobookMetadata({ ...meta1Replaced, positionSeconds: 42 });
      const refreshedMeta = (await upgradedService.listAudiobookMetadata()).find(
        (m) => m.bookId === 'ab-1'
      );
      expect(refreshedMeta?.positionSeconds).toBe(42);

      // List asset sizes
      const sizes = await upgradedService.listAudiobookFileSizes();
      expect(sizes).toHaveLength(2);

      // Delete single audiobook leaves other book intact
      await upgradedService.deleteAudiobook('ab-1');
      expect(await upgradedService.getAudiobookTracksByBookId('ab-1')).toEqual([]);
      expect((await upgradedService.listAudiobookMetadata()).map((m) => m.bookId)).toEqual([
        'ab-2',
      ]);

      // Clear all audiobooks
      await upgradedService.clearAudiobooks();
      expect(await upgradedService.getAudiobookTracksByBookId('ab-2')).toEqual([]);
      expect(await upgradedService.listAudiobookMetadata()).toEqual([]);

      await new Promise<void>((resolve) => {
        const delReq = indexedDB.deleteDatabase(seedDbName);
        delReq.onsuccess = () => resolve();
        delReq.onerror = () => resolve();
        delReq.onblocked = () => resolve();
      });
    });
  });
});
