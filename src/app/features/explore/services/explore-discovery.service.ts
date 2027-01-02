import { Injectable, computed, inject, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import type {
  ExploreAuthorWorksResult,
  ExploreBookItem,
  ExploreFeedResult,
  ExploreLanguageScope,
  ExploreResolvedLanguage,
} from '../models/explore.model';
import { isValidExploreFeedResult } from '../schemas/explore.schema';
import {
  fetchAuthorWorks,
  fetchNewReleases,
  resolveExploreLanguage,
} from '../utils/explore-providers.utils';
import {
  buildExploreCacheKey,
  buildExploreSessionCacheKey,
  createLinkedAbortController,
  emptyFeed,
  getExploreTtlMs,
  getValidSessionEntry,
  isAbortError,
  setSessionEntry,
  shouldSkipNetwork,
} from './explore-discovery-cache.utils';
import { ExploreTrendingController } from './explore-trending.controller';
export { buildExploreCacheKey, getExploreTtlMs } from './explore-discovery-cache.utils';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ExploreLoadOptions {
  readonly scopeOverride?: ExploreLanguageScope;
  readonly genre?: string;
  readonly forceRefresh?: boolean;
  readonly limit?: number;
  readonly signal?: AbortSignal;
}

@Injectable({ providedIn: 'root' })
export class ExploreDiscoveryService {
  private readonly trendingController = new ExploreTrendingController(this);
  public readonly appPreferences = inject(AppPreferencesService);
  public readonly i18n = inject(I18nService);
  public readonly metadataCache = inject(MetadataCacheService);
  public readonly sessionCache = new Map<string, ExploreFeedResult>();
  public trendingAbortController: AbortController | null = null;
  public trendingRequestToken = 0;
  private newReleasesAbortController: AbortController | null = null;
  private newReleasesRequestToken = 0;

  public readonly _trendingItems = signal<readonly ExploreBookItem[]>([]);
  private readonly _newReleasesItems = signal<readonly ExploreBookItem[]>([]);
  public readonly _isLoadingTrending = signal(false);
  private readonly _isLoadingNewReleases = signal(false);
  private readonly _lastUpdatedAt = signal<number | null>(null);
  public readonly _lastError = signal<string | null>(null);
  public readonly _trendingOrigin = signal<ExploreFeedResult['origin']>('empty');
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
    return this.trendingController.loadTrending(options);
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
      const sessionEntry = getValidSessionEntry(this.sessionCache, sessionKey);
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
      return emptyFeed('new-releases', language, options.genre);
    }

    if (cached && !forceRefresh) {
      const result: ExploreFeedResult = {
        ...cached.payload,
        origin: 'cache',
      };
      setSessionEntry(this.sessionCache, sessionKey, result);
      this._newReleasesItems.set(result.items);
      this._newReleasesOrigin.set('cache');
      this._isLoadingNewReleases.set(false);
      this.updateLastUpdatedAt(result.fetchedAt);
      return result;
    }

    if (shouldSkipNetwork(this.appPreferences.offlineMode(), frequency, forceRefresh)) {
      if (cached) {
        const result: ExploreFeedResult = { ...cached.payload, origin: 'cache' };
        setSessionEntry(this.sessionCache, sessionKey, result);
        this._newReleasesItems.set(result.items);
        this._newReleasesOrigin.set('cache');
        this._isLoadingNewReleases.set(false);
        this.updateLastUpdatedAt(result.fetchedAt);
        return result;
      }
      const empty = emptyFeed('new-releases', language, options.genre);
      this._newReleasesItems.set([]);
      this._newReleasesOrigin.set('empty');
      this._isLoadingNewReleases.set(false);
      return empty;
    }

    const { controller, cleanup } = createLinkedAbortController(options.signal);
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
        return emptyFeed('new-releases', language, options.genre);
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
        setSessionEntry(this.sessionCache, sessionKey, result);
      }
      if (token !== this.newReleasesRequestToken) {
        return emptyFeed('new-releases', language, options.genre);
      }
      this._newReleasesItems.set(items);
      this._newReleasesOrigin.set('network');
      this.updateLastUpdatedAt(now);
      return result;
    } catch (error) {
      if (token !== this.newReleasesRequestToken || isAbortError(error, controller.signal)) {
        return emptyFeed('new-releases', language, options.genre);
      }
      this._lastError.set(error instanceof Error ? error.message : 'New releases fetch failed');
      if (cached) {
        const fallback: ExploreFeedResult = { ...cached.payload, origin: 'cache' };
        setSessionEntry(this.sessionCache, sessionKey, fallback);
        this._newReleasesItems.set(fallback.items);
        this._newReleasesOrigin.set('cache');
        this.updateLastUpdatedAt(fallback.fetchedAt);
        return fallback;
      }
      return emptyFeed('new-releases', language, options.genre);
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

  public updateLastUpdatedAt(timestamp: number): void {
    if (timestamp <= 0) return;
    const current = this._lastUpdatedAt();
    if (current === null || timestamp > current) {
      this._lastUpdatedAt.set(timestamp);
    }
  }
}
