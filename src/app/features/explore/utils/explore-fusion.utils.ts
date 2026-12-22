import {
  normalizeTextForComparison,
  stripEditionNoise,
} from '../../books/utils/metadata-fusion.utils';
import type { ExploreBookItem, ExploreResolvedLanguage } from '../models/explore.model';
import { MAX_EXPLORE_FEED_ITEMS, MAX_EXPLORE_GENRES } from '../schemas/explore.schema';
import { normalizeBookLanguageCode } from './author-bibliography.utils';
import { normalizeExploreGenreKey } from './explore-genre-normalization.utils';

const LEADING_ARTICLE_REGEX = /^(?:el|la|los|las|un|una|unos|unas|the|a|an)\s+(.{3,})$/;

function normalizeIsbnKey(isbn?: string): string | null {
  if (!isbn) return null;
  const cleaned = isbn.replace(/[-\s]/g, '').toUpperCase();
  return cleaned.length >= 10 ? `isbn:${cleaned}` : null;
}

function normalizeWorkKey(workKey?: string): string | null {
  if (!workKey) return null;
  const cleaned = workKey.trim();
  return cleaned.startsWith('/works/') ? `work:${cleaned}` : null;
}

function normalizeTitleAuthorKey(item: ExploreBookItem): string | null {
  const cleanedTitle = normalizeTextForComparison(stripEditionNoise(item.title));
  const articleMatch = LEADING_ARTICLE_REGEX.exec(cleanedTitle);
  const titleKey = articleMatch ? articleMatch[1] : cleanedTitle;
  const primaryAuthor = item.authors[0] ?? item.author;
  const authorKey = normalizeTextForComparison(primaryAuthor);
  if (!titleKey || !authorKey) return null;
  return `ta:${titleKey}::${authorKey}`;
}

function coverQualityScore(url?: string): number {
  if (!url) return 0;
  if (url.includes('covers.openlibrary.org')) {
    if (url.endsWith('-L.jpg')) return 4;
    if (url.endsWith('-M.jpg')) return 3;
    return 1;
  }
  if (url.includes('books.google.com')) {
    if (url.includes('zoom=3') || url.includes('zoom=2')) return 4;
    if (url.includes('smallThumbnail')) return 1;
    return 3;
  }
  return 3;
}

function selectBestCoverUrl(existing?: string, incoming?: string): string | undefined {
  if (!existing) return incoming;
  if (!incoming) return existing;
  return coverQualityScore(incoming) > coverQualityScore(existing) ? incoming : existing;
}

function matchesPreferredLanguage(item: ExploreBookItem, preferredLanguage?: string): boolean {
  if (!preferredLanguage || preferredLanguage === 'global') return false;
  const normalizedPreferred = normalizeBookLanguageCode(preferredLanguage);
  const normalizedItem = normalizeBookLanguageCode(item.language);
  return normalizedPreferred !== null && normalizedItem === normalizedPreferred;
}

function selectBestTitle(existing: string, incoming: string): string {
  const existingCleaned = stripEditionNoise(existing);
  const incomingCleaned = stripEditionNoise(incoming);
  if (existing.length > existingCleaned.length && incoming.length === incomingCleaned.length) {
    return incoming;
  }
  return existing || incoming;
}

function selectBestSynopsis(
  existing: ExploreBookItem,
  incoming: ExploreBookItem,
  preferredLanguage?: string
): string | undefined {
  const eSyn = existing.synopsis?.trim();
  const iSyn = incoming.synopsis?.trim();
  if (!eSyn && !iSyn) return undefined;
  if (eSyn && !iSyn) return eSyn;
  if (!eSyn && iSyn) return iSyn;

  if (preferredLanguage && preferredLanguage !== 'global') {
    const eMatches = matchesPreferredLanguage(existing, preferredLanguage);
    const iMatches = matchesPreferredLanguage(incoming, preferredLanguage);
    if (eMatches && !iMatches) return eSyn;
    if (iMatches && !eMatches) return iSyn;
  }

  return (iSyn?.length ?? 0) > (eSyn?.length ?? 0) ? iSyn : eSyn;
}

function selectRealisticPageCount(existing?: number, incoming?: number): number | undefined {
  if (existing && existing > 1) return existing;
  if (incoming && incoming > 1) return incoming;
  return existing ?? incoming;
}

function selectEarliestYear(existing?: number, incoming?: number): number | undefined {
  if (existing && incoming) return Math.min(existing, incoming);
  return existing ?? incoming;
}

