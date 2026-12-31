import type { ExploreFeedResult } from '../models/explore.model';
import { isValidExploreFeedResult } from '../schemas/explore.schema';
import { fetchOpenLibraryTrending, resolveExploreLanguage } from '../utils/explore-providers.utils';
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
export { buildExploreCacheKey, getExploreTtlMs } from './explore-discovery-cache.utils';

import type { ExploreDiscoveryService, ExploreLoadOptions } from './explore-discovery.service';

const DAY_MS = 24 * 60 * 60 * 1000;

export class ExploreTrendingController {
  constructor(private readonly owner: ExploreDiscoveryService) {}

  async loadTrending(options: ExploreLoadOptions = {}): Promise<ExploreFeedResult> {
    const token = ++this.owner.trendingRequestToken;
    this.owner.trendingAbortController?.abort();
    this.owner.trendingAbortController = null;

    const language = resolveExploreLanguage(
      options.scopeOverride ?? this.owner.appPreferences.exploreLanguageScope(),
      this.owner.i18n.locale()
    );
    const cacheKey = buildExploreCacheKey('trending', options.genre).replace(
      'trending:',
      'trending:v2:'
    );
    const sessionKey = buildExploreSessionCacheKey('trending', language, options.genre).replace(
      'trending:',
      'trending:v2:'
    );
    const frequency = this.owner.appPreferences.exploreRefreshFrequency();
    const forceRefresh = options.forceRefresh === true;

    if (!forceRefresh) {
      const sessionEntry = getValidSessionEntry(this.owner.sessionCache, sessionKey);
      if (sessionEntry) {
        const result: ExploreFeedResult = { ...sessionEntry, origin: 'cache' };
        this.owner._trendingItems.set(result.items);
        this.owner._trendingOrigin.set('cache');
        this.owner._isLoadingTrending.set(false);
        this.owner.updateLastUpdatedAt(result.fetchedAt);
        return result;
      }
    }

    const cached = await this.owner.metadataCache.getEntry<ExploreFeedResult>(
      'explore',
      cacheKey,
      language,
      isValidExploreFeedResult
    );

    if (token !== this.owner.trendingRequestToken) {
      return emptyFeed('trending', language, options.genre);
    }

    if (cached && !forceRefresh) {
      const result: ExploreFeedResult = {
        ...cached.payload,
        origin: 'cache',
      };
      setSessionEntry(this.owner.sessionCache, sessionKey, result);
      this.owner._trendingItems.set(result.items);
      this.owner._trendingOrigin.set('cache');
      this.owner._isLoadingTrending.set(false);
      this.owner.updateLastUpdatedAt(result.fetchedAt);
      return result;
    }

    if (shouldSkipNetwork(this.owner.appPreferences.offlineMode(), frequency, forceRefresh)) {
      if (cached) {
        const result: ExploreFeedResult = { ...cached.payload, origin: 'cache' };
        setSessionEntry(this.owner.sessionCache, sessionKey, result);
        this.owner._trendingItems.set(result.items);
        this.owner._trendingOrigin.set('cache');
        this.owner._isLoadingTrending.set(false);
        this.owner.updateLastUpdatedAt(result.fetchedAt);
        return result;
      }
      const empty = emptyFeed('trending', language, options.genre);
      this.owner._trendingItems.set([]);
      this.owner._trendingOrigin.set('empty');
      this.owner._isLoadingTrending.set(false);
      return empty;
    }

    const { controller, cleanup } = createLinkedAbortController(options.signal);
    this.owner.trendingAbortController = controller;
    this.owner._trendingItems.set([]);
    this.owner._trendingOrigin.set('empty');
    this.owner._lastError.set(null);
    this.owner._isLoadingTrending.set(true);
    try {
      const items = await fetchOpenLibraryTrending({
        language,
        genre: options.genre,
        limit: options.limit ?? 50,
        signal: controller.signal,
      });
      if (token !== this.owner.trendingRequestToken) {
        return emptyFeed('trending', language, options.genre);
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
        await this.owner.metadataCache.set('explore', cacheKey, result, language, ttlMs);
        setSessionEntry(this.owner.sessionCache, sessionKey, result);
      }
      if (token !== this.owner.trendingRequestToken) {
        return emptyFeed('trending', language, options.genre);
      }
      this.owner._trendingItems.set(items);
      this.owner._trendingOrigin.set('network');
      this.owner.updateLastUpdatedAt(now);
      return result;
    } catch (error) {
      if (token !== this.owner.trendingRequestToken || isAbortError(error, controller.signal)) {
        return emptyFeed('trending', language, options.genre);
      }
      this.owner._lastError.set(error instanceof Error ? error.message : 'Trending fetch failed');
      if (cached) {
        const fallback: ExploreFeedResult = { ...cached.payload, origin: 'cache' };
        setSessionEntry(this.owner.sessionCache, sessionKey, fallback);
        this.owner._trendingItems.set(fallback.items);
        this.owner._trendingOrigin.set('cache');
        this.owner.updateLastUpdatedAt(fallback.fetchedAt);
        return fallback;
      }
      return emptyFeed('trending', language, options.genre);
    } finally {
      cleanup();
      if (token === this.owner.trendingRequestToken) {
        this.owner.trendingAbortController = null;
        this.owner._isLoadingTrending.set(false);
      }
    }
  }
}
