import {
  exportCoverDataUrl,
  migrateInlineCovers,
  offloadInlineCovers,
} from '../utils/cover-blob-migration.utils';
import { DestroyRef, Injectable, Signal, WritableSignal, inject, signal } from '@angular/core';
import { BookCoverRecord, BookCoverStorageStats } from '../models/cover-blob.model';
import {
  buildIdbCoverUrl,
  dataUrlToCoverBlob,
  extractIdbCoverBookId,
  isIdbCoverUrl,
} from '../utils/cover-blob.utils';
import { StorageAdapterService } from './storage-adapter.service';

export const MAX_OBJECT_URL_CACHE_ENTRIES = 250;
export const MAX_CONCURRENT_COVER_LOADS = 8;

export interface MigratableBookCover {
  id: string;
  coverUrl?: string;
}

@Injectable({
  providedIn: 'root',
})
export class CoverBlobService {
  private readonly storage = inject(StorageAdapterService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly objectUrlCache = new Map<string, string>();
  private readonly coverSignals = new Map<string, WritableSignal<string>>();
  private readonly inflightLoads = new Map<string, Promise<string>>();
  private readonly activeRefCounts = new Map<string, number>();
  private activeLoadCount = 0;
  private readonly pendingLoadQueue: Array<() => void> = [];

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.revokeAll();
    });
  }

  async canStoreBlobs(): Promise<boolean> {
    if (
      typeof this.storage.isUsingIndexedDb !== 'function' ||
      typeof this.storage.putManyBookCovers !== 'function'
    ) {
      return false;
    }
    return this.storage.isUsingIndexedDb();
  }

  /**
   * Returns a reactive Signal for a book's cover URL.
   * For `idb-cover://<bookId>` references, lazily fetches the Blob from IndexedDB
   * and caches an `ObjectURL` until updated or revoked.
   */
  resolveCoverSignal(bookId: string, coverUrl?: string): Signal<string> {
    const targetBookId = extractIdbCoverBookId(coverUrl) ?? bookId;
    if (!isIdbCoverUrl(coverUrl)) {
      return signal(coverUrl?.trim() || '');
    }

    const entrySignal = this.getOrCreateSignal(targetBookId);
    if (!this.touchCachedObjectUrl(targetBookId)) {
      void this.getObjectUrl(targetBookId);
    }
    return entrySignal.asReadonly();
  }

  /**
   * Synchronous template/pipe helper: reads the reactive cover signal for `idb-cover://`
   * URLs (triggering lazy hydration on first read) or returns the trimmed URL directly.
   */
  getResolvedCover(coverUrl?: string, fallbackBookId?: string): string {
    const trimmed = coverUrl?.trim() ?? '';
    if (!trimmed) {
      return '';
    }
    if (!isIdbCoverUrl(trimmed)) {
      return trimmed;
    }
    const targetBookId = extractIdbCoverBookId(trimmed) ?? fallbackBookId;
    if (!targetBookId) {
      return '';
    }
    const entrySignal = this.getOrCreateSignal(targetBookId);
    if (!this.touchCachedObjectUrl(targetBookId) && !this.inflightLoads.has(targetBookId)) {
      queueMicrotask(() => {
        if (!this.objectUrlCache.has(targetBookId) && !this.inflightLoads.has(targetBookId)) {
          void this.getObjectUrl(targetBookId);
        }
      });
    }
    return entrySignal();
  }

  /**
   * Marks a cover as actively mounted in the DOM so it is protected from LRU eviction.
   */
  retainCover(bookId: string): void {
    const trimmed = bookId.trim();
    if (!trimmed) {
      return;
    }
    this.activeRefCounts.set(trimmed, (this.activeRefCounts.get(trimmed) ?? 0) + 1);
    this.touchCachedObjectUrl(trimmed);
  }

  /**
   * Releases an active DOM reference and immediately trims unretained ObjectURLs
   * back down to `MAX_OBJECT_URL_CACHE_ENTRIES`.
   */
  releaseCover(bookId: string): void {
    const trimmed = bookId.trim();
    if (!trimmed) {
      return;
    }
    const nextCount = (this.activeRefCounts.get(trimmed) ?? 0) - 1;
    if (nextCount > 0) {
      this.activeRefCounts.set(trimmed, nextCount);
      return;
    }
    this.activeRefCounts.delete(trimmed);
    this.evictUnretainedOverflow();
  }

  async getObjectUrl(bookId: string): Promise<string> {
    const cached = this.touchCachedObjectUrl(bookId);
    if (cached) {
      return cached;
    }

    const inflight = this.inflightLoads.get(bookId);
    if (inflight) {
      return inflight;
    }

    const loadPromise = this.fetchAndCacheObjectUrl(bookId).finally(() => {
      this.inflightLoads.delete(bookId);
    });
    this.inflightLoads.set(bookId, loadPromise);
    return loadPromise;
  }

  async saveCoverBlob(bookId: string, blob: Blob): Promise<string> {
    const mimeType = (blob.type || 'image/webp').toLowerCase();
    const record: BookCoverRecord = {
      bookId,
      blob,
      mimeType,
      sizeBytes: blob.size,
      updatedAt: new Date().toISOString(),
    };

    const persisted = await this.storage.putBookCover(record);
    if (!persisted) {
      throw new Error(`Failed to persist cover blob for book "${bookId}".`);
    }

    this.revokeCoverUrl(bookId);
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const objectUrl = URL.createObjectURL(blob);
      this.setCachedObjectUrl(bookId, objectUrl);
      this.getOrCreateSignal(bookId).set(objectUrl);
    }

    return buildIdbCoverUrl(bookId);
  }

  async offloadDataUrl(bookId: string, dataUrl: string): Promise<string> {
    if (!(await this.canStoreBlobs())) {
      return dataUrl;
    }
    const converted = dataUrlToCoverBlob(dataUrl);
    if (!converted) {
      return dataUrl;
    }
    return this.saveCoverBlob(bookId, converted.blob);
  }

  async offloadBooksInlineCovers<T extends MigratableBookCover>(
    books: readonly T[]
  ): Promise<{ books: T[]; offloadedCount: number }> {
    return offloadInlineCovers(
      books,
      () => this.canStoreBlobs(),
      (records) => this.storage.putManyBookCovers(records),
      (id) => this.revokeCoverUrl(id)
    );
  }

  /**
   * One-time idempotent migration that moves inline `data:image/*` cover strings
   * out of `books` into the IndexedDB `bookCovers` Blob store and updates `Book.coverUrl`
   * to `idb-cover://<bookId>`.
   */
  async migrateInlineBase64Covers<T extends MigratableBookCover>(
    books?: readonly T[]
  ): Promise<T[]> {
    return migrateInlineCovers(
      books,
      () => this.canStoreBlobs(),
      () => this.storage.getAll<T>('books'),
      (records) => this.storage.putManyBookCovers(records),
      (items) => this.storage.putMany('books', items),
      (id) => this.revokeCoverUrl(id)
    );
  }

  async exportCoverAsDataUrl(bookId: string): Promise<string | undefined> {
    return exportCoverDataUrl(this.storage, bookId);
  }

  async getCoverRecord(bookId: string): Promise<BookCoverRecord | null> {
    if (typeof this.storage.getBookCover !== 'function') {
      return null;
    }
    return this.storage.getBookCover(bookId);
  }

  async getAllCoverRecords(): Promise<BookCoverRecord[]> {
    if (typeof this.storage.getAllBookCovers !== 'function') {
      return [];
    }
    return this.storage.getAllBookCovers();
  }

  async getCoverStorageStats(): Promise<BookCoverStorageStats> {
    if (typeof this.storage.getBookCoversStats !== 'function') {
      return { count: 0, totalBytes: 0 };
    }
    return this.storage.getBookCoversStats();
  }

  async deleteCover(bookId: string): Promise<void> {
    this.revokeCoverUrl(bookId);
    if (typeof this.storage.deleteBookCover === 'function') {
      await this.storage.deleteBookCover(bookId);
    }
  }

  async deleteManyCovers(bookIds: string[]): Promise<void> {
    if (bookIds.length === 0) {
      return;
    }
    for (const bookId of bookIds) {
      this.revokeCoverUrl(bookId);
    }
    if (typeof this.storage.deleteManyBookCovers === 'function') {
      await this.storage.deleteManyBookCovers(bookIds);
    }
  }

  async clearAll(): Promise<void> {
    this.revokeAll();
    if (typeof this.storage.clearBookCovers === 'function') {
      await this.storage.clearBookCovers();
    }
  }

  async replaceAll(records: BookCoverRecord[]): Promise<boolean> {
    this.revokeAll();
    if (typeof this.storage.replaceBookCovers !== 'function') {
      return false;
    }
    return this.storage.replaceBookCovers(records);
  }

  revokeCoverUrl(bookId: string): void {
    const existing = this.objectUrlCache.get(bookId);
    if (existing) {
      if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(existing);
      }
      this.objectUrlCache.delete(bookId);
    }
    this.coverSignals.get(bookId)?.set('');
  }

  revokeAll(): void {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      for (const url of this.objectUrlCache.values()) {
        URL.revokeObjectURL(url);
      }
    }
    this.objectUrlCache.clear();
    this.activeRefCounts.clear();
    for (const sig of this.coverSignals.values()) {
      sig.set('');
    }
  }

  private getOrCreateSignal(bookId: string): WritableSignal<string> {
    let entrySignal = this.coverSignals.get(bookId);
    if (!entrySignal) {
      entrySignal = signal(this.objectUrlCache.get(bookId) ?? '');
      this.coverSignals.set(bookId, entrySignal);
    }
    return entrySignal;
  }

  private async fetchAndCacheObjectUrl(bookId: string): Promise<string> {
    if (typeof this.storage.getBookCover !== 'function') {
      return '';
    }

    await this.acquireLoadSlot();
    try {
      const alreadyCached = this.touchCachedObjectUrl(bookId);
      if (alreadyCached) {
        return alreadyCached;
      }

      const record = await this.storage.getBookCover(bookId);
      if (!record?.blob) {
        this.getOrCreateSignal(bookId).set('');
        return '';
      }

      if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        return '';
      }

      const objectUrl = URL.createObjectURL(record.blob);
      this.setCachedObjectUrl(bookId, objectUrl);
      this.getOrCreateSignal(bookId).set(objectUrl);
      return objectUrl;
    } finally {
      this.releaseLoadSlot();
    }
  }

  private touchCachedObjectUrl(bookId: string): string | undefined {
    const cached = this.objectUrlCache.get(bookId);
    if (cached === undefined) {
      return undefined;
    }
    this.objectUrlCache.delete(bookId);
    this.objectUrlCache.set(bookId, cached);
    return cached;
  }

  private setCachedObjectUrl(bookId: string, objectUrl: string): void {
    const existing = this.objectUrlCache.get(bookId);
    if (existing && existing !== objectUrl) {
      this.safeRevokeObjectUrl(existing);
    }
    this.objectUrlCache.delete(bookId);
    this.objectUrlCache.set(bookId, objectUrl);
    this.evictUnretainedOverflow();
  }

  private evictUnretainedOverflow(): void {
    if (this.objectUrlCache.size <= MAX_OBJECT_URL_CACHE_ENTRIES) {
      return;
    }

    for (const [key, url] of this.objectUrlCache.entries()) {
      if ((this.activeRefCounts.get(key) ?? 0) > 0) {
        continue;
      }
      this.objectUrlCache.delete(key);
      this.safeRevokeObjectUrl(url);
      this.coverSignals.get(key)?.set('');
      if (this.objectUrlCache.size <= MAX_OBJECT_URL_CACHE_ENTRIES) {
        break;
      }
    }
  }

  private safeRevokeObjectUrl(url: string): void {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  }

  private acquireLoadSlot(): Promise<void> {
    if (this.activeLoadCount < MAX_CONCURRENT_COVER_LOADS) {
      this.activeLoadCount += 1;
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.pendingLoadQueue.push(resolve);
    });
  }

  private releaseLoadSlot(): void {
    const next = this.pendingLoadQueue.pop();
    if (next) {
      next();
    } else if (this.activeLoadCount > 0) {
      this.activeLoadCount -= 1;
    }
  }
}
