import { parseAppleBooksSearchResponse } from '../../books/schemas/metadata/apple-books.schema';
import {
  PRIMARY_METADATA_TIMEOUT_MS,
  SECONDARY_METADATA_TIMEOUT_MS,
  fetchJsonWithTimeout,
} from '../../books/utils/metadata-providers.utils';
import type { ExploreBookItem, ExploreResolvedLanguage } from '../models/explore.model';
import {
  MAX_EXPLORE_FEED_ITEMS,
  parseGoogleBooksExploreResponse,
  parseOpenLibraryExploreSearchResponse,
} from '../schemas/explore.schema';
import { deduplicateExploreBooks } from './explore-fusion.utils';
import {
  OPEN_LIBRARY_SEARCH_FIELDS,
  strictFilterByLanguage,
  toOpenLibraryLangCode,
  type ExploreFetchOptions,
} from './explore-providers-common.utils';

export async function fetchAppleBooksExploreSearch(
  query: string,
  options: ExploreFetchOptions = {}
): Promise<ExploreBookItem[]> {
  const cleanedQuery = query.trim();
  if (!cleanedQuery) {
    return [];
  }
  const language = options.language ?? 'global';
  const effectiveLang: 'es' | 'en' = language === 'en' ? 'en' : 'es';
  const country = effectiveLang === 'es' ? 'es' : 'us';
  const limit = Math.min(Math.max(1, options.limit ?? 25), MAX_EXPLORE_FEED_ITEMS);
  const url =
    `https://itunes.apple.com/search?term=${encodeURIComponent(cleanedQuery)}` +
    `&country=${country}&media=ebook&entity=ebook&limit=${limit}`;
  const payload = await fetchJsonWithTimeout(url, SECONDARY_METADATA_TIMEOUT_MS, options.signal);
  const candidates = parseAppleBooksSearchResponse(payload, effectiveLang);
  return candidates.slice(0, limit).map((candidate) => {
    const authors = candidate.author ? [candidate.author] : [];
    return {
      id: candidate.id,
      title: candidate.title,
      author: candidate.author,
      authors,
      ...(candidate.isbn ? { isbn: candidate.isbn } : {}),
      ...(candidate.publisher ? { publisher: candidate.publisher } : {}),
      ...(candidate.publicationYear ? { publicationYear: candidate.publicationYear } : {}),
      ...(candidate.totalPages ? { totalPages: candidate.totalPages } : {}),
      ...(candidate.coverUrl ? { coverUrl: candidate.coverUrl } : {}),
      ...(candidate.synopsis ? { synopsis: candidate.synopsis } : {}),
      ...(candidate.genre && candidate.genre.length > 0 ? { genres: candidate.genre } : {}),
      language: candidate.language ?? effectiveLang,
      source: 'applebooks' as const,
    };
  });
}

export async function fetchGoogleBooksPopularFallback(
  language: ExploreResolvedLanguage,
  limit: number,
  signal?: AbortSignal
): Promise<ExploreBookItem[]> {
  const gbQuery = language === 'es' ? 'novela OR ficcion' : 'bestseller fiction';
  const gbMax = Math.min(40, limit);
  const gbLangParam = language === 'global' ? '' : `&langRestrict=${language}`;
  const url =
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(gbQuery)}` +
    `&orderBy=relevance&printType=books&maxResults=${gbMax}${gbLangParam}`;
  const payload = await fetchJsonWithTimeout(url, SECONDARY_METADATA_TIMEOUT_MS, signal);
  const items = parseGoogleBooksExploreResponse(payload, gbMax);
  if (language !== 'global') {
    return strictFilterByLanguage(items, language);
  }
  return items;
}

export async function fetchLocalizedTrending(
  language: 'es' | 'en',
  limit: number,
  signal?: AbortSignal
): Promise<ExploreBookItem[]> {
  const olLang = toOpenLibraryLangCode(language) ?? 'spa';
  const currentYear = new Date().getUTCFullYear();
  const startYear = currentYear - 4;
  const olQuery = `language:${olLang} first_publish_year:[${startYear} TO ${currentYear}]`;
  const olUrl =
    `https://openlibrary.org/search.json?q=${encodeURIComponent(olQuery)}` +
    `&sort=readinglog&limit=${limit}&fields=${OPEN_LIBRARY_SEARCH_FIELDS}`;
  const appleQuery = language === 'es' ? 'novela' : 'bestseller';

  const [olResult, gbResult, appleResult] = await Promise.allSettled([
    fetchJsonWithTimeout(olUrl, PRIMARY_METADATA_TIMEOUT_MS, signal).then((payload) =>
      parseOpenLibraryExploreSearchResponse(payload, limit)
    ),
    fetchGoogleBooksPopularFallback(language, limit, signal),
    fetchAppleBooksExploreSearch(appleQuery, { language, limit: Math.min(30, limit), signal }),
  ]);

  const combined = [
    ...(appleResult.status === 'fulfilled' ? appleResult.value : []),
    ...(gbResult.status === 'fulfilled' ? gbResult.value : []),
    ...(olResult.status === 'fulfilled' ? olResult.value : []),
  ];

  const strictFiltered = strictFilterByLanguage(combined, language);
  if (strictFiltered.length > 0) {
    return deduplicateExploreBooks(strictFiltered, limit, language).map((item, index) => ({
      ...item,
      rank: index + 1,
    }));
  }

  return [];
}
