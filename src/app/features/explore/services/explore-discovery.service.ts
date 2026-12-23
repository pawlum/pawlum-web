import { Injectable, computed, inject, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import type { ExploreRefreshFrequency } from '@core/models/app-preferences.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import type {
  ExploreAuthorWorksResult,
  ExploreBookItem,
  ExploreFeedResult,
  ExploreLanguageScope,
  ExploreResolvedLanguage,
  ExploreSectionKey,
} from '../models/explore.model';
import { isValidExploreFeedResult } from '../schemas/explore.schema';
import {
  fetchAuthorWorks,
  fetchNewReleases,
  fetchOpenLibraryTrending,
  resolveExploreLanguage,
} from '../utils/explore-providers.utils';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;
const MAX_SESSION_CACHE_ENTRIES = 24;

export interface ExploreLoadOptions {
  readonly scopeOverride?: ExploreLanguageScope;
  readonly genre?: string;
  readonly forceRefresh?: boolean;
  readonly limit?: number;
  readonly signal?: AbortSignal;
}

export function getExploreTtlMs(frequency: ExploreRefreshFrequency): number {
  switch (frequency) {
    case 'daily':
      return DAY_MS;
    case 'weekly':
      return WEEK_MS;
    case 'manual':
      return WEEK_MS;
    case 'off':
      return 0;
  }
}

export function buildExploreCacheKey(section: ExploreSectionKey, genre?: string): string {
  const normalizedGenre = genre?.trim().toLowerCase().replace(/\s+/g, '-') || 'all';
  return `${section}:${normalizedGenre}`;
}

function buildExploreSessionCacheKey(
  section: ExploreSectionKey,
  language: ExploreResolvedLanguage,
  genre?: string
): string {
  const normalizedGenre = genre?.trim().toLowerCase().replace(/\s+/g, '-') || 'all';
  return `${section}:${language}:${normalizedGenre}`;
}

@Injectable({ providedIn: 'root' })
export class ExploreDiscoveryService {
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly i18n = inject(I18nService);
  private readonly metadataCache = inject(MetadataCacheService);
  private readonly sessionCache = new Map<string, ExploreFeedResult>();
  private trendingAbortController: AbortController | null = null;
  private trendingRequestToken = 0;
  private newReleasesAbortController: AbortController | null = null;
  private newReleasesRequestToken = 0;

  private readonly _trendingItems = signal<readonly ExploreBookItem[]>([]);
  private readonly _newReleasesItems = signal<readonly ExploreBookItem[]>([]);
  private readonly _isLoadingTrending = signal(false);
  private readonly _isLoadingNewReleases = signal(false);
  private readonly _lastUpdatedAt = signal<number | null>(null);
  private readonly _lastError = signal<string | null>(null);
  private readonly _trendingOrigin = signal<ExploreFeedResult['origin']>('empty');
  private readonly _newReleasesOrigin = signal<ExploreFeedResult['origin']>('empty');

  readonly trendingItems = this._trendingItems.asReadonly();
  readonly newReleasesItems = this._newReleasesItems.asReadonly();
  readonly isLoadingTrending = this._isLoadingTrending.asReadonly();
  readonly isLoadingNewReleases = this._isLoadingNewReleases.asReadonly();
  readonly lastUpdatedAt = this._lastUpdatedAt.asReadonly();
  readonly lastError = this._lastError.asReadonly();
  readonly trendingOrigin = this._trendingOrigin.asReadonly();
  readonly newReleasesOrigin = this._newReleasesOrigin.asReadonly();

  readonly isOffline = computed(() => this.appPreferences.offlineMode());
  readonly refreshFrequency = computed(() => this.appPreferences.exploreRefreshFrequency());
  readonly effectiveLanguage = computed<ExploreResolvedLanguage>(() =>
    resolveExploreLanguage(this.appPreferences.exploreLanguageScope(), this.i18n.locale())
  );

