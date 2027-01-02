import type { Book } from '@domain/books/models/book.model';
import {
  resolveRootGenreId,
  resolveRootGenreLabel,
  type RootGenreId,
} from '@domain/books/utils/genre-taxonomy.utils';
import type { ReaderTasteProfile } from '../models/explore-recommendations.model';
import type {
  ExploreSagaItem,
  ExploreSagaRecommendationReason,
  ExploreSagaSearchResult,
} from '../models/explore-saga.model';
import { isValidExploreSagaItemArray } from '../schemas/explore-saga.schema';
import { selectCuratedSagasForGenres } from '../utils/curated-sagas-by-genre.data';
import { mergeExploreSagaItems } from '../utils/explore-saga-providers.utils';
import { getExploreTtlMs } from './explore-discovery.service';
import { applyCoverBackfill, resolveCuratedSeeds } from './explore-saga-resolution.utils';

import type { ExploreSagaService } from './explore-saga.service';

const RECOMMENDED_SAGAS_CACHE_KEY = 'sagas:recommended:v2';
const MAX_AUTHOR_SEEDS = 2;
const MAX_CURATED_GENRE_SEEDS = 6;
const MIN_PERSONALIZED_SAGAS = 4;
const TARGET_FALLBACK_SAGAS = 8;

function isMultiVolumeSaga(item: ExploreSagaItem): boolean {
  return item.volumes.length >= 2 || (item.expectedVolumes ?? 0) >= 2;
}

export class ExploreSagaRecommendationsController {
  constructor(private readonly owner: ExploreSagaService) {}

  async loadRecommendedSagas(
    tasteProfile: ReaderTasteProfile,
    _existingBooks: readonly Book[],
    options: { forceRefresh?: boolean; signal?: AbortSignal } = {}
  ): Promise<ExploreSagaSearchResult> {
    const lang = this.owner.preferredLang();
    const frequency = this.owner.appPreferences.exploreRefreshFrequency();
    const ttlMs = getExploreTtlMs(frequency);
    const sessionKey = `${RECOMMENDED_SAGAS_CACHE_KEY}:${lang}`;

    if (!options.forceRefresh) {
      const sessionHit = this.owner.sessionCache.get(sessionKey);
      if (sessionHit && sessionHit.length > 0) {
        return { items: sessionHit, origin: 'cache', fetchedAt: sessionHit[0].fetchedAt };
      }

      const cached = await this.owner.metadataCache.get<ExploreSagaItem[]>(
        'explore',
        RECOMMENDED_SAGAS_CACHE_KEY,
        lang,
        isValidExploreSagaItemArray
      );
      if (cached && cached.length > 0) {
        this.owner.sessionCache.set(sessionKey, cached);
        return { items: cached, origin: 'cache', fetchedAt: cached[0].fetchedAt };
      }
    }

    if (this.owner.appPreferences.offlineMode() || ttlMs === 0) {
      return { items: [], origin: 'offline', fetchedAt: Date.now() };
    }

    const excludedKeys = new Set<string>();
    for (const saga of this.owner.seriesService.sagas()) {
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
          this.owner.loadAuthorSagas(author.name, { signal: options.signal })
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
        const resolved = await resolveCuratedSeeds(
          this.owner.seriesLookup,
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
      const resolvedFallback = await resolveCuratedSeeds(
        this.owner.seriesLookup,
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

    const withCovers = await applyCoverBackfill(
      this.owner.booksService.books(),
      this.owner.appPreferences.offlineMode(),
      this.owner.preferredLang(),
      merged,
      { signal: options.signal }
    );
    this.owner.sessionCache.set(sessionKey, withCovers);
    void this.owner.metadataCache.set(
      'explore',
      RECOMMENDED_SAGAS_CACHE_KEY,
      withCovers,
      lang,
      ttlMs
    );
    return { items: withCovers, origin: 'network', fetchedAt: now };
  }
}
