import { ROOT_GENRE_DEFINITIONS } from '@domain/books/utils/genre-taxonomy.data';
import type {
  ExploreRecommendationReason,
  ExploreRecommendationsCachePayload,
  ExploreRecommendationsOptions,
  ExploreRecommendationsResult,
  ReaderTasteProfile,
  RecommendedExploreBookItem,
} from '../models/explore-recommendations.model';
import type { ExploreLanguageScope } from '../models/explore.model';
import {
  MAX_RECOMMENDATION_ITEMS,
  isValidExploreRecommendationsCachePayload,
} from '../schemas/explore-recommendations.schema';
import {
  fetchOpenLibraryTrending,
  resolveExploreLanguage,
  strictFilterByLanguage,
} from '../utils/explore-providers.utils';
import {
  computeUnderrepresentedGenres,
  isBookExcluded,
  normalizeKeySegment,
} from '../utils/reader-taste-profile.utils';
import { getExploreTtlMs } from './explore-discovery.service';
import { getItemDedupKey, interleaveBuckets } from './local-recommendations-scoring.utils';

import type { LocalHeuristicRecommendationsProvider } from './local-recommendations.provider';

const DAY_MS = 24 * 60 * 60 * 1000;
const SEED_FETCH_LIMIT = 15;
const MAX_DISCOVERY_GENRE_SEEDS = 3;
const ROOT_QUERY_BY_ID = new Map<string, string>(
  ROOT_GENRE_DEFINITIONS.map((def) => [def.id, def.providerQuery])
);

export class LocalDiscoveryController {
  constructor(private readonly owner: LocalHeuristicRecommendationsProvider) {}