  async loadTrending(options: ExploreLoadOptions = {}): Promise<ExploreFeedResult> {
    const token = ++this.trendingRequestToken;
    this.trendingAbortController?.abort();
    this.trendingAbortController = null;

    const language = resolveExploreLanguage(
      options.scopeOverride ?? this.appPreferences.exploreLanguageScope(),
      this.i18n.locale()
    );
    const cacheKey = buildExploreCacheKey('trending', options.genre).replace(
      'trending:',
      'trending:v2:'
    );
    const sessionKey = buildExploreSessionCacheKey('trending', language, options.genre).replace(
      'trending:',
      'trending:v2:'
    );
    const frequency = this.appPreferences.exploreRefreshFrequency();
    const forceRefresh = options.forceRefresh === true;

    if (!forceRefresh) {
      const sessionEntry = this.getValidSessionEntry(sessionKey);
      if (sessionEntry) {
        const result: ExploreFeedResult = { ...sessionEntry, origin: 'cache' };
        this._trendingItems.set(result.items);
        this._trendingOrigin.set('cache');
        this._isLoadingTrending.set(false);
        this.updateLastUpdatedAt(result.fetchedAt);
        return result;
      }
    }

    const cached = await this.metadataCache.getEntry<ExploreFeedResult>(
      'explore',
      cacheKey,
      language,
      isValidExploreFeedResult
    );

    if (token !== this.trendingRequestToken) {
      return this.emptyFeed('trending', language, options.genre);
    }

    if (cached && !forceRefresh) {
      const result: ExploreFeedResult = {
        ...cached.payload,
        origin: 'cache',
      };
      this.setSessionEntry(sessionKey, result);
      this._trendingItems.set(result.items);
      this._trendingOrigin.set('cache');
      this._isLoadingTrending.set(false);
      this.updateLastUpdatedAt(result.fetchedAt);
      return result;
    }

    if (this.shouldSkipNetwork(frequency, forceRefresh)) {
      if (cached) {
        const result: ExploreFeedResult = { ...cached.payload, origin: 'cache' };
        this.setSessionEntry(sessionKey, result);
        this._trendingItems.set(result.items);
        this._trendingOrigin.set('cache');
        this._isLoadingTrending.set(false);
        this.updateLastUpdatedAt(result.fetchedAt);
        return result;
      }
      const empty = this.emptyFeed('trending', language, options.genre);
      this._trendingItems.set([]);
      this._trendingOrigin.set('empty');
      this._isLoadingTrending.set(false);
      return empty;
    }

    const { controller, cleanup } = this.createLinkedAbortController(options.signal);
    this.trendingAbortController = controller;
    this._trendingItems.set([]);
    this._trendingOrigin.set('empty');
    this._lastError.set(null);
    this._isLoadingTrending.set(true);
    try {
      const items = await fetchOpenLibraryTrending({
        language,
        genre: options.genre,
        limit: options.limit ?? 50,
        signal: controller.signal,
      });
      if (token !== this.trendingRequestToken) {
        return this.emptyFeed('trending', language, options.genre);
      }
      const now = Date.now();
      const ttlMs = getExploreTtlMs(frequency) || DAY_MS;
      const result: ExploreFeedResult = {
        section: 'trending',
        language,
        ...(options.genre?.trim() ? { genre: options.genre.trim() } : {}),
        items,
        fetchedAt: now,
        expiresAt: now + ttlMs,
        origin: 'network',
      };
      if (items.length > 0) {
        await this.metadataCache.set('explore', cacheKey, result, language, ttlMs);
        this.setSessionEntry(sessionKey, result);
      }
      if (token !== this.trendingRequestToken) {
        return this.emptyFeed('trending', language, options.genre);
      }
      this._trendingItems.set(items);
      this._trendingOrigin.set('network');
      this.updateLastUpdatedAt(now);
      return result;
    } catch (error) {
      if (token !== this.trendingRequestToken || this.isAbortError(error, controller.signal)) {
        return this.emptyFeed('trending', language, options.genre);
      }
      this._lastError.set(error instanceof Error ? error.message : 'Trending fetch failed');
      if (cached) {
        const fallback: ExploreFeedResult = { ...cached.payload, origin: 'cache' };
        this.setSessionEntry(sessionKey, fallback);
        this._trendingItems.set(fallback.items);
        this._trendingOrigin.set('cache');
        this.updateLastUpdatedAt(fallback.fetchedAt);
        return fallback;
      }
      return this.emptyFeed('trending', language, options.genre);
    } finally {
      cleanup();
      if (token === this.trendingRequestToken) {
        this.trendingAbortController = null;
        this._isLoadingTrending.set(false);
      }
    }
  }

