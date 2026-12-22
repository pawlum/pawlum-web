import { Injectable, inject } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import type { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import { SeriesService } from '@domain/series/services/series.service';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import { SeriesMetadataLookupService } from '../../series/services/series-metadata-lookup.service';
import type { ReaderTasteProfile } from '../models/explore-recommendations.model';
import type {
  ExploreSagaImportOptions,
  ExploreSagaImportResult,
  ExploreSagaItem,
  ExploreSagaRecommendationReason,
  ExploreSagaSearchResult,
} from '../models/explore-saga.model';
import { isValidExploreSagaItemArray } from '../schemas/explore-saga.schema';
import { getExploreTtlMs } from './explore-discovery.service';
import {
  CURATED_RECOMMENDED_SAGAS_EN,
  CURATED_RECOMMENDED_SAGAS_ES,
  fetchOpenLibraryAuthorSagas,
  fetchWikidataAuthorSagas,
  hydrateExploreSagaVolumes,
  mapSagaCandidateToExploreSagaItem,
  matchSagaVolumesWithLibrary,
  mergeExploreSagaItems,
} from '../utils/explore-saga-providers.utils';

const DAY_MS = 24 * 60 * 60 * 1000;
const SAGA_CACHE_TTL_MS = 14 * DAY_MS;
const RECOMMENDED_SAGAS_CACHE_KEY = 'sagas:recommended';
const MAX_RECOMMENDATION_SEEDS = 4;

export interface ExploreSagaQueryOptions {
  readonly authorHint?: string;
  readonly forceRefresh?: boolean;
  readonly signal?: AbortSignal;
}

export interface ExploreAuthorSagasOptions {
  readonly wikidataId?: string;
  readonly forceRefresh?: boolean;
  readonly signal?: AbortSignal;
}

@Injectable({ providedIn: 'root' })
export class ExploreSagaService {
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly i18n = inject(I18nService);
  private readonly metadataCache = inject(MetadataCacheService);
  private readonly seriesLookup = inject(SeriesMetadataLookupService);
  private readonly seriesService = inject(SeriesService);
  private readonly booksService = inject(BooksService);

  private readonly sessionCache = new Map<string, readonly ExploreSagaItem[]>();

  clearSessionCache(): void {
    this.sessionCache.clear();
  }

  private preferredLang(): 'es' | 'en' {
    return this.i18n.locale() === 'en' ? 'en' : 'es';
  }

  async searchSagas(
    query: string,
    options: ExploreSagaQueryOptions = {}
  ): Promise<ExploreSagaSearchResult> {
    const trimmed = query.trim();
    if (!trimmed) {
      return { items: [], origin: 'empty', fetchedAt: Date.now() };
    }
    if (options.signal?.aborted) {
      return { items: [], origin: 'empty', fetchedAt: Date.now() };
    }

    const lang = this.preferredLang();
    const normQuery = normalizeSearchText(trimmed);
    const normAuthor = options.authorHint ? normalizeSearchText(options.authorHint) : '';
    const cacheKey = normAuthor
      ? `explore-saga:${normQuery}|a:${normAuthor}`
      : `explore-saga:${normQuery}`;
    const sessionKey = `${cacheKey}:${lang}`;

    if (!options.forceRefresh) {
      const sessionHit = this.sessionCache.get(sessionKey);
      if (sessionHit && sessionHit.length > 0) {
        return { items: sessionHit, origin: 'cache', fetchedAt: sessionHit[0].fetchedAt };
      }

      const cached = await this.metadataCache.get<ExploreSagaItem[]>(
        'saga',
        cacheKey,
        lang,
        isValidExploreSagaItemArray
      );
      if (cached && cached.length > 0) {
        this.sessionCache.set(sessionKey, cached);
        return { items: cached, origin: 'cache', fetchedAt: cached[0].fetchedAt };
      }
    }

    if (this.appPreferences.offlineMode()) {
      return { items: [], origin: 'offline', fetchedAt: Date.now() };
    }

    const lookup = await this.seriesLookup.lookupSeries(
      trimmed,
      options.authorHint,
      options.signal
    );
    if (options.signal?.aborted) {
      return { items: [], origin: 'empty', fetchedAt: Date.now() };
    }

    if (lookup.status === 'offline') {
      return { items: [], origin: 'offline', fetchedAt: Date.now() };
    }
    if (lookup.status === 'error') {
      return {
        items: [],
        origin: 'error',
        fetchedAt: Date.now(),
        errorMessage: lookup.errorMessage ?? 'Saga search failed.',
      };
    }

    const now = Date.now();
    const mapped = mergeExploreSagaItems(
      lookup.candidates.map((c) => mapSagaCandidateToExploreSagaItem(c, undefined, now))
    );
    if (mapped.length === 0) {
      return { items: [], origin: 'empty', fetchedAt: now };
    }

    this.sessionCache.set(sessionKey, mapped);
    void this.metadataCache.set('saga', cacheKey, mapped, lang, SAGA_CACHE_TTL_MS);
    return { items: mapped, origin: 'network', fetchedAt: now };
  }

  async loadAuthorSagas(
    authorName: string,
    options: ExploreAuthorSagasOptions = {}
  ): Promise<ExploreSagaSearchResult> {
    const trimmed = authorName.trim();
    if (!trimmed) {
      return { items: [], origin: 'empty', fetchedAt: Date.now() };
    }
    if (options.signal?.aborted) {
      return { items: [], origin: 'empty', fetchedAt: Date.now() };
    }

    const lang = this.preferredLang();
    const normalizedAuthor = normalizeSearchText(trimmed);
    const cacheKey = `author-sagas:${normalizedAuthor}:${lang}`;

    if (!options.forceRefresh) {
      const sessionHit = this.sessionCache.get(cacheKey);
      if (sessionHit && sessionHit.length > 0) {
        return { items: sessionHit, origin: 'cache', fetchedAt: sessionHit[0].fetchedAt };
      }

      const cached = await this.metadataCache.get<ExploreSagaItem[]>(
        'saga',
        cacheKey,
        lang,
        isValidExploreSagaItemArray
      );
      if (cached && cached.length > 0) {
        this.sessionCache.set(cacheKey, cached);
        return { items: cached, origin: 'cache', fetchedAt: cached[0].fetchedAt };
      }
    }

    if (this.appPreferences.offlineMode()) {
      return { items: [], origin: 'offline', fetchedAt: Date.now() };
    }

    const [wdRes, olRes] = await Promise.allSettled([
      fetchWikidataAuthorSagas(trimmed, {
        wikidataId: options.wikidataId,
        preferredLang: lang,
        signal: options.signal,
      }),
      fetchOpenLibraryAuthorSagas(trimmed, { signal: options.signal }),
    ]);

    if (options.signal?.aborted) {
      return { items: [], origin: 'empty', fetchedAt: Date.now() };
    }

    if (wdRes.status === 'rejected' && olRes.status === 'rejected') {
      return {
        items: [],
        origin: 'error',
        fetchedAt: Date.now(),
        errorMessage: 'Author sagas lookup failed.',
      };
    }

    const now = Date.now();
    const wdItems =
      wdRes.status === 'fulfilled'
        ? wdRes.value.map((c) => mapSagaCandidateToExploreSagaItem(c, undefined, now))
        : [];
    const olItems = olRes.status === 'fulfilled' ? olRes.value : [];
    const merged = mergeExploreSagaItems([...wdItems, ...olItems]);

    if (merged.length === 0) {
      return { items: [], origin: 'empty', fetchedAt: now };
    }

    this.sessionCache.set(cacheKey, merged);
    void this.metadataCache.set('saga', cacheKey, merged, lang, SAGA_CACHE_TTL_MS);
    return { items: merged, origin: 'network', fetchedAt: now };
  }

  async loadRecommendedSagas(
    tasteProfile: ReaderTasteProfile,
    _existingBooks: readonly Book[],
    options: { forceRefresh?: boolean; signal?: AbortSignal } = {}
  ): Promise<ExploreSagaSearchResult> {
    const lang = this.preferredLang();
    const frequency = this.appPreferences.exploreRefreshFrequency();
    const ttlMs = getExploreTtlMs(frequency);
    const sessionKey = `${RECOMMENDED_SAGAS_CACHE_KEY}:${lang}`;

    if (!options.forceRefresh) {
      const sessionHit = this.sessionCache.get(sessionKey);
      if (sessionHit && sessionHit.length > 0) {
        return { items: sessionHit, origin: 'cache', fetchedAt: sessionHit[0].fetchedAt };
      }

      const cached = await this.metadataCache.get<ExploreSagaItem[]>(
        'explore',
        RECOMMENDED_SAGAS_CACHE_KEY,
        lang,
        isValidExploreSagaItemArray
      );
      if (cached && cached.length > 0) {
        this.sessionCache.set(sessionKey, cached);
        return { items: cached, origin: 'cache', fetchedAt: cached[0].fetchedAt };
      }
    }

    if (this.appPreferences.offlineMode() || ttlMs === 0) {
      return { items: [], origin: 'offline', fetchedAt: Date.now() };
    }

    const excludedKeys = new Set<string>();
    for (const saga of this.seriesService.sagas()) {
      if (saga.statusCategory === 'completed' || saga.isDropped) {
        excludedKeys.add(saga.normalizedKey);
      }
    }

    const collected: ExploreSagaItem[] = [];
    const now = Date.now();

    if (!tasteProfile.isColdStart) {
      const seeds: Array<{
        query: string;
        author?: string;
        reason: ExploreSagaRecommendationReason;
      }> = [];
      for (const author of tasteProfile.favoriteAuthors.slice(0, 2)) {
        seeds.push({
          query: author.name,
          author: author.name,
          reason: { kind: 'author', seed: author.name },
        });
      }
      for (const genre of tasteProfile.topGenres.slice(0, 2)) {
        seeds.push({
          query: genre.name,
          reason: { kind: 'genre', seed: genre.name },
        });
      }

      const limitedSeeds = seeds.slice(0, MAX_RECOMMENDATION_SEEDS);
      const results = await Promise.allSettled(
        limitedSeeds.map((seed) =>
          seed.reason.kind === 'author'
            ? this.loadAuthorSagas(seed.query, { signal: options.signal })
            : this.searchSagas(seed.query, { signal: options.signal })
        )
      );

      for (let i = 0; i < results.length; i++) {
        const res = results[i];
        const reason = limitedSeeds[i].reason;
        if (res.status === 'fulfilled') {
          for (const item of res.value.items) {
            if (!excludedKeys.has(item.normalizedKey)) {
              collected.push({ ...item, reason });
            }
          }
        }
      }
    }

    if (collected.length === 0 && !options.signal?.aborted) {
      const curated = lang === 'en' ? CURATED_RECOMMENDED_SAGAS_EN : CURATED_RECOMMENDED_SAGAS_ES;
      const curatedResults = await Promise.allSettled(
        curated.map((seed) =>
          this.seriesLookup.lookupSeries(seed.query, seed.authorHint, options.signal)
        )
      );
      for (let i = 0; i < curatedResults.length; i++) {
        const res = curatedResults[i];
        if (res.status === 'fulfilled' && res.value.candidates.length > 0) {
          const item = mapSagaCandidateToExploreSagaItem(
            res.value.candidates[0],
            { kind: 'curated', seed: curated[i].query },
            now
          );
          if (!excludedKeys.has(item.normalizedKey)) {
            collected.push(item);
          }
        }
      }
    }

    const merged = mergeExploreSagaItems(collected);
    if (merged.length === 0) {
      return { items: [], origin: 'empty', fetchedAt: now };
    }

    this.sessionCache.set(sessionKey, merged);
    void this.metadataCache.set('explore', RECOMMENDED_SAGAS_CACHE_KEY, merged, lang, ttlMs);
    return { items: merged, origin: 'network', fetchedAt: now };
  }

  async hydrateSagaVolumes(
    saga: ExploreSagaItem,
    options: { signal?: AbortSignal } = {}
  ): Promise<ExploreSagaItem> {
    if (this.appPreferences.offlineMode() || options.signal?.aborted) {
      return saga;
    }
    return hydrateExploreSagaVolumes(saga, options);
  }

  async importSagaToLibrary(
    saga: ExploreSagaItem,
    selectedVolumeIds: readonly string[],
    options: ExploreSagaImportOptions = {}
  ): Promise<ExploreSagaImportResult> {
    const selectedSet = new Set(selectedVolumeIds);
    const matches = matchSagaVolumesWithLibrary(saga, this.booksService.books());
    const chosenMatches = matches.filter((m) => selectedSet.has(m.volume.id));

    const sagaMeta = await this.seriesService.upsertSeriesMetadata({
      name: saga.title,
      normalizedKey: saga.normalizedKey || normalizeSeriesKey(saga.title),
      expectedVolumes: saga.expectedVolumes ?? (saga.volumes.length || undefined),
      publicationStatus: saga.publicationStatus,
      description: saga.description,
    });

    const now = new Date().toISOString();
    const initialStatus = options.initialStatus ?? 'pending';
    const booksToAdd: Book[] = [];
    const booksToLink: Book[] = [];
    let skippedCount = 0;

    for (const match of chosenMatches) {
      const { volume, existingBook, alreadyLinkedToSaga } = match;
      if (existingBook) {
        if (alreadyLinkedToSaga) {
          skippedCount++;
          continue;
        }
        booksToLink.push({
          ...existingBook,
          series: {
            id: sagaMeta.id,
            name: sagaMeta.name,
            ...(volume.volumeNumber !== undefined ? { volumeNumber: volume.volumeNumber } : {}),
          },
          updatedAt: now,
        });
        continue;
      }

      const totalPages = volume.totalPages ?? 0;
      booksToAdd.push({
        id: crypto.randomUUID(),
        title: volume.title,
        author: volume.author || saga.authors[0] || '',
        totalPages,
        currentPage: initialStatus === 'completed' ? totalPages : 0,
        status: initialStatus,
        ...(volume.isbn ? { isbn: volume.isbn } : {}),
        ...(volume.publicationYear !== undefined
          ? { publicationYear: volume.publicationYear }
          : {}),
        ...(volume.coverUrl ? { coverUrl: volume.coverUrl } : {}),
        ...(volume.synopsis ? { synopsis: volume.synopsis } : {}),
        ...(volume.genres?.length ? { genre: [...volume.genres] } : {}),
        series: {
          id: sagaMeta.id,
          name: sagaMeta.name,
          ...(volume.volumeNumber !== undefined ? { volumeNumber: volume.volumeNumber } : {}),
        },
        createdAt: now,
        updatedAt: now,
      });
    }

    if (booksToLink.length > 0) {
      await this.booksService.updateMany(booksToLink);
    }
    if (booksToAdd.length > 0) {
      await this.booksService.addMany(booksToAdd, { undoLabel: options.undoLabel });
    }

    return {
      seriesId: sagaMeta.id,
      seriesName: sagaMeta.name,
      addedCount: booksToAdd.length,
      linkedCount: booksToLink.length,
      skippedCount,
    };
  }
}
