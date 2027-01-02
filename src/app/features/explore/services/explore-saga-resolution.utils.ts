import type { Book } from '@domain/books/models/book.model';
import type { SeriesMetadataLookupService } from '../../series/services/series-metadata-lookup.service';
import type {
  ExploreSagaItem,
  ExploreSagaRecommendationReason,
} from '../models/explore-saga.model';
import type { CuratedSagaSeed } from '../utils/curated-sagas-by-genre.data';
import {
  backfillSagaCoversFromLibrary,
  backfillSagaCoversRemotely,
  mapSagaCandidateToExploreSagaItem,
} from '../utils/explore-saga-providers.utils';

export async function applyCoverBackfill(
  books: readonly Book[],
  offline: boolean,
  preferredLang: 'es' | 'en',
  sagas: readonly ExploreSagaItem[],
  options: { signal?: AbortSignal } = {}
): Promise<ExploreSagaItem[]> {
  const localFilled = backfillSagaCoversFromLibrary(sagas, books);
  if (offline || options.signal?.aborted) {
    return localFilled;
  }
  return backfillSagaCoversRemotely(localFilled, {
    signal: options.signal,
    preferredLang: preferredLang,
  });
}

export async function resolveCuratedSeeds(
  seriesLookup: SeriesMetadataLookupService,
  seeds: readonly CuratedSagaSeed[],
  buildReason: (seed: CuratedSagaSeed) => ExploreSagaRecommendationReason,
  excludedKeys: ReadonlySet<string>,
  fetchedAt: number,
  signal?: AbortSignal
): Promise<ExploreSagaItem[]> {
  const settled = await Promise.allSettled(
    seeds.map((seed) => seriesLookup.lookupSeries(seed.query, seed.authorHint, signal))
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