  async loadNewReleases(options: ExploreLoadOptions = {}): Promise<ExploreFeedResult> {
    const token = ++this.newReleasesRequestToken;
    this.newReleasesAbortController?.abort();
    this.newReleasesAbortController = null;

    const language = resolveExploreLanguage(
      options.scopeOverride ?? this.appPreferences.exploreLanguageScope(),
      this.i18n.locale()
    );
    const cacheKey = buildExploreCacheKey('new-releases', options.genre);
    const sessionKey = buildExploreSessionCacheKey('new-releases', language, options.genre);
    const frequency = this.appPreferences.exploreRefreshFrequency();
    const forceRefresh = options.forceRefresh === true;

    if (!forceRefresh) {
      const sessionEntry = this.getValidSessionEntry(sessionKey);
      if (sessionEntry) {
        const result: ExploreFeedResult = { ...sessionEntry, origin: 'cache' };
        this._newReleasesItems.set(result.items);
        this._newReleasesOrigin.set('cache');
        this._isLoadingNewReleases.set(false);
        this.updateLastUpdatedAt(result.fetchedAt);
        return result;
      }
    }

    const cached = await this.metadataCache.getEntry<ExploreFeedResult>(
      'explore',
      cacheKey,
      language,
      isValidExploreFeedResult
    );

    if (token !== this.newReleasesRequestToken) {
      return this.emptyFeed('new-releases', language, options.genre);
    }

    if (cached && !forceRefresh) {
      const result: ExploreFeedResult = {
        ...cached.payload,
        origin: 'cache',
      };
      this.setSessionEntry(sessionKey, result);
      this._newReleasesItems.set(result.items);
      this._newReleasesOrigin.set('cache');
      this._isLoadingNewReleases.set(false);
      this.updateLastUpdatedAt(result.fetchedAt);
      return result;
    }

    if (this.shouldSkipNetwork(frequency, forceRefresh)) {
      if (cached) {
        const result: ExploreFeedResult = { ...cached.payload, origin: 'cache' };
        this.setSessionEntry(sessionKey, result);
        this._newReleasesItems.set(result.items);
        this._newReleasesOrigin.set('cache');
        this._isLoadingNewReleases.set(false);
        this.updateLastUpdatedAt(result.fetchedAt);
        return result;
      }
      const empty = this.emptyFeed('new-releases', language, options.genre);
      this._newReleasesItems.set([]);
      this._newReleasesOrigin.set('empty');
      this._isLoadingNewReleases.set(false);
      return empty;
    }

    const { controller, cleanup } = this.createLinkedAbortController(options.signal);
    this.newReleasesAbortController = controller;
    this._newReleasesItems.set([]);
    this._newReleasesOrigin.set('empty');
    this._lastError.set(null);
    this._isLoadingNewReleases.set(true);
    try {
      const items = await fetchNewReleases({
        language,
        genre: options.genre,
        limit: options.limit ?? 30,
        signal: controller.signal,
      });
      if (token !== this.newReleasesRequestToken) {
        return this.emptyFeed('new-releases', language, options.genre);
      }
      const now = Date.now();
      const ttlMs = getExploreTtlMs(frequency) || DAY_MS;
      const result: ExploreFeedResult = {
        section: 'new-releases',
        language,
        ...(options.genre?.trim() ? { genre: options.genre.trim() } : {}),
        items,
        fetchedAt: now,
        expiresAt: now + ttlMs,
        origin: 'network',
      };
      if (items.length > 0) {
        await this.metadataCache.set('explore', cacheKey, result, language, ttlMs);
        this.setSessionEntry(sessionKey, result);
      }
      if (token !== this.newReleasesRequestToken) {
        return this.emptyFeed('new-releases', language, options.genre);
      }
      this._newReleasesItems.set(items);
      this._newReleasesOrigin.set('network');
      this.updateLastUpdatedAt(now);
      return result;
    } catch (error) {
      if (token !== this.newReleasesRequestToken || this.isAbortError(error, controller.signal)) {
        return this.emptyFeed('new-releases', language, options.genre);
      }
      this._lastError.set(error instanceof Error ? error.message : 'New releases fetch failed');
      if (cached) {
        const fallback: ExploreFeedResult = { ...cached.payload, origin: 'cache' };
        this.setSessionEntry(sessionKey, fallback);
        this._newReleasesItems.set(fallback.items);
        this._newReleasesOrigin.set('cache');
        this.updateLastUpdatedAt(fallback.fetchedAt);
        return fallback;
      }
      return this.emptyFeed('new-releases', language, options.genre);
    } finally {
      cleanup();
      if (token === this.newReleasesRequestToken) {
        this.newReleasesAbortController = null;
        this._isLoadingNewReleases.set(false);
      }
    }
  }

