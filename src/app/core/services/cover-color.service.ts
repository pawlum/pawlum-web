import {
  DestroyRef,
  Injectable,
  PLATFORM_ID,
  WritableSignal,
  effect,
  inject,
  signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { AppPreferencesService } from './app-preferences.service';
import { CoverBlobService } from './cover-blob.service';
import { ScrollActivityService } from './scroll-activity.service';
import {
  buildCoverTintCacheKey,
  clearPersistedCoverTints,
  getFallbackTint,
  hydrateCoverTintCache,
  loadCoverImage,
  persistCoverTintCache,
  pruneOrphanCoverTints,
  sampleCoverImage,
} from '../utils/cover-color-sampling.utils';
import { extractIdbCoverBookId, isIdbCoverUrl } from '../utils/cover-blob.utils';

export interface CoverTintBookInput {
  id: string;
  title: string;
  author?: string;
  coverUrl?: string;
}

export type CoverTintPriority = 'high' | 'normal';

interface ExtractionJob {
  cacheKey: string;
  coverUrl: string;
  fallback: string;
}

const MAX_PERSISTED_ENTRIES = 500;
const MAX_CONCURRENT_EXTRACTIONS = 2;
const PERSIST_DEBOUNCE_MS = 500;
const CANVAS_SAMPLE_SIZE = 16;

/**
 * Extracts and caches a muted dominant hue from book cover images using a tiny
 * 16x16 offscreen canvas, with an O(1) deterministic title+author editorial fallback.
 */
@Injectable({ providedIn: 'root' })
export class CoverColorService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly preferences = inject(AppPreferencesService);
  private readonly coverBlob = inject(CoverBlobService);
  private readonly scrollActivity = inject(ScrollActivityService);
  private readonly cache = new Map<string, string>();
  private readonly entrySignals = new Map<string, WritableSignal<string>>();
  private readonly pendingKeys = new Set<string>();
  private readonly resolvedKeys = new Set<string>();
  private readonly queue: ExtractionJob[] = [];
  private readonly activeExtractions = new Set<ExtractionJob>();
  private readonly readyExtractions = new Map<ExtractionJob, HTMLImageElement | null>();
  private idleHandle: number | ReturnType<typeof setTimeout> | null = null;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private persistIdleHandle: number | null = null;
  private persistDeferred = false;
  private sampleCanvas: HTMLCanvasElement | null = null;

  constructor() {
    hydrateCoverTintCache(this.isBrowser, this.cache, this.resolvedKeys);
    effect(() => {
      if (!this.scrollActivity.isScrolling()) {
        this.scheduleDrain();
        if (this.persistDeferred) {
          this.schedulePersist();
        }
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.cancelScheduledDrain();
      this.cancelScheduledPersist();
      this.queue.length = 0;
      this.activeExtractions.clear();
      this.readyExtractions.clear();
    });
  }

  /**
   * Returns a CSS color string suitable for `--book-tint`, or `null` when adaptive
   * cover tints are disabled in user preferences (preserving the underlying cache).
   * Reads reactively from a per-key signal (O(1) isolation) and queues
   * bounded idle 16x16 canvas extraction when an uncached `coverUrl` is provided.
   */
  getTint(book: CoverTintBookInput, priority: CoverTintPriority = 'normal'): string | null {
    if (!this.preferences.adaptiveCoverTint()) {
      return null;
    }

    const cacheKey = buildCoverTintCacheKey(book);
    const fallback = this.getFallbackTint(book.title, book.author);

    let entrySignal = this.entrySignals.get(cacheKey);
    if (!entrySignal) {
      if (this.entrySignals.size >= MAX_PERSISTED_ENTRIES) {
        this.evictOldestSignalEntry();
      }
      const initial = this.cache.get(cacheKey) ?? fallback;
      entrySignal = signal(initial);
      this.entrySignals.set(cacheKey, entrySignal);
    }

    if (this.isBrowser && book.coverUrl && !this.resolvedKeys.has(cacheKey)) {
      const coverUrl = book.coverUrl;
      queueMicrotask(() => {
        if (this.resolvedKeys.has(cacheKey)) {
          return;
        }
        if (!this.pendingKeys.has(cacheKey)) {
          this.enqueueExtraction({ cacheKey, coverUrl, fallback }, priority);
        } else if (priority === 'high') {
          this.promoteQueuedJob(cacheKey);
        }
      });
    }

    return entrySignal();
  }

  /**
   * Computes an instant O(1) deterministic muted editorial color from title and author.
   */
  getFallbackTint(title: string, author = ''): string {
    return getFallbackTint(title, author);
  }

  /**
   * Evicts all cached tint entries and pending extraction jobs for a specific book.
   */
  evictBook(bookId: string): void {
    const prefix = `${bookId}:`;
    let removedFromCache = false;

    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
        removedFromCache = true;
      }
    }
    for (const key of this.entrySignals.keys()) {
      if (key.startsWith(prefix)) {
        this.entrySignals.delete(key);
      }
    }
    for (const key of this.resolvedKeys) {
      if (key.startsWith(prefix)) {
        this.resolvedKeys.delete(key);
      }
    }
    for (const key of this.pendingKeys) {
      if (key.startsWith(prefix)) {
        this.pendingKeys.delete(key);
      }
    }
    for (let i = this.queue.length - 1; i >= 0; i -= 1) {
      if (this.queue[i].cacheKey.startsWith(prefix)) {
        this.queue.splice(i, 1);
      }
    }

    if (removedFromCache) {
      this.schedulePersist();
    }
  }

  /**
   * Clears in-memory and persisted tint caches (primarily for testing or reset).
   */
  clearCache(): void {
    this.cancelScheduledPersist();
    this.persistDeferred = false;
    this.cancelScheduledDrain();
    this.queue.length = 0;
    this.activeExtractions.clear();
    this.readyExtractions.clear();
    this.cache.clear();
    this.entrySignals.clear();
    this.pendingKeys.clear();
    this.resolvedKeys.clear();
    this.sampleCanvas = null;

    clearPersistedCoverTints(this.isBrowser);
  }

  private enqueueExtraction(job: ExtractionJob, priority: CoverTintPriority): void {
    this.pendingKeys.add(job.cacheKey);
    if (priority === 'high') {
      this.queue.unshift(job);
    } else {
      this.queue.push(job);
    }
    this.scheduleDrain();
  }

  private promoteQueuedJob(cacheKey: string): void {
    const index = this.queue.findIndex((job) => job.cacheKey === cacheKey);
    if (index > 0) {
      const [job] = this.queue.splice(index, 1);
      this.queue.unshift(job);
    }
  }

  private scheduleDrain(): void {
    if (
      this.idleHandle !== null ||
      this.scrollActivity.isScrolling() ||
      (this.readyExtractions.size === 0 &&
        (this.queue.length === 0 || this.activeExtractions.size >= MAX_CONCURRENT_EXTRACTIONS))
    ) {
      return;
    }

    if (typeof requestIdleCallback === 'function') {
      this.idleHandle = requestIdleCallback(
        () => {
          this.idleHandle = null;
          this.drainQueue();
        },
        { timeout: 1500 }
      );
    } else {
      this.idleHandle = setTimeout(() => {
        this.idleHandle = null;
        this.drainQueue();
      }, 0);
    }
  }

  private cancelScheduledDrain(): void {
    if (this.idleHandle === null) return;
    if (typeof cancelIdleCallback === 'function' && typeof this.idleHandle === 'number') {
      cancelIdleCallback(this.idleHandle);
    } else {
      clearTimeout(this.idleHandle);
    }
    this.idleHandle = null;
  }

  private drainQueue(): void {
    if (this.scrollActivity.isScrolling()) {
      return;
    }
    for (const [job, image] of this.readyExtractions) {
      this.finishExtraction(job, image);
    }
    this.readyExtractions.clear();
    while (this.activeExtractions.size < MAX_CONCURRENT_EXTRACTIONS && this.queue.length > 0) {
      const job = this.queue.shift()!;
      this.activeExtractions.add(job);
      void this.prepareExtraction(job);
    }
  }

  private async prepareExtraction(job: ExtractionJob): Promise<void> {
    let image: HTMLImageElement | null = null;
    try {
      let targetUrl = job.coverUrl;
      if (isIdbCoverUrl(targetUrl)) {
        const targetBookId = extractIdbCoverBookId(targetUrl);
        targetUrl = targetBookId ? await this.coverBlob.getObjectUrl(targetBookId) : '';
      }
      if (targetUrl && this.activeExtractions.has(job)) {
        image = await loadCoverImage(targetUrl, this.isBrowser, this.preferences.offlineMode());
      }
    } catch {
      // Unavailable covers keep the fallback tint.
    }
    if (!this.activeExtractions.has(job)) {
      return;
    }
    if (this.scrollActivity.isScrolling()) {
      this.readyExtractions.set(job, image);
      return;
    }
    this.finishExtraction(job, image);
    this.scheduleDrain();
  }

  private finishExtraction(job: ExtractionJob, image: HTMLImageElement | null): void {
    const color = image ? sampleCoverImage(image, this.getSampleCanvas()) : null;
    this.setCacheEntry(job.cacheKey, color ?? job.fallback);
    this.pendingKeys.delete(job.cacheKey);
    this.activeExtractions.delete(job);
  }

  private getSampleCanvas(): HTMLCanvasElement | null {
    if (!this.sampleCanvas && typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = CANVAS_SAMPLE_SIZE;
      canvas.height = CANVAS_SAMPLE_SIZE;
      this.sampleCanvas = canvas;
    }
    return this.sampleCanvas;
  }

  private setCacheEntry(key: string, color: string): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    }
    this.cache.set(key, color);
    this.resolvedKeys.add(key);

    while (this.cache.size > MAX_PERSISTED_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.cache.delete(oldestKey);
      this.entrySignals.delete(oldestKey);
      this.resolvedKeys.delete(oldestKey);
    }

    const existingSignal = this.entrySignals.get(key);
    if (existingSignal) {
      existingSignal.set(color);
    } else {
      this.entrySignals.set(key, signal(color));
    }

    this.schedulePersist();
  }

  private evictOldestSignalEntry(): void {
    for (const key of this.entrySignals.keys()) {
      if (!this.pendingKeys.has(key)) {
        this.entrySignals.delete(key);
        this.cache.delete(key);
        this.resolvedKeys.delete(key);
        return;
      }
    }
  }

  private schedulePersist(): void {
    if (!this.isBrowser) return;
    this.persistDeferred = false;
    this.cancelScheduledPersist();
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      if (typeof requestIdleCallback === 'function') {
        this.persistIdleHandle = requestIdleCallback(() => {
          this.persistIdleHandle = null;
          this.persistToStorage();
        });
      } else {
        this.persistToStorage();
      }
    }, PERSIST_DEBOUNCE_MS);
  }

  private cancelScheduledPersist(): void {
    if (this.persistTimer !== null) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    if (this.persistIdleHandle !== null && typeof cancelIdleCallback === 'function') {
      cancelIdleCallback(this.persistIdleHandle);
      this.persistIdleHandle = null;
    }
  }

  getCachedKeys(): string[] {
    return Array.from(this.cache.keys());
  }

  pruneOrphanKeys(validBookIds: ReadonlySet<string>): number {
    const removedCount = pruneOrphanCoverTints(
      validBookIds,
      this.cache,
      this.entrySignals,
      this.resolvedKeys
    );
    if (removedCount > 0) {
      this.persistToStorage();
    }
    return removedCount;
  }

  private persistToStorage(): void {
    if (!this.isBrowser) return;
    if (this.scrollActivity.isScrolling()) {
      this.persistDeferred = true;
      return;
    }
    this.persistDeferred = false;
    persistCoverTintCache(this.cache);
  }
}
