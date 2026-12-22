import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import {
  PRIMARY_METADATA_TIMEOUT_MS,
  SECONDARY_METADATA_TIMEOUT_MS,
  fetchJsonWithTimeout,
} from '../../books/utils/metadata-providers.utils';
import type {
  ExploreAuthorSummary,
  ExploreAuthorWorksResult,
  ExploreBookItem,
  ExploreLanguageScope,
  ExploreResolvedLanguage,
} from '../models/explore.model';
import {
  MAX_EXPLORE_FEED_ITEMS,
  parseGoogleBooksExploreResponse,
  parseOpenLibraryExploreSearchResponse,
  parseOpenLibraryTrendingResponse,
} from '../schemas/explore.schema';
import { normalizeBookLanguageCode } from './author-bibliography.utils';
import { deduplicateExploreBooks } from './explore-fusion.utils';
import {
  formatGoogleBooksSubjectQuery,
  formatOpenLibrarySubjectQuery,
} from './explore-genre-normalization.utils';

export { deduplicateExploreBooks } from './explore-fusion.utils';

const OPEN_LIBRARY_SEARCH_FIELDS =
  'key,title,author_name,isbn,publisher,first_publish_year,number_of_pages_median,cover_i,language,subject,edition_count';
const AUTHOR_METADATA_TIMEOUT_MS = 6_000;

export interface ExploreFetchOptions {
  readonly language?: ExploreResolvedLanguage;
  readonly genre?: string;
  readonly limit?: number;
  readonly signal?: AbortSignal;
}

export function resolveExploreLanguage(
  scope: ExploreLanguageScope,
  appLocale: 'es' | 'en'
): ExploreResolvedLanguage {
  if (scope === 'app') {
    return appLocale;
  }
  return scope;
}

function filterByLanguagePreference(
  items: readonly ExploreBookItem[],
  language: ExploreResolvedLanguage
): ExploreBookItem[] {
  if (language === 'global') {
    return [...items];
  }
  const matching: ExploreBookItem[] = [];
  const rest: ExploreBookItem[] = [];
  for (const item of items) {
    if (normalizeBookLanguageCode(item.language) === language) {
      matching.push(item);
    } else {
      rest.push(item);
    }
  }
  // Prefer matching language first without leaving trending sparse if Open Library omits tags.
  return [...matching, ...rest];
}

function toOpenLibraryLangCode(language: ExploreResolvedLanguage): string | undefined {
  if (language === 'es') return 'spa';
  if (language === 'en') return 'eng';
  return undefined;
}

async function fetchGoogleBooksPopularFallback(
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
  if (items.length > 0 || language === 'global') {
    return items;
  }

  const unrestrictedUrl =
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent('bestseller fiction')}` +
    `&orderBy=relevance&printType=books&maxResults=${gbMax}`;
  const fallbackPayload = await fetchJsonWithTimeout(
    unrestrictedUrl,
    SECONDARY_METADATA_TIMEOUT_MS,
    signal
  );
  return parseGoogleBooksExploreResponse(fallbackPayload, gbMax);
}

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

    let combined = [
      ...(olResult.status === 'fulfilled' ? olResult.value : []),
      ...(gbResult.status === 'fulfilled' ? gbResult.value : []),
    ];

    if (combined.length === 0 && language !== 'global') {
      const unrestrictedOlUrl =
        `https://openlibrary.org/search.json?q=${encodeURIComponent(olSubject)}` +
        `&sort=editions&limit=${limit}&fields=${OPEN_LIBRARY_SEARCH_FIELDS}`;
      const unrestrictedPayload = await fetchJsonWithTimeout(
        unrestrictedOlUrl,
        SECONDARY_METADATA_TIMEOUT_MS,
        options.signal
      );
      combined = parseOpenLibraryExploreSearchResponse(unrestrictedPayload, limit);
    }

    return deduplicateExploreBooks(filterByLanguagePreference(combined, language), limit, language);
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

  return deduplicateExploreBooks(filterByLanguagePreference(items, language), limit, language).map(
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

  const deduped = deduplicateExploreBooks(combined, limit, language);
  return deduped
    .sort((a, b) => (b.publicationYear ?? 0) - (a.publicationYear ?? 0))
    .map((item, index) => ({ ...item, rank: index + 1 }));
}

