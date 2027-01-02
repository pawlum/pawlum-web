import type { ExploreBookItem } from '../models/explore.model';
import type {
  ExploreRecommendationReason,
  ReaderTasteProfile,
  RecommendedExploreBookItem,
} from '../models/explore-recommendations.model';
import { fetchAuthorWorks, fetchOpenLibraryTrending } from '../utils/explore-providers.utils';
import {
  buildTitleAuthorKey,
  isBookExcluded,
  normalizeBookIsbn,
} from '../utils/reader-taste-profile.utils';

const SEED_FETCH_LIMIT = 15;
const MAX_FAVORITE_AUTHOR_SEEDS = 3;
const MAX_TOP_GENRE_SEEDS = 2;

export function getItemDedupKey(item: ExploreBookItem): string {
  const isbn = normalizeBookIsbn(item.isbn);
  if (isbn) return `isbn:${isbn}`;
  return buildTitleAuthorKey(item.title, item.authors[0] ?? item.author);
}

export function interleaveBuckets(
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

export function buildSeedTasks(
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

export function filterExcluded(
  items: readonly RecommendedExploreBookItem[],
  exclusionSet: ReadonlySet<string>
): RecommendedExploreBookItem[] {
  return items.filter((item) => !isBookExcluded(item, exclusionSet));
}