function mergeGenres(
  existingGenres?: readonly string[],
  incomingGenres?: readonly string[]
): string[] | undefined {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const genre of [...(existingGenres ?? []), ...(incomingGenres ?? [])]) {
    const trimmed = genre.trim();
    if (!trimmed) continue;
    const key = normalizeExploreGenreKey(trimmed);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(trimmed);
    if (merged.length >= MAX_EXPLORE_GENRES) break;
  }
  return merged.length > 0 ? merged : undefined;
}

export function mergeExploreBookItems(
  existing: ExploreBookItem,
  incoming: ExploreBookItem,
  preferredLanguage?: string
): ExploreBookItem {
  const genres = mergeGenres(existing.genres, incoming.genres);
  const preferIncomingLanguage =
    matchesPreferredLanguage(incoming, preferredLanguage) &&
    !matchesPreferredLanguage(existing, preferredLanguage);
  const language = preferIncomingLanguage
    ? incoming.language
    : (existing.language ?? incoming.language);
  const title = preferIncomingLanguage
    ? selectBestTitle(incoming.title, existing.title)
    : selectBestTitle(existing.title, incoming.title);
  const coverUrl = preferIncomingLanguage
    ? (incoming.coverUrl ?? selectBestCoverUrl(existing.coverUrl, incoming.coverUrl))
    : selectBestCoverUrl(existing.coverUrl, incoming.coverUrl);

  return {
    ...existing,
    title,
    author: existing.author || incoming.author,
    authors: existing.authors.length > 0 ? existing.authors : incoming.authors,
    isbn: existing.isbn ?? incoming.isbn,
    workKey: existing.workKey ?? incoming.workKey,
    publisher: existing.publisher ?? incoming.publisher,
    publicationYear: selectEarliestYear(existing.publicationYear, incoming.publicationYear),
    totalPages: selectRealisticPageCount(existing.totalPages, incoming.totalPages),
    coverUrl,
    synopsis: selectBestSynopsis(existing, incoming, preferredLanguage),
    language,
    genres,
    rank: existing.rank ?? incoming.rank,
    trendScore: Math.max(existing.trendScore ?? 0, incoming.trendScore ?? 0) || undefined,
  };
}

function registerItemKeys(
  item: ExploreBookItem,
  index: number,
  byIsbn: Map<string, number>,
  byWorkKey: Map<string, number>,
  byTitleAuthor: Map<string, number>
): void {
  const isbnKey = normalizeIsbnKey(item.isbn);
  if (isbnKey && !byIsbn.has(isbnKey)) byIsbn.set(isbnKey, index);
  const workKey = normalizeWorkKey(item.workKey);
  if (workKey && !byWorkKey.has(workKey)) byWorkKey.set(workKey, index);
  const taKey = normalizeTitleAuthorKey(item);
  if (taKey && !byTitleAuthor.has(taKey)) byTitleAuthor.set(taKey, index);
}

/**
 * Collapses duplicate editions across Open Library and Google Books in O(N) time
 * using ISBN, Open Library workKey, and edition-stripped title+author hash maps.
 */
export function deduplicateExploreBooks(
  items: readonly ExploreBookItem[],
  limit = MAX_EXPLORE_FEED_ITEMS,
  preferredLanguage?: ExploreResolvedLanguage
): ExploreBookItem[] {
  const maxItems = Math.min(Math.max(1, limit), MAX_EXPLORE_FEED_ITEMS);
  const slots: ExploreBookItem[] = [];
  const byIsbn = new Map<string, number>();
  const byWorkKey = new Map<string, number>();
  const byTitleAuthor = new Map<string, number>();

  for (const item of items) {
    const isbnKey = normalizeIsbnKey(item.isbn);
    const workKey = normalizeWorkKey(item.workKey);
    const taKey = normalizeTitleAuthorKey(item);

    const existingIndex =
      (isbnKey ? byIsbn.get(isbnKey) : undefined) ??
      (workKey ? byWorkKey.get(workKey) : undefined) ??
      (taKey ? byTitleAuthor.get(taKey) : undefined);

    if (existingIndex !== undefined) {
      const merged = mergeExploreBookItems(slots[existingIndex], item, preferredLanguage);
      slots[existingIndex] = merged;
      registerItemKeys(merged, existingIndex, byIsbn, byWorkKey, byTitleAuthor);
      continue;
    }

    if (slots.length >= maxItems) {
      continue;
    }

    const index = slots.length;
    slots.push(item);
    registerItemKeys(item, index, byIsbn, byWorkKey, byTitleAuthor);
  }

  return slots.map((item, index) =>
    item.rank !== undefined ? item : { ...item, rank: index + 1 }
  );
}