export async function fetchAuthorWorks(
  authorName: string,
  options: ExploreFetchOptions = {}
): Promise<ExploreAuthorWorksResult> {
  const cleanedAuthor = authorName.trim();
  const limit = Math.min(Math.max(1, options.limit ?? 30), MAX_EXPLORE_FEED_ITEMS);
  const language = options.language ?? 'global';

  if (!cleanedAuthor) {
    return {
      author: {
        name: '',
        normalizedName: '',
        workCount: 0,
        topGenres: [],
      },
      books: [],
      fetchedAt: Date.now(),
    };
  }

  const olLang = toOpenLibraryLangCode(language);
  const olGeneralUrl =
    `https://openlibrary.org/search.json?author=${encodeURIComponent(cleanedAuthor)}` +
    `&limit=${limit}&fields=${OPEN_LIBRARY_SEARCH_FIELDS}`;
  const olLocalizedUrl = olLang
    ? `https://openlibrary.org/search.json?q=${encodeURIComponent(`author:"${cleanedAuthor}" language:${olLang}`)}` +
      `&limit=${limit}&fields=${OPEN_LIBRARY_SEARCH_FIELDS}`
    : null;
  const gbLangParam = language === 'global' ? '' : `&langRestrict=${language}`;
  const gbMax = Math.min(40, limit);
  const gbUrl =
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(`inauthor:"${cleanedAuthor}"`)}` +
    `&printType=books&maxResults=${gbMax}${gbLangParam}`;

  const [olLocalizedResult, olGeneralResult, gbResult] = await Promise.allSettled([
    olLocalizedUrl
      ? fetchJsonWithTimeout(olLocalizedUrl, AUTHOR_METADATA_TIMEOUT_MS, options.signal).then(
          (payload) => parseOpenLibraryExploreSearchResponse(payload, limit)
        )
      : Promise.resolve<ExploreBookItem[]>([]),
    fetchJsonWithTimeout(olGeneralUrl, AUTHOR_METADATA_TIMEOUT_MS, options.signal).then((payload) =>
      parseOpenLibraryExploreSearchResponse(payload, limit)
    ),
    fetchJsonWithTimeout(gbUrl, AUTHOR_METADATA_TIMEOUT_MS, options.signal).then(
      async (payload) => {
        const parsed = parseGoogleBooksExploreResponse(payload, gbMax);
        if (parsed.length > 0 || language === 'global') {
          return parsed;
        }
        const unrestrictedGbUrl =
          `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(`inauthor:"${cleanedAuthor}"`)}` +
          `&printType=books&maxResults=${gbMax}`;
        const fallbackPayload = await fetchJsonWithTimeout(
          unrestrictedGbUrl,
          SECONDARY_METADATA_TIMEOUT_MS,
          options.signal
        );
        return parseGoogleBooksExploreResponse(fallbackPayload, gbMax);
      }
    ),
  ]);

  const olLocalizedFailed = olLocalizedUrl !== null && olLocalizedResult.status === 'rejected';
  const olGeneralFailed = olGeneralResult.status === 'rejected';
  const gbFailed = gbResult.status === 'rejected';

  if (olGeneralFailed && gbFailed && (olLocalizedUrl === null || olLocalizedFailed)) {
    throw new Error('Both Open Library and Google Books author lookups failed.');
  }

  const localizedItems = [
    ...(olLocalizedResult.status === 'fulfilled' ? olLocalizedResult.value : []),
    ...(gbResult.status === 'fulfilled'
      ? gbResult.value.filter(
          (item) => language !== 'global' && normalizeBookLanguageCode(item.language) === language
        )
      : []),
  ];
  const generalItems = [
    ...(olGeneralResult.status === 'fulfilled' ? olGeneralResult.value : []),
    ...(gbResult.status === 'fulfilled'
      ? gbResult.value.filter(
          (item) => language === 'global' || normalizeBookLanguageCode(item.language) !== language
        )
      : []),
  ];

  const books = deduplicateExploreBooks(
    filterByLanguagePreference([...localizedItems, ...generalItems], language),
    limit,
    language
  );

  const genreCounts = new Map<string, number>();
  for (const book of books) {
    for (const genre of book.genres ?? []) {
      genreCounts.set(genre, (genreCounts.get(genre) ?? 0) + 1);
    }
  }
  const topGenres = Array.from(genreCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([genre]) => genre);

  const author: ExploreAuthorSummary = {
    name: cleanedAuthor,
    normalizedName: normalizeSearchText(cleanedAuthor),
    workCount: books.length,
    topGenres,
    sampleCoverUrl: books.find((b) => Boolean(b.coverUrl))?.coverUrl,
  };

  return {
    author,
    books,
    fetchedAt: Date.now(),
  };
}
