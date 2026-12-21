import { Injectable, inject, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import type { ExploreRefreshFrequency } from '@core/models/app-preferences.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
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
} from '../utils/explore-providers.utils';
import {
  buildTitleAuthorKey,
  isBookExcluded,
  normalizeBookIsbn,
} from '../utils/reader-taste-profile.utils';
import { buildExploreCacheKey, getExploreTtlMs } from './explore-discovery.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const SEED_FETCH_LIMIT = 15;
const MAX_SESSION_CACHE_ENTRIES = 16;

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

  readonly recommendations = this._recommendations.asReadonly();

  clearSessionCache(): void {
    this.sessionCache.clear();
    this._recommendations.set([]);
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
    const cacheKey = buildExploreCacheKey('for-you', profile.signature);
    const sessionKey = `${language}:${profile.signature}`;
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
    const combined: RecommendedExploreBookItem[] = [];
    const seen = new Set<string>();

    for (let i = 0; i < settled.length; i++) {
      const outcome = settled[i];
      if (outcome.status !== 'fulfilled') continue;
      const reason = seeds[i].reason;
      for (const book of outcome.value) {
        if (isBookExcluded(book, profile.exclusionSet)) continue;
        const dedupKey = getItemDedupKey(book);
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        combined.push({ ...book, reason });
        if (combined.length >= MAX_RECOMMENDATION_ITEMS) break;
      }
      if (combined.length >= MAX_RECOMMENDATION_ITEMS) break;
    }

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

  private buildSeedTasks(
    profile: ReaderTasteProfile,
    language: 'es' | 'en' | 'global',
    signal?: AbortSignal
  ): { reason: ExploreRecommendationReason; run: () => Promise<readonly ExploreBookItem[]> }[] {
    const tasks: {
      reason: ExploreRecommendationReason;
      run: () => Promise<readonly ExploreBookItem[]>;
    }[] = [];

    const topAuthor = profile.favoriteAuthors[0];
    if (topAuthor) {
      tasks.push({
        reason: { kind: 'author', seed: topAuthor.name },
        run: async () => {
          const result = await fetchAuthorWorks(topAuthor.name, {
            language,
            limit: SEED_FETCH_LIMIT,
            signal,
          });
          return result.books;
        },
      });
    }

    const maxGenreSeeds = topAuthor ? 2 : 3;
    const genres = profile.topGenres.slice(0, maxGenreSeeds);
    for (const genre of genres) {
      tasks.push({
        reason: { kind: 'genre', seed: genre.name },
        run: () =>
          fetchOpenLibraryTrending({
            language,
            genre: genre.name,
            limit: SEED_FETCH_LIMIT,
            signal,
          }),
      });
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
