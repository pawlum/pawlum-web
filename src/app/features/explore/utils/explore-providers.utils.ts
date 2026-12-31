import {
  PRIMARY_METADATA_TIMEOUT_MS,
  SECONDARY_METADATA_TIMEOUT_MS,
  fetchJsonWithTimeout,
} from '../../books/utils/metadata-providers.utils';
import type { ExploreBookItem } from '../models/explore.model';
import {
  MAX_EXPLORE_FEED_ITEMS,
  parseGoogleBooksExploreResponse,
  parseOpenLibraryExploreSearchResponse,
  parseOpenLibraryTrendingResponse,
} from '../schemas/explore.schema';
import { deduplicateExploreBooks } from './explore-fusion.utils';
import {
  formatGoogleBooksSubjectQuery,
  formatOpenLibrarySubjectQuery,
} from './explore-genre-normalization.utils';
import {
  OPEN_LIBRARY_SEARCH_FIELDS,
  strictFilterByLanguage,
  toOpenLibraryLangCode,
  type ExploreFetchOptions,
} from './explore-providers-common.utils';
import {
  fetchGoogleBooksPopularFallback,
  fetchLocalizedTrending,
} from './explore-providers-localized.utils';

export { deduplicateExploreBooks } from './explore-fusion.utils';
export {
  resolveExploreLanguage,
  strictFilterByLanguage,
  type ExploreFetchOptions,
} from './explore-providers-common.utils';
export { fetchAppleBooksExploreSearch } from './explore-providers-localized.utils';
export { fetchAuthorWorks } from './explore-providers-author.utils';

export async function fetchOpenLibraryTrending(
  options: ExploreFetchOptions = {}
): Promise<ExploreBookItem[]> {
  const limit = Math.min(
    Math.max(1, options.limit ?? MAX_EXPLORE_FEED_ITEMS),
    MAX_EXPLORE_FEED_ITEMS
  );
  const language = options.language ?? 'global';
  const normalizedGenre = options.genre?.trim();

  if (normalizedGenre) {
    const olSubject = formatOpenLibrarySubjectQuery(normalizedGenre);
    const gbSubject = formatGoogleBooksSubjectQuery(normalizedGenre);
    const olLang = toOpenLibraryLangCode(language);
    const qParts = [olSubject];
    if (olLang) qParts.push(`language:${olLang}`);
    const olUrl =
      `https://openlibrary.org/search.json?q=${encodeURIComponent(qParts.join(' '))}` +
      `&sort=editions&limit=${limit}&fields=${OPEN_LIBRARY_SEARCH_FIELDS}`;
    const gbMax = Math.min(40, limit);
    const gbLangParam = language === 'global' ? '' : `&langRestrict=${language}`;
    const gbUrl =
      `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(gbSubject)}` +
      `&orderBy=relevance&printType=books&maxResults=${gbMax}${gbLangParam}`;

    const [olResult, gbResult] = await Promise.allSettled([
      fetchJsonWithTimeout(olUrl, PRIMARY_METADATA_TIMEOUT_MS, options.signal).then((payload) =>
        parseOpenLibraryExploreSearchResponse(payload, limit)
      ),
      fetchJsonWithTimeout(gbUrl, SECONDARY_METADATA_TIMEOUT_MS, options.signal).then((payload) =>
        parseGoogleBooksExploreResponse(payload, gbMax)
      ),
    ]);

    const combined = [
      ...(gbResult.status === 'fulfilled' ? gbResult.value : []),
      ...(olResult.status === 'fulfilled' ? olResult.value : []),
    ];

    return deduplicateExploreBooks(strictFilterByLanguage(combined, language), limit, language).map(
      (item, index) => ({ ...item, rank: index + 1 })
    );
  }

  if (language === 'es' || language === 'en') {
    const localized = await fetchLocalizedTrending(language, limit, options.signal);
    if (localized.length > 0) {
      return localized;
    }
  }

  let items: ExploreBookItem[] = [];
  try {
    const dailyUrl = `https://openlibrary.org/trending/daily.json?limit=${limit}`;
    const dailyPayload = await fetchJsonWithTimeout(
      dailyUrl,
      PRIMARY_METADATA_TIMEOUT_MS,
      options.signal
    );
    items = parseOpenLibraryTrendingResponse(dailyPayload, limit);
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw error;
    }
    items = [];
  }

  if (items.length === 0) {
    try {
      const weeklyUrl = `https://openlibrary.org/trending/weekly.json?limit=${limit}`;
      const weeklyPayload = await fetchJsonWithTimeout(
        weeklyUrl,
        SECONDARY_METADATA_TIMEOUT_MS,
        options.signal
      );
      items = parseOpenLibraryTrendingResponse(weeklyPayload, limit);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }
      items = [];
    }
  }

  if (items.length === 0) {
    items = await fetchGoogleBooksPopularFallback(language, limit, options.signal);
  }

  return deduplicateExploreBooks(strictFilterByLanguage(items, language), limit, language).map(
    (item, index) => ({ ...item, rank: index + 1 })
  );
}

export async function fetchNewReleases(
  options: ExploreFetchOptions = {}
): Promise<ExploreBookItem[]> {
  const limit = Math.min(Math.max(1, options.limit ?? 30), MAX_EXPLORE_FEED_ITEMS);
  const language = options.language ?? 'global';
  const normalizedGenre = options.genre?.trim();
  const currentYear = new Date().getUTCFullYear();
  const prevYear = currentYear - 1;

  const gbQuery = normalizedGenre
    ? formatGoogleBooksSubjectQuery(normalizedGenre)
    : language === 'es'
      ? 'novela OR ficcion'
      : 'fiction OR novel';
  const gbLangParam = language === 'global' ? '' : `&langRestrict=${language}`;
  const gbMax = Math.min(40, limit);
  const gbUrl =
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(gbQuery)}` +
    `&orderBy=newest&printType=books&maxResults=${gbMax}${gbLangParam}`;

  const olLang = toOpenLibraryLangCode(language);
  const olParts = [`first_publish_year:[${prevYear} TO ${currentYear}]`];
  if (normalizedGenre) olParts.push(formatOpenLibrarySubjectQuery(normalizedGenre));
  if (olLang) olParts.push(`language:${olLang}`);
  const olUrl =
    `https://openlibrary.org/search.json?q=${encodeURIComponent(olParts.join(' '))}` +
    `&sort=new&limit=${limit}&fields=${OPEN_LIBRARY_SEARCH_FIELDS}`;

  const [gbResult, olResult] = await Promise.allSettled([
    fetchJsonWithTimeout(gbUrl, PRIMARY_METADATA_TIMEOUT_MS, options.signal).then((payload) =>
      parseGoogleBooksExploreResponse(payload, gbMax)
    ),
    fetchJsonWithTimeout(olUrl, SECONDARY_METADATA_TIMEOUT_MS, options.signal).then((payload) =>
      parseOpenLibraryExploreSearchResponse(payload, limit)
    ),
  ]);

  if (gbResult.status === 'rejected' && olResult.status === 'rejected') {
    throw new Error('Both Google Books and Open Library new releases failed.');
  }

  const combined = [
    ...(gbResult.status === 'fulfilled' ? gbResult.value : []),
    ...(olResult.status === 'fulfilled' ? olResult.value : []),
  ];

  const deduped = deduplicateExploreBooks(
    strictFilterByLanguage(combined, language),
    limit,
    language
  );
  return deduped
    .sort((a, b) => (b.publicationYear ?? 0) - (a.publicationYear ?? 0))
    .map((item, index) => ({ ...item, rank: index + 1 }));
}
