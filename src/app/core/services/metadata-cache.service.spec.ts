import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { METADATA_CACHE_MAX_ENTRIES, METADATA_CACHE_TTL_MS } from '../models/metadata-cache.model';
import { MetadataCacheService, normalizeMetadataCacheKey } from './metadata-cache.service';
import { StorageAdapterService } from './storage-adapter.service';
import { idbGet, idbGetAll, idbPutMany } from '../utils/indexeddb-client.utils';

describe('MetadataCacheService', () => {
  let service: MetadataCacheService;
  let storageAdapter: StorageAdapterService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [StorageAdapterService, MetadataCacheService],
    });
    storageAdapter = TestBed.inject(StorageAdapterService);
    service = TestBed.inject(MetadataCacheService);
    await service.clearAll();
  });

  it('normalizes cache keys deterministically by namespace, query, and locale', () => {
    expect(normalizeMetadataCacheKey('book', '  Dune   Messiah  ', 'ES')).toBe(
      'book:dune messiah:es'
    );
    expect(normalizeMetadataCacheKey('saga', 'Nacidos de la Bruma', 'en')).toBe(
      'saga:nacidos de la bruma:en'
    );
  });

  it('persists and retrieves book and saga entries and tracks reactive stats', async () => {
    await service.set('book', 'isbn:9780141036144', { title: '1984' }, 'es');
    await service.set('saga', 'dune', [{ title: 'Dune', matchScore: 95 }], 'es');

    expect(service.stats()).toEqual({
      entryCount: 2,
      bookCount: 1,
      sagaCount: 1,
    });

    // Clear L1 memory mirror to prove read comes from IndexedDB
    service.clearMemoryCache();

    const bookHit = await service.get<{ title: string }>('book', 'ISBN:9780141036144', 'es');
    expect(bookHit).toEqual({ title: '1984' });

    const sagaHit = await service.get<Array<{ title: string; matchScore: number }>>(
      'saga',
      '  DUNE  ',
      'es'
    );
    expect(sagaHit).toEqual([{ title: 'Dune', matchScore: 95 }]);
  });

  it('skips storing empty arrays', async () => {
    await service.set('book', 'query:empty', [], 'es');
    expect(service.stats()).toEqual({ entryCount: 0, bookCount: 0, sagaCount: 0 });
  });

  it('expires entries past their TTL and deletes them lazily', async () => {
    const start = new Date('2026-01-01T00:00:00.000Z').getTime();
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(start);
    try {
      await service.set('book', 'isbn:111', { title: 'Short TTL' }, 'es');
      await service.set('saga', 'mistborn', [{ title: 'Mistborn', matchScore: 90 }], 'es');

      // Advance past book TTL (7d) but within saga TTL (14d)
      nowSpy.mockReturnValue(start + METADATA_CACHE_TTL_MS.book + 1000);

      expect(await service.get('book', 'isbn:111', 'es')).toBeNull();
      expect(await service.get('saga', 'mistborn', 'es')).toEqual([
        { title: 'Mistborn', matchScore: 90 },
      ]);
      expect(service.stats()).toEqual({ entryCount: 1, bookCount: 0, sagaCount: 1 });

      // Advance past saga TTL (14d)
      nowSpy.mockReturnValue(start + METADATA_CACHE_TTL_MS.saga + 1000);
      expect(await service.get('saga', 'mistborn', 'es')).toBeNull();
      expect(service.stats()).toEqual({ entryCount: 0, bookCount: 0, sagaCount: 0 });
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('evicts the least recently accessed entries when exceeding 150 entries', async () => {
    const base = new Date('2026-02-01T00:00:00.000Z').getTime();
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(base);
    try {
      for (let i = 0; i < METADATA_CACHE_MAX_ENTRIES + 5; i++) {
        nowSpy.mockReturnValue(base + i * 10);
        await service.set('book', `isbn:${i}`, { title: `Book ${i}` }, 'es');
      }

      expect(service.stats().entryCount).toBe(METADATA_CACHE_MAX_ENTRIES);

      // Oldest 5 entries (0..4) should have been evicted
      for (let i = 0; i < 5; i++) {
        expect(await service.get('book', `isbn:${i}`, 'es')).toBeNull();
      }
      // Latest entry should still exist
      expect(
        await service.get<{ title: string }>('book', `isbn:${METADATA_CACHE_MAX_ENTRIES + 4}`, 'es')
      ).toEqual({ title: `Book ${METADATA_CACHE_MAX_ENTRIES + 4}` });
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('deletes corrupted entries gracefully instead of throwing', async () => {
    const key = normalizeMetadataCacheKey('book', 'isbn:corrupt', 'es');
    const db = await storageAdapter.getDatabase();
    if (!db) throw new Error('Expected IndexedDB database in test environment');
    await idbPutMany(db, storageAdapter.metadataCacheStoreName, [
      {
        key,
        namespace: 'book',
        createdAt: 'not-a-number',
        lastAccessedAt: 0,
        expiresAt: 0,
        payload: { bad: true },
      },
    ]);

    const result = await service.get('book', 'isbn:corrupt', 'es');
    expect(result).toBeNull();
    expect(await idbGet(db, storageAdapter.metadataCacheStoreName, key)).toBeNull();
  });

  it('clears all entries and resets stats on clearAll()', async () => {
    await service.set('book', 'isbn:a', { title: 'A' }, 'es');
    await service.set('saga', 's1', [{ title: 'S1', matchScore: 80 }], 'es');
    expect(service.stats().entryCount).toBe(2);

    await service.clearAll();
    expect(service.stats()).toEqual({ entryCount: 0, bookCount: 0, sagaCount: 0 });
    const db = await storageAdapter.getDatabase();
    expect(db ? await idbGetAll(db, storageAdapter.metadataCacheStoreName) : []).toEqual([]);
  });

  it('supports explore namespace with custom TTL and clears only explore entries via clearExploreCache()', async () => {
    const start = new Date('2026-03-01T00:00:00.000Z').getTime();
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(start);
    try {
      await service.set('book', 'isbn:keep', { title: 'Keep' }, 'es');
      await service.set('explore', 'trending:all', { items: ['a'] }, 'es', 60_000);

      expect(service.stats().entryCount).toBe(2);
      const entry = await service.getEntry<{ items: string[] }>('explore', 'trending:all', 'es');
      expect(entry?.payload).toEqual({ items: ['a'] });
      expect(entry?.expiresAt).toBe(start + 60_000);

      const removed = await service.clearExploreCache();
      expect(removed).toBe(1);
      expect(await service.get('explore', 'trending:all', 'es')).toBeNull();
      expect(await service.get<{ title: string }>('book', 'isbn:keep', 'es')).toEqual({
        title: 'Keep',
      });
    } finally {
      nowSpy.mockRestore();
    }
  });
});
