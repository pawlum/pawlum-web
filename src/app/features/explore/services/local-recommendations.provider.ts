import { Injectable, inject, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import type { ExploreRefreshFrequency } from '@core/models/app-preferences.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import { ROOT_GENRE_DEFINITIONS } from '@domain/books/utils/genre-taxonomy.data';
import type { ExploreBookItem, ExploreLanguageScope } from '../models/explore.model';
import type {
  ExploreRecommendationReason,
  ExploreRecommendationsCachePayload,
  ExploreRecommendationsOptions,
  ExploreRecommendationsProvider,
  ExploreRecommendationsResult,
  ReaderTasteProfile,
  RecommendedExploreBookItem,
} from '../models/explore-recommendations.model';
import {
  MAX_RECOMMENDATION_ITEMS,
  isValidExploreRecommendationsCachePayload,
} from '../schemas/explore-recommendations.schema';
import {
  fetchAuthorWorks,
  fetchOpenLibraryTrending,
  resolveExploreLanguage,
  strictFilterByLanguage,
} from '../utils/explore-providers.utils';
import {
  buildTitleAuthorKey,
  computeUnderrepresentedGenres,
  isBookExcluded,
  normalizeBookIsbn,
  normalizeKeySegment,
} from '../utils/reader-taste-profile.utils';
import { buildExploreCacheKey, getExploreTtlMs } from './explore-discovery.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const SEED_FETCH_LIMIT = 15;
const MAX_SESSION_CACHE_ENTRIES = 16;
const MAX_FAVORITE_AUTHOR_SEEDS = 3;
const MAX_TOP_GENRE_SEEDS = 2;
const MAX_DISCOVERY_GENRE_SEEDS = 3;
const ROOT_QUERY_BY_ID = new Map<string, string>(
  ROOT_GENRE_DEFINITIONS.map((def) => [def.id, def.providerQuery])
);

function getItemDedupKey(item: ExploreBookItem): string {
  const isbn = normalizeBookIsbn(item.isbn);
  if (isbn) return `isbn:${isbn}`;
  return buildTitleAuthorKey(item.title, item.authors[0] ?? item.author);
}

@Injectable({ providedIn: 'root' })
export class LocalHeuristicRecommendationsProvider implements ExploreRecommendationsProvider {
  readonly id = 'local-heuristic';

  private readonly appPreferences = inject(AppPreferencesService);
  private readonly i18n = inject(I18nService);
  private readonly metadataCache = inject(MetadataCacheService);
  private readonly sessionCache = new Map<string, ExploreRecommendationsResult>();
  private readonly _recommendations = signal<readonly RecommendedExploreBookItem[]>([]);
  private readonly _discoveryItems = signal<readonly RecommendedExploreBookItem[]>([]);

  readonly recommendations = this._recommendations.asReadonly();
  readonly discoveryItems = this._discoveryItems.asReadonly();

  clearSessionCache(): void {
    this.sessionCache.clear();
    this._recommendations.set([]);
    this._discoveryItems.set([]);
  }

  async getRecommendations(
    profile: ReaderTasteProfile,
    scope: ExploreLanguageScope,
    signal?: AbortSignal
  ): Promise<readonly RecommendedExploreBookItem[]> {
    const result = await this.loadRecommendations(profile, scope, { signal });
    return result.items;
  }

  async loadRecommendations(
    profile: ReaderTasteProfile,
    scope: ExploreLanguageScope,
    options: ExploreRecommendationsOptions = {}
  ): Promise<ExploreRecommendationsResult> {
    const enabled = this.appPreferences.exploreRecommendationsEnabled();
    if (!enabled) {
      this._recommendations.set([]);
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

    if (profile.isColdStart) {
      this._recommendations.set([]);
      return {
        items: [],
        fetchedAt: 0,
        expiresAt: 0,
        origin: 'empty',
        isColdStart: true,
        disabled: false,
        signature: profile.signature,
      };
    }

    const language = resolveExploreLanguage(scope, this.i18n.locale());
    const cacheKey = buildExploreCacheKey('for-you', profile.signature).replace(
      'for-you:',
      'for-you:v2:'
    );
    const sessionKey = `for-you:v2:${language}:${profile.signature}`;
    const frequency = this.appPreferences.exploreRefreshFrequency();
    const forceRefresh = options.forceRefresh === true;

    if (!forceRefresh) {
      const sessionEntry = this.getValidSessionEntry(sessionKey);
      if (sessionEntry) {
        const filtered = this.filterExcluded(sessionEntry.items, profile.exclusionSet);
        const result: ExploreRecommendationsResult = {
          ...sessionEntry,
          items: filtered,
          origin: 'cache',
        };
        this._recommendations.set(filtered);
        return result;
      }
    }

    const cached = await this.metadataCache.getEntry<ExploreRecommendationsCachePayload>(
      'explore',
      cacheKey,
      language,
      isValidExploreRecommendationsCachePayload
    );

    if (cached && !forceRefresh) {
      const filtered = this.filterExcluded(cached.payload.items, profile.exclusionSet);
      const result: ExploreRecommendationsResult = {
        items: filtered,
        fetchedAt: cached.payload.fetchedAt,
        expiresAt: cached.payload.expiresAt,
        origin: 'cache',
        isColdStart: false,
        disabled: false,
        signature: profile.signature,
      };
      this.setSessionEntry(sessionKey, result);
      this._recommendations.set(filtered);
      return result;
    }

    if (this.shouldSkipNetwork(frequency, forceRefresh)) {
      if (cached) {
        const filtered = this.filterExcluded(cached.payload.items, profile.exclusionSet);
        const result: ExploreRecommendationsResult = {
          items: filtered,
          fetchedAt: cached.payload.fetchedAt,
          expiresAt: cached.payload.expiresAt,
          origin: 'cache',
          isColdStart: false,
          disabled: false,
          signature: profile.signature,
        };
        this.setSessionEntry(sessionKey, result);
        this._recommendations.set(filtered);
        return result;
      }
      this._recommendations.set([]);
      return {
        items: [],
        fetchedAt: 0,
        expiresAt: 0,
        origin: 'empty',
        isColdStart: false,
        disabled: false,
        signature: profile.signature,
      };
    }

    const seeds = this.buildSeedTasks(profile, language, options.signal);
    if (seeds.length === 0) {
      this._recommendations.set([]);
      return {
        items: [],
        fetchedAt: 0,
        expiresAt: 0,
        origin: 'empty',
        isColdStart: false,
        disabled: false,
        signature: profile.signature,
      };
    }

    const settled = await Promise.allSettled(seeds.map((seed) => seed.run()));
    const buckets: RecommendedExploreBookItem[][] = [];
    for (let i = 0; i < settled.length; i++) {
      const outcome = settled[i];
      if (outcome.status !== 'fulfilled') continue;
      const reason = seeds[i].reason;
      const filteredBucket = strictFilterByLanguage(outcome.value, language).map((book) => ({
        ...book,
        reason,
      }));
      if (filteredBucket.length > 0) {
        buckets.push(filteredBucket);
      }
    }
    const combined = this.interleaveBuckets(
      buckets,
      profile.exclusionSet,
      MAX_RECOMMENDATION_ITEMS
    );

    const anySucceeded = settled.some((outcome) => outcome.status === 'fulfilled');
    if (!anySucceeded && cached) {
      const filtered = this.filterExcluded(cached.payload.items, profile.exclusionSet);
      const fallback: ExploreRecommendationsResult = {
        items: filtered,
        fetchedAt: cached.payload.fetchedAt,
        expiresAt: cached.payload.expiresAt,
        origin: 'cache',
        isColdStart: false,
        disabled: false,
        signature: profile.signature,
      };
      this.setSessionEntry(sessionKey, fallback);
      this._recommendations.set(filtered);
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
      isColdStart: false,
      disabled: false,
      signature: profile.signature,
    };
    if (combined.length > 0) {
      const payload: ExploreRecommendationsCachePayload = {
        signature: profile.signature,
        items: combined,
        fetchedAt: now,
        expiresAt,
      };
      await this.metadataCache.set('explore', cacheKey, payload, language, ttlMs);
      this.setSessionEntry(sessionKey, result);
    }
    this._recommendations.set(combined);
    return result;
  }

  async loadDiscoveryRecommendations(
    profile: ReaderTasteProfile,
    scope: ExploreLanguageScope,
    options: ExploreRecommendationsOptions = {}
  ): Promise<ExploreRecommendationsResult> {
    if (!this.appPreferences.exploreRecommendationsEnabled()) {
      this._discoveryItems.set([]);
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

    const locale = this.i18n.locale();
    const language = resolveExploreLanguage(scope, locale);
    const discoveryGenres = computeUnderrepresentedGenres(
      profile,
      language === 'en' ? 'en' : language === 'es' ? 'es' : locale,
      MAX_DISCOVERY_GENRE_SEEDS
    );
    const discoverySignature = `g:${discoveryGenres.map((g) => g.normalizedName).join(',') || 'none'}`;
    const cacheKey = `discover-new:v1:${discoverySignature}`;
    const sessionKey = `discover-new:v1:${language}:${discoverySignature}`;
    const frequency = this.appPreferences.exploreRefreshFrequency();
    const forceRefresh = options.forceRefresh === true;

    const existingAuthorKeys = new Set(profile.localAuthorCache.map((a) => a.normalizedName));
    const filterDiscovery = (items: readonly RecommendedExploreBookItem[]) => {
      const recKeys = new Set(this._recommendations().map(getItemDedupKey));
      return strictFilterByLanguage(items, language).filter((item) => {
        if (isBookExcluded(item, profile.exclusionSet)) return false;
        if (recKeys.has(getItemDedupKey(item))) return false;
        const primaryAuthor = normalizeKeySegment(item.authors[0] ?? item.author);
        if (primaryAuthor && existingAuthorKeys.has(primaryAuthor)) return false;
        return true;
      }) as RecommendedExploreBookItem[];
    };

    if (!forceRefresh) {
      const sessionEntry = this.getValidSessionEntry(sessionKey);
      if (sessionEntry) {
        const filtered = filterDiscovery(sessionEntry.items);
        const result: ExploreRecommendationsResult = {
          ...sessionEntry,
          items: filtered,
          origin: 'cache',
        };
        this._discoveryItems.set(filtered);
        return result;
      }
    }

    const cached = await this.metadataCache.getEntry<ExploreRecommendationsCachePayload>(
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
      this.setSessionEntry(sessionKey, result);
      this._discoveryItems.set(filtered);
      return result;
    }

    if (this.shouldSkipNetwork(frequency, forceRefresh) || discoveryGenres.length === 0) {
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
        this.setSessionEntry(sessionKey, result);
        this._discoveryItems.set(filtered);
        return result;
      }
      this._discoveryItems.set([]);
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

    const rawCombined = this.interleaveBuckets(
      buckets,
      profile.exclusionSet,
      MAX_RECOMMENDATION_ITEMS
    );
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
      this.setSessionEntry(sessionKey, fallback);
      this._discoveryItems.set(filtered);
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
      await this.metadataCache.set('explore', cacheKey, payload, language, ttlMs);
      this.setSessionEntry(sessionKey, result);
    }
    this._discoveryItems.set(combined);
    return result;
  }

  private interleaveBuckets(
    buckets: readonly (readonly RecommendedExploreBookItem[])[],
    exclusionSet: ReadonlySet<string>,
    maxItems: number
  ): RecommendedExploreBookItem[] {
    const combined: RecommendedExploreBookItem[] = [];
    const seen = new Set<string>();
    const maxLen = buckets.reduce((max, bucket) => Math.max(max, bucket.length), 0);

    for (let idx = 0; idx < maxLen && combined.length < maxItems; idx++) {
      for (let b = 0; b < buckets.length && combined.length < maxItems; b++) {
        const book = buckets[b][idx];
        if (!book) continue;
        if (isBookExcluded(book, exclusionSet)) continue;
        const dedupKey = getItemDedupKey(book);
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        combined.push(book);
      }
    }

    return combined;
  }

  private buildSeedTasks(
    profile: ReaderTasteProfile,
    language: 'es' | 'en' | 'global',
    signal?: AbortSignal
  ): { reason: ExploreRecommendationReason; run: () => Promise<readonly ExploreBookItem[]> }[] {
    const authorTasks: {
      reason: ExploreRecommendationReason;
      run: () => Promise<readonly ExploreBookItem[]>;
    }[] = profile.favoriteAuthors.slice(0, MAX_FAVORITE_AUTHOR_SEEDS).map((author) => ({
      reason: { kind: 'author' as const, seed: author.name },
      run: async () => {
        const result = await fetchAuthorWorks(author.name, {
          language,
          limit: SEED_FETCH_LIMIT,
          signal,
        });
        return result.books;
      },
    }));

    const maxGenreSeeds = authorTasks.length > 0 ? MAX_TOP_GENRE_SEEDS : 3;
    const genreTasks: {
      reason: ExploreRecommendationReason;
      run: () => Promise<readonly ExploreBookItem[]>;
    }[] = profile.topGenres.slice(0, maxGenreSeeds).map((genre) => ({
      reason: { kind: 'genre' as const, seed: genre.name },
      run: () =>
        fetchOpenLibraryTrending({
          language,
          genre: genre.name,
          limit: SEED_FETCH_LIMIT,
          signal,
        }),
    }));

    // Order seeds as Author 1, Genre 1, Author 2, Genre 2, Author 3 so round-robin stays balanced.
    const tasks: {
      reason: ExploreRecommendationReason;
      run: () => Promise<readonly ExploreBookItem[]>;
    }[] = [];
    const maxLen = Math.max(authorTasks.length, genreTasks.length);
    for (let i = 0; i < maxLen; i++) {
      if (authorTasks[i]) tasks.push(authorTasks[i]);
      if (genreTasks[i]) tasks.push(genreTasks[i]);
    }
    return tasks;
  }

  private filterExcluded(
    items: readonly RecommendedExploreBookItem[],
    exclusionSet: ReadonlySet<string>
  ): RecommendedExploreBookItem[] {
    return items.filter((item) => !isBookExcluded(item, exclusionSet));
  }

  private getValidSessionEntry(key: string): ExploreRecommendationsResult | null {
    const entry = this.sessionCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt > 0 && Date.now() > entry.expiresAt) {
      this.sessionCache.delete(key);
      return null;
    }
    return entry;
  }

  private setSessionEntry(key: string, result: ExploreRecommendationsResult): void {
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
}