  async loadDiscoveryRecommendations(
    profile: ReaderTasteProfile,
    scope: ExploreLanguageScope,
    options: ExploreRecommendationsOptions = {}
  ): Promise<ExploreRecommendationsResult> {
    if (!this.owner.appPreferences.exploreRecommendationsEnabled()) {
      this.owner._discoveryItems.set([]);
      return {
        items: [],
        fetchedAt: 0,
        expiresAt: 0,
        origin: 'empty',
        isColdStart: profile.isColdStart,
        disabled: true,
        signature: profile.signature,
      };
    }

    const locale = this.owner.i18n.locale();
    const language = resolveExploreLanguage(scope, locale);
    const discoveryGenres = computeUnderrepresentedGenres(
      profile,
      language === 'en' ? 'en' : language === 'es' ? 'es' : locale,
      MAX_DISCOVERY_GENRE_SEEDS
    );
    const discoverySignature = `g:${discoveryGenres.map((g) => g.normalizedName).join(',') || 'none'}`;
    const cacheKey = `discover-new:v1:${discoverySignature}`;
    const sessionKey = `discover-new:v1:${language}:${discoverySignature}`;
    const frequency = this.owner.appPreferences.exploreRefreshFrequency();
    const forceRefresh = options.forceRefresh === true;

    const existingAuthorKeys = new Set(profile.localAuthorCache.map((a) => a.normalizedName));
    const filterDiscovery = (items: readonly RecommendedExploreBookItem[]) => {
      const recKeys = new Set(this.owner._recommendations().map(getItemDedupKey));
      return strictFilterByLanguage(items, language).filter((item) => {
        if (isBookExcluded(item, profile.exclusionSet)) return false;
        if (recKeys.has(getItemDedupKey(item))) return false;
        const primaryAuthor = normalizeKeySegment(item.authors[0] ?? item.author);
        if (primaryAuthor && existingAuthorKeys.has(primaryAuthor)) return false;
        return true;
      }) as RecommendedExploreBookItem[];
    };

    if (!forceRefresh) {
      const sessionEntry = this.owner.getValidSessionEntry(sessionKey);
      if (sessionEntry) {
        const filtered = filterDiscovery(sessionEntry.items);
        const result: ExploreRecommendationsResult = {
          ...sessionEntry,
          items: filtered,
          origin: 'cache',
        };
        this.owner._discoveryItems.set(filtered);
        return result;
      }
    }

    const cached = await this.owner.metadataCache.getEntry<ExploreRecommendationsCachePayload>(
      'explore',
      cacheKey,
      language,
      isValidExploreRecommendationsCachePayload
    );

    if (cached && !forceRefresh) {
      const filtered = filterDiscovery(cached.payload.items);
      const result: ExploreRecommendationsResult = {
        items: filtered,
        fetchedAt: cached.payload.fetchedAt,
        expiresAt: cached.payload.expiresAt,
        origin: 'cache',
        isColdStart: profile.isColdStart,
        disabled: false,
        signature: discoverySignature,
      };
      this.owner.setSessionEntry(sessionKey, result);
      this.owner._discoveryItems.set(filtered);
      return result;
    }

    if (this.owner.shouldSkipNetwork(frequency, forceRefresh) || discoveryGenres.length === 0) {
      if (cached) {
        const filtered = filterDiscovery(cached.payload.items);
        const result: ExploreRecommendationsResult = {
          items: filtered,
          fetchedAt: cached.payload.fetchedAt,
          expiresAt: cached.payload.expiresAt,
          origin: 'cache',
          isColdStart: profile.isColdStart,
          disabled: false,
          signature: discoverySignature,
        };
        this.owner.setSessionEntry(sessionKey, result);
        this.owner._discoveryItems.set(filtered);
        return result;
      }
      this.owner._discoveryItems.set([]);
      return {
        items: [],
        fetchedAt: 0,
        expiresAt: 0,
        origin: 'empty',
        isColdStart: profile.isColdStart,
        disabled: false,
        signature: discoverySignature,
      };
    }

    const settled = await Promise.allSettled(
      discoveryGenres.map((genre) => {
        const query = ROOT_QUERY_BY_ID.get(genre.normalizedName) ?? genre.name;
        return fetchOpenLibraryTrending({
          language,
          genre: query,
          limit: SEED_FETCH_LIMIT,
          signal: options.signal,
        });
      })
    );

    const buckets: RecommendedExploreBookItem[][] = [];
    for (let i = 0; i < settled.length; i++) {
      const outcome = settled[i];
      if (outcome.status !== 'fulfilled') continue;
      const genre = discoveryGenres[i];
      const reason: ExploreRecommendationReason = { kind: 'discovery', seed: genre.name };
      const filteredBucket = strictFilterByLanguage(outcome.value, language)
        .filter((book) => {
          const primaryAuthor = normalizeKeySegment(book.authors[0] ?? book.author);
          return !primaryAuthor || !existingAuthorKeys.has(primaryAuthor);
        })
        .map((book) => ({ ...book, reason }));
      if (filteredBucket.length > 0) {
        buckets.push(filteredBucket);
      }
    }

    const rawCombined = interleaveBuckets(buckets, profile.exclusionSet, MAX_RECOMMENDATION_ITEMS);
    const combined = filterDiscovery(rawCombined);

    const anySucceeded = settled.some((outcome) => outcome.status === 'fulfilled');
    if (!anySucceeded && cached) {
      const filtered = filterDiscovery(cached.payload.items);
      const fallback: ExploreRecommendationsResult = {
        items: filtered,
        fetchedAt: cached.payload.fetchedAt,
        expiresAt: cached.payload.expiresAt,
        origin: 'cache',
        isColdStart: profile.isColdStart,
        disabled: false,
        signature: discoverySignature,
      };
      this.owner.setSessionEntry(sessionKey, fallback);
      this.owner._discoveryItems.set(filtered);
      return fallback;
    }

    const now = Date.now();
    const ttlMs = getExploreTtlMs(frequency) || DAY_MS;
    const expiresAt = now + ttlMs;
    const result: ExploreRecommendationsResult = {
      items: combined,
      fetchedAt: combined.length > 0 ? now : 0,
      expiresAt: combined.length > 0 ? expiresAt : 0,
      origin: combined.length > 0 ? 'network' : 'empty',
      isColdStart: profile.isColdStart,
      disabled: false,
      signature: discoverySignature,
    };

    if (combined.length > 0) {
      const payload: ExploreRecommendationsCachePayload = {
        signature: discoverySignature,
        items: combined,
        fetchedAt: now,
        expiresAt,
      };
      await this.owner.metadataCache.set('explore', cacheKey, payload, language, ttlMs);
      this.owner.setSessionEntry(sessionKey, result);
    }
    this.owner._discoveryItems.set(combined);
    return result;
  }
}
