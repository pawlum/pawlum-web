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
import '../zod-config';
import * as z from 'zod';
import { AppPreferencesService } from './app-preferences.service';
import { CoverBlobService } from './cover-blob.service';
import { ScrollActivityService } from './scroll-activity.service';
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

const COVER_TINT_STORAGE_KEY = 'bookstack_cover_tints_v1';
const MAX_PERSISTED_ENTRIES = 500;
const MAX_CONCURRENT_EXTRACTIONS = 2;
const EXTRACTION_TIMEOUT_MS = 5_000;
const PERSIST_DEBOUNCE_MS = 500;
const CANVAS_SAMPLE_SIZE = 16;

const CoverTintCacheSchema = z.array(z.tuple([z.string(), z.string()]));

/**
 * Curated muted editorial hues used as O(1) deterministic fallbacks
 * when a book has no cover image or pixel extraction is blocked.
 */
const EDITORIAL_FALLBACK_PALETTE: readonly string[] = [
  '#8c5a3c', // Warm Terracotta
  '#5b7065', // Editorial Sage
  '#4c5b7a', // Dusty Slate Indigo
  '#946b3b', // Ochre Bronze
  '#755269', // Muted Plum
  '#3f6b72', // Deep Teal
  '#6c6257', // Warm Umber
  '#4f6f52', // Forest Moss
  '#844c54', // Burgundy Rose
  '#556b82', // Nordic Blue
];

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
    this.hydrateFromStorage();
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

    const cacheKey = this.buildCacheKey(book);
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
    const seed = `${title.trim().toLowerCase()}|${author.trim().toLowerCase()}`;
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const index = (hash >>> 0) % EDITORIAL_FALLBACK_PALETTE.length;
    return EDITORIAL_FALLBACK_PALETTE[index];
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

    if (this.isBrowser) {
      try {
        localStorage.removeItem(COVER_TINT_STORAGE_KEY);
      } catch {
        // Ignore storage access errors in restricted environments.
      }
    }
  }

  private buildCacheKey(book: CoverTintBookInput): string {
    const cover = book.coverUrl?.trim() ?? '';
    if (!cover) {
      return `${book.id}:fallback`;
    }
    const signature = `${cover.length}:${cover.slice(0, 24)}:${cover.slice(-16)}`;
    return `${book.id}:${signature}`;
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
        image = await this.loadImage(targetUrl);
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
    const color = image ? this.sampleImage(image) : null;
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

  private loadImage(coverUrl: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
      if (!this.isBrowser || typeof Image === 'undefined') {
        resolve(null);
        return;
      }

      const trimmedUrl = coverUrl.trim();
      if (this.preferences.offlineMode() && /^https?:/i.test(trimmedUrl)) {
        resolve(null);
        return;
      }

      const img = new Image();
      if (!trimmedUrl.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      }

      let settled = false;
      const finish = (value: HTMLImageElement | null): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        img.onload = null;
        img.onerror = null;
        resolve(value);
      };

      const timeoutId = setTimeout(() => {
        img.src = '';
        finish(null);
      }, EXTRACTION_TIMEOUT_MS);

      img.onload = () => finish(img);
      img.onerror = () => finish(null);
      img.src = trimmedUrl;
    });
  }

  private sampleImage(image: HTMLImageElement): string | null {
    try {
      const ctx = this.getSampleCanvas()?.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        return null;
      }
      ctx.clearRect?.(0, 0, CANVAS_SAMPLE_SIZE, CANVAS_SAMPLE_SIZE);
      ctx.drawImage(image, 0, 0, CANVAS_SAMPLE_SIZE, CANVAS_SAMPLE_SIZE);
      const { data } = ctx.getImageData(0, 0, CANVAS_SAMPLE_SIZE, CANVAS_SAMPLE_SIZE);
      return this.computeMutedHexFromPixels(data);
    } catch {
      // CORS-tainted canvas or unsupported context falls back cleanly.
      return null;
    }
  }

  private computeMutedHexFromPixels(pixels: Uint8ClampedArray): string | null {
    let weightedR = 0;
    let weightedG = 0;
    let weightedB = 0;
    let totalWeight = 0;

    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      const a = pixels[i + 3];

      if (a < 128) continue;
      if (r > 240 && g > 240 && b > 240) continue;
      if (r < 18 && g < 18 && b < 18) continue;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const chroma = (max - min) / 255;
      const weight = 0.25 + chroma * 1.75;

      weightedR += r * weight;
      weightedG += g * weight;
      weightedB += b * weight;
      totalWeight += weight;
    }

    if (totalWeight <= 0) {
      return null;
    }

    const avgR = Math.round(weightedR / totalWeight);
    const avgG = Math.round(weightedG / totalWeight);
    const avgB = Math.round(weightedB / totalWeight);

    return this.normalizeToEditorialHex(avgR, avgG, avgB);
  }

  private normalizeToEditorialHex(r: number, g: number, b: number): string {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const delta = max - min;

    let h = 0;
    if (delta > 0) {
      if (max === rn) {
        h = ((gn - bn) / delta) % 6;
      } else if (max === gn) {
        h = (bn - rn) / delta + 2;
      } else {
        h = (rn - gn) / delta + 4;
      }
      h = Math.round(h * 60);
      if (h < 0) h += 360;
    }

    const l = (max + min) / 2;
    const rawS = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));

    // Clamp saturation and lightness so tints stay tasteful and editorial.
    const clampedS = rawS < 0.08 ? 0.14 : Math.min(0.56, Math.max(0.24, rawS));
    const clampedL = Math.min(0.54, Math.max(0.36, l));

    return this.hslToHex(h, clampedS, clampedL);
  }

  private hslToHex(h: number, s: number, l: number): string {
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;

    let rPrime = 0;
    let gPrime = 0;
    let bPrime = 0;

    if (h < 60) {
      rPrime = c;
      gPrime = x;
    } else if (h < 120) {
      rPrime = x;
      gPrime = c;
    } else if (h < 180) {
      gPrime = c;
      bPrime = x;
    } else if (h < 240) {
      gPrime = x;
      bPrime = c;
    } else if (h < 300) {
      rPrime = x;
      bPrime = c;
    } else {
      rPrime = c;
      bPrime = x;
    }

    const toHex = (value: number): string =>
      Math.round((value + m) * 255)
        .toString(16)
        .padStart(2, '0');

    return `#${toHex(rPrime)}${toHex(gPrime)}${toHex(bPrime)}`;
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

  private hydrateFromStorage(): void {
    if (!this.isBrowser) return;
    try {
      const raw = localStorage.getItem(COVER_TINT_STORAGE_KEY);
      if (!raw) return;
      const parsed = CoverTintCacheSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) return;

      for (const [key, value] of parsed.data.slice(-MAX_PERSISTED_ENTRIES)) {
        this.cache.set(key, value);
        this.resolvedKeys.add(key);
      }
    } catch {
      // Ignore malformed or inaccessible storage.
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
    let removedCount = 0;
    for (const key of Array.from(this.cache.keys())) {
      const separatorIdx = key.indexOf(':');
      const bookId = separatorIdx >= 0 ? key.slice(0, separatorIdx) : key;
      if (!validBookIds.has(bookId)) {
        this.cache.delete(key);
        this.entrySignals.delete(key);
        this.resolvedKeys.delete(key);
        removedCount++;
      }
    }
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
    try {
      const entries = Array.from(this.cache.entries()).slice(-MAX_PERSISTED_ENTRIES);
      localStorage.setItem(COVER_TINT_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Ignore QuotaExceededError or private mode errors.
    }
  }
}
