import { Injectable, inject } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import type { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import {
  resolveRootGenreId,
  resolveRootGenreLabel,
  type RootGenreId,
} from '@domain/books/utils/genre-taxonomy.utils';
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
  selectCuratedSagasForGenres,
  type CuratedSagaSeed,
} from '../utils/curated-sagas-by-genre.data';
import {
  backfillSagaCoversFromLibrary,
  backfillSagaCoversRemotely,
  fetchOpenLibraryAuthorSagas,
  fetchWikidataAuthorSagas,
  hydrateExploreSagaVolumes,
  mapSagaCandidateToExploreSagaItem,
  matchSagaVolumesWithLibrary,
  mergeExploreSagaItems,
} from '../utils/explore-saga-providers.utils';

const DAY_MS = 24 * 60 * 60 * 1000;
const SAGA_CACHE_TTL_MS = 14 * DAY_MS;
const RECOMMENDED_SAGAS_CACHE_KEY = 'sagas:recommended:v2';
const MAX_AUTHOR_SEEDS = 2;
const MAX_CURATED_GENRE_SEEDS = 6;
const MIN_PERSONALIZED_SAGAS = 4;
const TARGET_FALLBACK_SAGAS = 8;

function isMultiVolumeSaga(item: ExploreSagaItem): boolean {
  return item.volumes.length >= 2 || (item.expectedVolumes ?? 0) >= 2;
}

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

    const withCovers = await this.applyCoverBackfill(merged, { signal: options.signal });
    this.sessionCache.set(cacheKey, withCovers);
    void this.metadataCache.set('saga', cacheKey, withCovers, lang, SAGA_CACHE_TTL_MS);
    return { items: withCovers, origin: 'network', fetchedAt: now };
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
      const favoriteAuthors = tasteProfile.favoriteAuthors.slice(0, MAX_AUTHOR_SEEDS);
      const authorResults = await Promise.allSettled(
        favoriteAuthors.map((author) =>
          this.loadAuthorSagas(author.name, { signal: options.signal })
        )
      );

      for (let i = 0; i < authorResults.length; i++) {
        const res = authorResults[i];
        const reason: ExploreSagaRecommendationReason = {
          kind: 'author',
          seed: favoriteAuthors[i].name,
        };
        if (res.status === 'fulfilled') {
          for (const item of res.value.items) {
            if (!excludedKeys.has(item.normalizedKey)) {
              collected.push({ ...item, reason });
            }
          }
        }
      }

      const rootGenreIds: RootGenreId[] = [];
      const genreLabelByRoot = new Map<RootGenreId, string>();
      for (const genre of tasteProfile.topGenres) {
        const rootId = resolveRootGenreId(genre.name);
        if (!rootId) continue;
        if (!genreLabelByRoot.has(rootId)) {
          rootGenreIds.push(rootId);
          genreLabelByRoot.set(rootId, genre.name);
        }
      }

      const curatedSeeds = selectCuratedSagasForGenres(
        rootGenreIds,
        lang,
        MAX_CURATED_GENRE_SEEDS,
        excludedKeys
      );
      if (curatedSeeds.length > 0 && !options.signal?.aborted) {
        const resolved = await this.resolveCuratedSeeds(
          curatedSeeds,
          (seed) => ({
            kind: 'genre',
            seed:
              genreLabelByRoot.get(seed.rootGenreId) ??
              resolveRootGenreLabel(seed.rootGenreId, lang),
          }),
          excludedKeys,
          now,
          options.signal
        );
        collected.push(...resolved);
      }
    }

    const preliminaryMerged = mergeExploreSagaItems(collected).filter(isMultiVolumeSaga);
    if (preliminaryMerged.length < MIN_PERSONALIZED_SAGAS && !options.signal?.aborted) {
      const fallbackExcluded = new Set<string>(excludedKeys);
      for (const item of preliminaryMerged) {
        fallbackExcluded.add(item.normalizedKey);
      }
      const needed = Math.max(0, TARGET_FALLBACK_SAGAS - preliminaryMerged.length);
      const fallbackSeeds = selectCuratedSagasForGenres([], lang, needed, fallbackExcluded);
      const resolvedFallback = await this.resolveCuratedSeeds(
        fallbackSeeds,
        (seed) => ({ kind: 'curated', seed: seed.query }),
        fallbackExcluded,
        now,
        options.signal
      );
      collected.push(...resolvedFallback);
    }

    const merged = mergeExploreSagaItems(collected).filter(isMultiVolumeSaga);
    if (merged.length === 0) {
      return { items: [], origin: 'empty', fetchedAt: now };
    }

    const withCovers = await this.applyCoverBackfill(merged, { signal: options.signal });
    this.sessionCache.set(sessionKey, withCovers);
    void this.metadataCache.set('explore', RECOMMENDED_SAGAS_CACHE_KEY, withCovers, lang, ttlMs);
    return { items: withCovers, origin: 'network', fetchedAt: now };
  }

  private async applyCoverBackfill(
    sagas: readonly ExploreSagaItem[],
    options: { signal?: AbortSignal } = {}
  ): Promise<ExploreSagaItem[]> {
    const localFilled = backfillSagaCoversFromLibrary(sagas, this.booksService.books());
    if (this.appPreferences.offlineMode() || options.signal?.aborted) {
      return localFilled;
    }
    return backfillSagaCoversRemotely(localFilled, {
      signal: options.signal,
      preferredLang: this.preferredLang(),
    });
  }

  private async resolveCuratedSeeds(
    seeds: readonly CuratedSagaSeed[],
    buildReason: (seed: CuratedSagaSeed) => ExploreSagaRecommendationReason,
    excludedKeys: ReadonlySet<string>,
    fetchedAt: number,
    signal?: AbortSignal
  ): Promise<ExploreSagaItem[]> {
    const settled = await Promise.allSettled(
      seeds.map((seed) => this.seriesLookup.lookupSeries(seed.query, seed.authorHint, signal))
    );
    const items: ExploreSagaItem[] = [];
    for (let i = 0; i < settled.length; i++) {
      const res = settled[i];
      if (res.status !== 'fulfilled' || res.value.candidates.length === 0) continue;
      const item = mapSagaCandidateToExploreSagaItem(
        res.value.candidates[0],
        buildReason(seeds[i]),
        fetchedAt
      );
      if (!excludedKeys.has(item.normalizedKey)) {
        items.push(item);
      }
    }
    return items;
  }

  async hydrateSagaVolumes(
    saga: ExploreSagaItem,
    options: { signal?: AbortSignal } = {}
  ): Promise<ExploreSagaItem> {
    if (this.appPreferences.offlineMode() || options.signal?.aborted) {
      return saga;
    }
    return hydrateExploreSagaVolumes(saga, {
      ...options,
      preferredLang: this.preferredLang(),
    });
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

      const totalPages = Math.max(1, Math.round(volume.totalPages ?? 0));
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
