import type { Book } from '@domain/books/models/book.model';
import { ROOT_GENRE_DEFINITIONS } from '@domain/books/utils/genre-taxonomy.data';
import {
  resolveRootGenreId,
  resolveRootGenreLabel,
} from '@domain/books/utils/genre-taxonomy.utils';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import type { ExploreBookItem } from '../models/explore.model';
import type {
  LocalAuthorCacheEntry,
  RankedGenreScore,
  ReaderTasteProfile,
} from '../models/explore-recommendations.model';

export const COLD_START_MIN_BOOKS = 2;
export const FAVORITE_AUTHOR_MIN_RATING = 4;
export const FAVORITE_AUTHOR_MIN_COMPLETED = 2;
const MAX_TOP_GENRES = 8;
const MAX_FAVORITE_AUTHORS = 8;
const MAX_LOCAL_AUTHOR_CACHE = 200;

interface MutableGenreAgg {
  name: string;
  normalizedName: string;
  score: number;
  bookCount: number;
}

interface MutableAuthorAgg {
  name: string;
  normalizedName: string;
  bookCount: number;
  completedCount: number;
  ratedCount: number;
  ratingSum: number;
  score: number;
}

function compareAscii(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function normalizeBookIsbn(isbn?: string | null): string {
  if (!isbn) return '';
  return isbn.replace(/[-\s]/g, '').toUpperCase();
}

export function normalizeKeySegment(value?: string | null): string {
  if (!value) return '';
  return normalizeSearchText(value)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function buildTitleAuthorKey(title: string, author: string): string {
  const titleKey = normalizeKeySegment(title);
  const authorKey = normalizeKeySegment(author);
  return `ta:${titleKey}::${authorKey}`;
}

export function isBookExcluded(
  item: Pick<ExploreBookItem, 'isbn' | 'title' | 'author' | 'authors'>,
  exclusionSet: ReadonlySet<string>
): boolean {
  if (exclusionSet.size === 0) return false;

  const isbnKey = normalizeBookIsbn(item.isbn);
  if (isbnKey && exclusionSet.has(`isbn:${isbnKey}`)) {
    return true;
  }

  const primaryAuthor = item.authors[0] ?? item.author;
  if (primaryAuthor && exclusionSet.has(buildTitleAuthorKey(item.title, primaryAuthor))) {
    return true;
  }

  if (item.author && item.author !== primaryAuthor) {
    if (exclusionSet.has(buildTitleAuthorKey(item.title, item.author))) {
      return true;
    }
  }

  if (exclusionSet.has(buildTitleAuthorKey(item.title, ''))) {
    return true;
  }

  return false;
}

function computeBookTasteWeight(book: Book): number {
  let weight = 0;
  switch (book.status) {
    case 'completed':
      weight = 3;
      break;
    case 'reading':
      weight = 2;
      break;
    case 'pending':
      weight = 0.5;
      break;
    case 'abandoned':
    case 'discarded':
      return 0;
  }

  if (typeof book.rating === 'number' && Number.isFinite(book.rating) && book.rating > 0) {
    if (book.rating >= 4.5) {
      weight += 3;
    } else if (book.rating >= 4) {
      weight += 2;
    } else if (book.rating <= 2) {
      weight = Math.max(0, weight - 1.5);
    }
  }

  return weight;
}

function buildTasteSignature(
  topGenres: readonly RankedGenreScore[],
  favoriteAuthors: readonly LocalAuthorCacheEntry[]
): string {
  const genrePart = topGenres
    .slice(0, 2)
    .map((g) => g.normalizedName.replace(/[^a-z0-9]+/g, '-'))
    .filter(Boolean)
    .join(',');
  const authorPart = favoriteAuthors
    .slice(0, 1)
    .map((a) => a.normalizedName.replace(/[^a-z0-9]+/g, '-'))
    .filter(Boolean)
    .join(',');

  const raw = `g:${genrePart || 'none'}|a:${authorPart || 'none'}`;
  return raw.slice(0, 300);
}

/**
 * Pure single-pass O(N) reader taste analyzer over the user's library.
 * - Never mutates inputs or signals.
 * - Never invokes Intl.* or localeCompare inside loops.
 * - Includes ALL books (including `discarded`) in `exclusionSet`.
 */
export function buildReaderTasteProfile(books: readonly Book[]): ReaderTasteProfile {
  const exclusionSet = new Set<string>();
  const genreMap = new Map<string, MutableGenreAgg>();
  const authorMap = new Map<string, MutableAuthorAgg>();
  let eligibleBooksCount = 0;

  for (let i = 0; i < books.length; i++) {
    const book = books[i];
    const normalizedIsbn = normalizeBookIsbn(book.isbn);
    if (normalizedIsbn) {
      exclusionSet.add(`isbn:${normalizedIsbn}`);
    }
    if (book.title) {
      exclusionSet.add(buildTitleAuthorKey(book.title, book.author ?? ''));
    }

    const isExcludedStatus = book.status === 'discarded' || book.status === 'abandoned';
    const hasValidRating =
      typeof book.rating === 'number' && Number.isFinite(book.rating) && book.rating > 0;

    if (!isExcludedStatus && (book.status === 'completed' || hasValidRating)) {
      eligibleBooksCount += 1;
    }

    const weight = computeBookTasteWeight(book);

    const rawAuthor = book.author?.trim();
    if (rawAuthor) {
      const authorKey = normalizeKeySegment(rawAuthor);
      if (authorKey) {
        let authorAgg = authorMap.get(authorKey);
        if (!authorAgg) {
          authorAgg = {
            name: rawAuthor,
            normalizedName: authorKey,
            bookCount: 0,
            completedCount: 0,
            ratedCount: 0,
            ratingSum: 0,
            score: 0,
          };
          authorMap.set(authorKey, authorAgg);
        }
        authorAgg.bookCount += 1;
        if (book.status === 'completed') {
          authorAgg.completedCount += 1;
        }
        if (hasValidRating && !isExcludedStatus) {
          authorAgg.ratedCount += 1;
          authorAgg.ratingSum += book.rating as number;
        }
        if (!isExcludedStatus) {
          authorAgg.score += weight;
        }
      }
    }

    if (!isExcludedStatus && weight > 0 && Array.isArray(book.genre)) {
      const seenBookGenres = new Set<string>();
      for (let g = 0; g < book.genre.length; g++) {
        const rawGenre = book.genre[g]?.trim();
        if (!rawGenre) continue;
        const rootId = resolveRootGenreId(rawGenre);
        const genreKey = rootId ? rootId : normalizeKeySegment(rawGenre);
        if (!genreKey || seenBookGenres.has(genreKey)) continue;
        seenBookGenres.add(genreKey);

        let genreAgg = genreMap.get(genreKey);
        if (!genreAgg) {
          genreAgg = {
            name: rootId ? resolveRootGenreLabel(rootId, 'en') : rawGenre,
            normalizedName: genreKey,
            score: 0,
            bookCount: 0,
          };
          genreMap.set(genreKey, genreAgg);
        }
        genreAgg.bookCount += 1;
        genreAgg.score += weight;
      }
    }
  }

  const topGenres: RankedGenreScore[] = Array.from(genreMap.values())
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.bookCount !== a.bookCount) return b.bookCount - a.bookCount;
      return compareAscii(a.normalizedName, b.normalizedName);
    })
    .slice(0, MAX_TOP_GENRES)
    .map((entry) => ({
      name: entry.name,
      normalizedName: entry.normalizedName,
      score: entry.score,
      bookCount: entry.bookCount,
    }));

  const allAuthors: LocalAuthorCacheEntry[] = Array.from(authorMap.values())
    .map((agg) => {
      const averageRating = agg.ratedCount > 0 ? agg.ratingSum / agg.ratedCount : 0;
      const isFavorite =
        agg.score > 0 &&
        (averageRating >= FAVORITE_AUTHOR_MIN_RATING ||
          agg.completedCount >= FAVORITE_AUTHOR_MIN_COMPLETED);
      return {
        name: agg.name,
        normalizedName: agg.normalizedName,
        bookCount: agg.bookCount,
        completedCount: agg.completedCount,
        ratedCount: agg.ratedCount,
        averageRating: Math.round(averageRating * 100) / 100,
        score: agg.score,
        isFavorite,
      };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.completedCount !== a.completedCount) return b.completedCount - a.completedCount;
      if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
      if (b.bookCount !== a.bookCount) return b.bookCount - a.bookCount;
      return compareAscii(a.normalizedName, b.normalizedName);
    });

  const localAuthorCache = allAuthors.slice(0, MAX_LOCAL_AUTHOR_CACHE);
  const favoriteAuthors = allAuthors
    .filter((entry) => entry.isFavorite)
    .slice(0, MAX_FAVORITE_AUTHORS);

  const signature = buildTasteSignature(topGenres, favoriteAuthors);

  return {
    totalBooks: books.length,
    eligibleBooksCount,
    isColdStart: eligibleBooksCount < COLD_START_MIN_BOOKS,
    topGenres,
    favoriteAuthors,
    localAuthorCache,
    exclusionSet,
    signature,
  };
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Selects root genres with 0 (or the fewest) books in the user's library,
 * deterministically rotated by week index so discovery feels fresh without cache thrashing.
 */