  async searchAuthorWorks(
    authorName: string,
    options: ExploreLoadOptions = {}
  ): Promise<ExploreAuthorWorksResult | null> {
    if (this.appPreferences.offlineMode()) {
      return null;
    }
    const language = resolveExploreLanguage(
      options.scopeOverride ?? this.appPreferences.exploreLanguageScope(),
      this.i18n.locale()
    );
    return fetchAuthorWorks(authorName, {
      language,
      limit: options.limit ?? 30,
      signal: options.signal,
    });
  }

  async refreshAll(options: Omit<ExploreLoadOptions, 'forceRefresh'> = {}): Promise<void> {
    await Promise.all([
      this.loadTrending({ ...options, forceRefresh: true }),
      this.loadNewReleases({ ...options, forceRefresh: true }),
    ]);
  }

  clearSessionCache(): void {
    this.trendingRequestToken += 1;
    this.newReleasesRequestToken += 1;
    this.trendingAbortController?.abort();
    this.newReleasesAbortController?.abort();
    this.trendingAbortController = null;
    this.newReleasesAbortController = null;
    this.sessionCache.clear();
    this._trendingItems.set([]);
    this._newReleasesItems.set([]);
    this._trendingOrigin.set('empty');
    this._newReleasesOrigin.set('empty');
    this._isLoadingTrending.set(false);
    this._isLoadingNewReleases.set(false);
    this._lastUpdatedAt.set(null);
  }

  async clearExploreCache(): Promise<number> {
    const removed = await this.metadataCache.clearExploreCache();
    this.clearSessionCache();
    return removed;
  }

  private getValidSessionEntry(key: string): ExploreFeedResult | null {
    const entry = this.sessionCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt > 0 && Date.now() > entry.expiresAt) {
      this.sessionCache.delete(key);
      return null;
    }
    return entry;
  }

  private setSessionEntry(key: string, result: ExploreFeedResult): void {
    if (this.sessionCache.has(key)) {
      this.sessionCache.delete(key);
    } else if (this.sessionCache.size >= MAX_SESSION_CACHE_ENTRIES) {
      const oldestKey = this.sessionCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.sessionCache.delete(oldestKey);
      }
    }
    this.sessionCache.set(key, result);
  }

  private shouldSkipNetwork(frequency: ExploreRefreshFrequency, forceRefresh: boolean): boolean {
    if (this.appPreferences.offlineMode()) {
      return true;
    }
    if (frequency === 'off') {
      return true;
    }
    if (frequency === 'manual' && !forceRefresh) {
      return true;
    }
    return false;
  }

  private emptyFeed(
    section: ExploreSectionKey,
    language: ExploreResolvedLanguage,
    genre?: string
  ): ExploreFeedResult {
    return {
      section,
      language,
      ...(genre?.trim() ? { genre: genre.trim() } : {}),
      items: [],
      fetchedAt: 0,
      expiresAt: 0,
      origin: 'empty',
    };
  }

  private createLinkedAbortController(externalSignal?: AbortSignal): {
    controller: AbortController;
    cleanup: () => void;
  } {
    const controller = new AbortController();
    if (!externalSignal) {
      return { controller, cleanup: () => undefined };
    }
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
      return { controller, cleanup: () => undefined };
    }
    const onAbort = (): void => {
      controller.abort(externalSignal.reason);
    };
    externalSignal.addEventListener('abort', onAbort, { once: true });
    return {
      controller,
      cleanup: () => externalSignal.removeEventListener('abort', onAbort),
    };
  }

  private isAbortError(error: unknown, signal: AbortSignal): boolean {
    return signal.aborted || (error instanceof Error && error.name === 'AbortError');
  }

  private updateLastUpdatedAt(timestamp: number): void {
    if (timestamp <= 0) return;
    const current = this._lastUpdatedAt();
    if (current === null || timestamp > current) {
      this._lastUpdatedAt.set(timestamp);
    }
  }
}
