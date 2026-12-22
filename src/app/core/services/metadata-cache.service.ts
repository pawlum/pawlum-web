import { Injectable, inject, signal } from '@angular/core';
import {
  METADATA_CACHE_L1_MAX_ENTRIES,
  METADATA_CACHE_MAX_ENTRIES,
  METADATA_CACHE_TTL_MS,
  MetadataCacheEntry,
  MetadataCacheNamespace,
  MetadataCacheReadResult,
  MetadataCacheStats,
} from '../models/metadata-cache.model';
import { StorageAdapterService } from './storage-adapter.service';
import {
  idbClear,
  idbDelete,
  idbGet,
  idbGetAll,
  idbPutMany,
  idbRunMultiStoreWrite,
} from '../utils/indexeddb-client.utils';

function isValidEntry(raw: unknown): raw is MetadataCacheEntry<unknown> {
  if (!raw || typeof raw !== 'object') {
    return false;
  }
  const e = raw as Record<string, unknown>;
  return (
    typeof e['key'] === 'string' &&
    e['key'].length >= 1 &&
    e['key'].length <= 512 &&
    (e['namespace'] === 'book' ||
      e['namespace'] === 'saga' ||
      e['namespace'] === 'explore' ||
      e['namespace'] === 'author') &&
    typeof e['createdAt'] === 'number' &&
    Number.isFinite(e['createdAt']) &&
    e['createdAt'] >= 0 &&
    typeof e['lastAccessedAt'] === 'number' &&
    Number.isFinite(e['lastAccessedAt']) &&
    e['lastAccessedAt'] >= 0 &&
    typeof e['expiresAt'] === 'number' &&
    Number.isFinite(e['expiresAt']) &&
    e['expiresAt'] >= 0
  );
}

const EMPTY_STATS: MetadataCacheStats = {
  entryCount: 0,
  bookCount: 0,
  sagaCount: 0,
};

export function normalizeMetadataCacheKey(
  namespace: MetadataCacheNamespace,
  rawKey: string,
  locale = 'es'
): string {
  const normalizedKey = rawKey.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 480);
  const normalizedLocale = locale.trim().toLowerCase().slice(0, 16) || 'es';
  return `${namespace}:${normalizedKey}:${normalizedLocale}`;
}

@Injectable({ providedIn: 'root' })
export class MetadataCacheService {
  private readonly storageAdapter = inject(StorageAdapterService);
  private readonly l1 = new Map<string, MetadataCacheEntry<unknown>>();
  private readonly _stats = signal<MetadataCacheStats>(EMPTY_STATS);
  readonly stats = this._stats.asReadonly();

  private async getCacheEntry<T>(key: string): Promise<T | null> {
    const db = await this.storageAdapter.getDatabase?.();
    if (!db) return null;
    try {
      return await idbGet<T>(db, this.storageAdapter.metadataCacheStoreName, key);
    } catch {
      return null;
    }
  }

  private async getAllEntries<T>(): Promise<T[]> {
    const db = await this.storageAdapter.getDatabase?.();
    if (!db) return [];
    try {
      return await idbGetAll<T>(db, this.storageAdapter.metadataCacheStoreName);
    } catch {
      return [];
    }
  }

  private async putEntry<T>(entry: T): Promise<void> {
    const db = await this.storageAdapter.getDatabase?.();
    if (!db) return;
    try {
      await idbPutMany(db, this.storageAdapter.metadataCacheStoreName, [entry]);
    } catch {
      // Ignore transient cache write errors
    }
  }

  private async deleteEntry(key: string): Promise<void> {
    const db = await this.storageAdapter.getDatabase?.();
    if (!db) return;
    try {
      await idbDelete(db, this.storageAdapter.metadataCacheStoreName, key);
    } catch {
      // Ignore transient cache deletion errors
    }
  }

  private async runTx(executor: (store: IDBObjectStore) => void): Promise<void> {
    const db = await this.storageAdapter.getDatabase?.();
    if (!db) return;
    try {
      const storeName = this.storageAdapter.metadataCacheStoreName;
      await idbRunMultiStoreWrite(db, [storeName], 'metadataCacheWrite', (s) => {
        const store = s[storeName];
        if (store) executor(store);
      });
    } catch {
      // Ignore transient cache transaction errors
    }
  }