export function computeUnderrepresentedGenres(
  profile: ReaderTasteProfile,
  locale: 'es' | 'en',
  maxCount = 3,
  rotationSeed?: number
): RankedGenreScore[] {
  const counts = new Map<string, number>();
  for (const genre of profile.topGenres) {
    counts.set(genre.normalizedName, genre.bookCount);
  }

  const weekSeed = rotationSeed ?? Math.floor(Date.now() / WEEK_MS);
  const candidates = ROOT_GENRE_DEFINITIONS.map((def) => ({
    id: def.id,
    name: locale === 'es' ? def.es : def.en,
    bookCount: counts.get(def.id) ?? 0,
  }));

  const grouped = new Map<number, typeof candidates>();
  for (const candidate of candidates) {
    const bucket = grouped.get(candidate.bookCount);
    if (bucket) {
      bucket.push(candidate);
    } else {
      grouped.set(candidate.bookCount, [candidate]);
    }
  }

  const sortedCounts = Array.from(grouped.keys()).sort((a, b) => a - b);
  const ordered: typeof candidates = [];
  for (const count of sortedCounts) {
    const bucket = grouped.get(count)!;
    const offset = bucket.length > 0 ? Math.abs(weekSeed) % bucket.length : 0;
    for (let i = 0; i < bucket.length; i++) {
      ordered.push(bucket[(i + offset) % bucket.length]);
    }
  }

  return ordered.slice(0, Math.max(0, maxCount)).map((item) => ({
    name: item.name,
    normalizedName: item.id,
    score: 0,
    bookCount: item.bookCount,
  }));
}
