import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import {
  SECONDARY_METADATA_TIMEOUT_MS,
  fetchJsonWithTimeout,
} from '../../books/utils/metadata-providers.utils';
import type {
  ExploreAuthorSummary,
  ExploreAuthorWorksResult,
  ExploreBookItem,
} from '../models/explore.model';
import {
  MAX_EXPLORE_FEED_ITEMS,
  parseGoogleBooksExploreResponse,
  parseOpenLibraryExploreSearchResponse,
} from '../schemas/explore.schema';
import { normalizeBookLanguageCode } from './author-bibliography.utils';
import { deduplicateExploreBooks } from './explore-fusion.utils';
import {
  OPEN_LIBRARY_SEARCH_FIELDS,
  filterByLanguagePreference,
  toOpenLibraryLangCode,
  type ExploreFetchOptions,
} from './explore-providers-common.utils';

const AUTHOR_METADATA_TIMEOUT_MS = 6_000;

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