  async getEntry<T>(
    namespace: MetadataCacheNamespace,
    rawKey: string,
    locale = 'es',
    validator?: (payload: unknown) => payload is T
  ): Promise<MetadataCacheReadResult<T> | null> {
    const trimmed = rawKey.trim();
    if (!trimmed) {
      return null;
    }

    const key = normalizeMetadataCacheKey(namespace, trimmed, locale);
    const now = Date.now();

    const l1Hit = this.l1.get(key);
    if (l1Hit) {
      if (now > l1Hit.expiresAt || (validator && !validator(l1Hit.payload))) {
        this.l1.delete(key);
        await this.deleteEntry(key);
        await this.refreshStats();
        return null;
      }

      const touched: MetadataCacheEntry<unknown> = { ...l1Hit, lastAccessedAt: now };
      this.setL1(key, touched);
      void this.putEntry(touched);
      return {
        payload: touched.payload as T,
        createdAt: touched.createdAt,
        expiresAt: touched.expiresAt,
      };
    }

    const rawEntry = await this.getCacheEntry<unknown>(key);
    if (rawEntry === null) {
      return null;
    }

    if (!isValidEntry(rawEntry) || rawEntry.namespace !== namespace || rawEntry.key !== key) {
      await this.deleteEntry(key);
      await this.refreshStats();
      return null;
    }

    const entry = rawEntry;
    if (
      now > entry.expiresAt ||
      entry.payload === null ||
      entry.payload === undefined ||
      (validator && !validator(entry.payload))
    ) {
      this.l1.delete(key);
      await this.deleteEntry(key);
      await this.refreshStats();
      return null;
    }

    const touched: MetadataCacheEntry<unknown> = { ...entry, lastAccessedAt: now };
    this.setL1(key, touched);
    void this.putEntry(touched);
    return {
      payload: touched.payload as T,
      createdAt: touched.createdAt,
      expiresAt: touched.expiresAt,
    };
  }

  async get<T>(
    namespace: MetadataCacheNamespace,
    rawKey: string,
    locale = 'es',
    validator?: (payload: unknown) => payload is T
  ): Promise<T | null> {
    const entry = await this.getEntry(namespace, rawKey, locale, validator);
    return entry ? entry.payload : null;
  }

  async set<T>(
    namespace: MetadataCacheNamespace,
    rawKey: string,
    payload: T,
    locale = 'es',
    ttlMs?: number
  ): Promise<void> {
    const trimmed = rawKey.trim();
    if (!trimmed || payload === null || payload === undefined) {
      return;
    }

    if (Array.isArray(payload) && payload.length === 0) {
      return;
    }

    const effectiveTtlMs =
      typeof ttlMs === 'number' && Number.isFinite(ttlMs) && ttlMs > 0
        ? ttlMs
        : METADATA_CACHE_TTL_MS[namespace];
    const key = normalizeMetadataCacheKey(namespace, trimmed, locale);
    const now = Date.now();
    const entry: MetadataCacheEntry<T> = {
      key,
      namespace,
      createdAt: now,
      lastAccessedAt: now,
      expiresAt: now + effectiveTtlMs,
      payload,
    };

    const existing = await this.getAllEntries<unknown>();
    const keysToDelete = new Set<string>();
    const liveEntries: Array<{
      key: string;
      namespace: MetadataCacheNamespace;
      lastAccessedAt: number;
    }> = [];

    for (const raw of existing) {
      if (!isValidEntry(raw)) {
        if (raw && typeof raw === 'object' && typeof (raw as { key?: unknown }).key === 'string') {
          keysToDelete.add((raw as { key: string }).key);
        }
        continue;
      }

      if (raw.key === key) {
        continue;
      }

      if (now > raw.expiresAt) {
        keysToDelete.add(raw.key);
        this.l1.delete(raw.key);
        continue;
      }

      liveEntries.push({
        key: raw.key,
        namespace: raw.namespace,
        lastAccessedAt: raw.lastAccessedAt,
      });
    }

    liveEntries.push({ key, namespace, lastAccessedAt: now });

    if (liveEntries.length > METADATA_CACHE_MAX_ENTRIES) {
      liveEntries.sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
      const overflow = liveEntries.length - METADATA_CACHE_MAX_ENTRIES;
      const evicted = liveEntries.splice(0, overflow);
      for (const item of evicted) {
        keysToDelete.add(item.key);
        this.l1.delete(item.key);
      }
    }

    await this.runTx((store) => {
      for (const deleteKey of keysToDelete) {
        store.delete(deleteKey);
      }
      store.put(entry);
    });

    this.setL1(key, entry);
    this.applyStatsFromList(liveEntries);
  }

