import { Injectable, inject } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import type { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import { SeriesService } from '@domain/series/services/series.service';
import { SeriesMetadataLookupService } from '../../series/services/series-metadata-lookup.service';
import type { ReaderTasteProfile } from '../models/explore-recommendations.model';
import type {
  ExploreSagaImportOptions,
  ExploreSagaImportResult,
  ExploreSagaItem,
  ExploreSagaSearchResult,
} from '../models/explore-saga.model';
import { isValidExploreSagaItemArray } from '../schemas/explore-saga.schema';
import {
  fetchOpenLibraryAuthorSagas,
  fetchWikidataAuthorSagas,
  hydrateExploreSagaVolumes,
  mapSagaCandidateToExploreSagaItem,
  mergeExploreSagaItems,
} from '../utils/explore-saga-providers.utils';
import { importSagaToLibrary } from './explore-saga-import.utils';
import { ExploreSagaRecommendationsController } from './explore-saga-recommendations.controller';
import { applyCoverBackfill } from './explore-saga-resolution.utils';

const DAY_MS = 24 * 60 * 60 * 1000;
const SAGA_CACHE_TTL_MS = 14 * DAY_MS;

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
  private readonly recommendationsController = new ExploreSagaRecommendationsController(this);
  public readonly appPreferences = inject(AppPreferencesService);
  private readonly i18n = inject(I18nService);
  public readonly metadataCache = inject(MetadataCacheService);
  public readonly seriesLookup = inject(SeriesMetadataLookupService);
  public readonly seriesService = inject(SeriesService);
  public readonly booksService = inject(BooksService);

  public readonly sessionCache = new Map<string, readonly ExploreSagaItem[]>();

  clearSessionCache(): void {
    this.sessionCache.clear();
  }

  public preferredLang(): 'es' | 'en' {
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

    const withCovers = await applyCoverBackfill(
      this.booksService.books(),
      this.appPreferences.offlineMode(),
      this.preferredLang(),
      merged,
      { signal: options.signal }
    );
    this.sessionCache.set(cacheKey, withCovers);
    void this.metadataCache.set('saga', cacheKey, withCovers, lang, SAGA_CACHE_TTL_MS);
    return { items: withCovers, origin: 'network', fetchedAt: now };
  }

  async loadRecommendedSagas(
    tasteProfile: ReaderTasteProfile,
    existingBooks: readonly Book[],
    options: { forceRefresh?: boolean; signal?: AbortSignal } = {}
  ): Promise<ExploreSagaSearchResult> {
    return this.recommendationsController.loadRecommendedSagas(
      tasteProfile,
      existingBooks,
      options
    );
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
    return importSagaToLibrary(
      this.booksService,
      this.seriesService,
      saga,
      selectedVolumeIds,
      options
    );
  }
}