  async pruneExpired(): Promise<number> {
    const now = Date.now();
    const existing = await this.getAllEntries<unknown>();
    const keysToDelete: string[] = [];
    const liveEntries: Array<{ key: string; namespace: MetadataCacheNamespace }> = [];

    for (const raw of existing) {
      if (!isValidEntry(raw)) {
        if (raw && typeof raw === 'object' && typeof (raw as { key?: unknown }).key === 'string') {
          keysToDelete.push((raw as { key: string }).key);
        }
        continue;
      }

      if (now > raw.expiresAt) {
        keysToDelete.push(raw.key);
        this.l1.delete(raw.key);
        continue;
      }

      liveEntries.push({ key: raw.key, namespace: raw.namespace });
    }

    if (keysToDelete.length > 0) {
      await this.runTx((store) => {
        for (const deleteKey of keysToDelete) {
          store.delete(deleteKey);
        }
      });
    }

    this.applyStatsFromList(liveEntries);
    return keysToDelete.length;
  }

  async clearAll(): Promise<void> {
    this.l1.clear();
    const db = await this.storageAdapter.getDatabase?.();
    if (db) {
      try {
        await idbClear(db, this.storageAdapter.metadataCacheStoreName);
      } catch {
        // Ignore transient cache clear errors
      }
    }
    this._stats.set(EMPTY_STATS);
  }

  async clearByPrefix(prefix: string): Promise<number> {
    const normalizedPrefix = prefix.trim().toLowerCase();
    if (!normalizedPrefix) {
      return 0;
    }

    let removedCount = 0;
    for (const key of Array.from(this.l1.keys())) {
      if (key.startsWith(normalizedPrefix)) {
        this.l1.delete(key);
        removedCount++;
      }
    }

    const existing = await this.getAllEntries<unknown>();
    const keysToDelete: string[] = [];
    const remaining: Array<{ key: string; namespace: MetadataCacheNamespace }> = [];

    for (const raw of existing) {
      if (!isValidEntry(raw)) {
        continue;
      }
      if (raw.key.startsWith(normalizedPrefix)) {
        keysToDelete.push(raw.key);
      } else {
        remaining.push({ key: raw.key, namespace: raw.namespace });
      }
    }

    if (keysToDelete.length > 0) {
      await this.runTx((store) => {
        for (const deleteKey of keysToDelete) {
          store.delete(deleteKey);
        }
      });
      removedCount = Math.max(removedCount, keysToDelete.length);
    }

    this.applyStatsFromList(remaining);
    return removedCount;
  }

  async clearExploreCache(): Promise<number> {
    return this.clearByPrefix('explore:');
  }

  async refreshStats(): Promise<MetadataCacheStats> {
    const now = Date.now();
    const existing = await this.getAllEntries<unknown>();
    const liveEntries: Array<{ key: string; namespace: MetadataCacheNamespace }> = [];

    for (const raw of existing) {
      if (!isValidEntry(raw) || now > raw.expiresAt) {
        continue;
      }
      liveEntries.push({ key: raw.key, namespace: raw.namespace });
    }

    const next = this.computeStats(liveEntries);
    this._stats.set(next);
    return next;
  }

  clearMemoryCache(): void {
    this.l1.clear();
  }

  private setL1(key: string, entry: MetadataCacheEntry<unknown>): void {
    if (this.l1.has(key)) {
      this.l1.delete(key);
    } else if (this.l1.size >= METADATA_CACHE_L1_MAX_ENTRIES) {
      const oldestKey = this.l1.keys().next().value;
      if (oldestKey !== undefined) {
        this.l1.delete(oldestKey);
      }
    }
    this.l1.set(key, entry);
  }

  private computeStats(
    entries: ReadonlyArray<{ namespace: MetadataCacheNamespace }>
  ): MetadataCacheStats {
    let bookCount = 0;
    let sagaCount = 0;
    let otherCount = 0;
    for (const entry of entries) {
      if (entry.namespace === 'book') {
        bookCount++;
      } else if (entry.namespace === 'saga') {
        sagaCount++;
      } else {
        otherCount++;
      }
    }
    return {
      entryCount: bookCount + sagaCount + otherCount,
      bookCount,
      sagaCount,
    };
  }

  private applyStatsFromList(entries: ReadonlyArray<{ namespace: MetadataCacheNamespace }>): void {
    this._stats.set(this.computeStats(entries));
  }
}
