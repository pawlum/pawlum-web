import '@core/zod-config';
import * as z from 'zod';
import {
  MAX_API_ARRAY,
  MAX_API_ITEMS,
  MAX_API_PAGES,
  boundedString,
  extractPublicationYear,
  normalizeLanguageCode,
  pickBestNormalizedIsbn,
  sanitizeExternalCoverUrl,
  stripHtmlTags,
} from '../../books/schemas/metadata/metadata-common.schema';
import type { ExploreBookItem } from '../models/explore.model';
import {
  MAX_EXPLORE_FEED_ITEMS,
  MAX_EXPLORE_TITLE_LENGTH,
  MAX_EXPLORE_AUTHOR_LENGTH,
  MAX_EXPLORE_ID_LENGTH,
} from './explore-item.schema';
import {
  extractRawArray,
  boundOpenLibraryRawEntry,
  cleanAuthors,
  cleanGenres,
  buildExploreBookItem,
} from './explore-response-normalization.utils';

const OpenLibraryTrendingWorkSchema = z
  .object({
    key: boundedString.optional(),
    title: boundedString.optional(),
    author_name: z.array(boundedString).max(MAX_API_ARRAY).optional(),
    first_publish_year: z.number().optional(),
    cover_i: z.number().optional(),
    edition_count: z.number().optional(),
    language: z.array(boundedString).max(MAX_API_ARRAY).optional(),
    isbn: z.array(boundedString).max(MAX_API_ARRAY).optional(),
    subject: z.array(boundedString).max(MAX_API_ARRAY).optional(),
    ia: z.array(boundedString).max(MAX_API_ARRAY).optional(),
  })
  .passthrough();

export function parseOpenLibraryTrendingResponse(
  payload: unknown,
  limit = MAX_EXPLORE_FEED_ITEMS
): ExploreBookItem[] {
  const rawWorks = extractRawArray(payload, 'works');
  if (!rawWorks) {
    return [];
  }

  const maxItems = Math.min(Math.max(1, limit), MAX_EXPLORE_FEED_ITEMS);
  const scanLimit = Math.min(rawWorks.length, MAX_API_ITEMS);
  const items: ExploreBookItem[] = [];

  for (let i = 0; i < scanLimit && items.length < maxItems; i++) {
    const parsedWork = OpenLibraryTrendingWorkSchema.safeParse(
      boundOpenLibraryRawEntry(rawWorks[i])
    );
    if (!parsedWork.success) continue;

    const work = parsedWork.data;
    const title = work.title ? stripHtmlTags(work.title).slice(0, MAX_EXPLORE_TITLE_LENGTH) : '';
    if (!title) continue;

    const authors = cleanAuthors(work.author_name);
    const author = authors.join(', ').slice(0, MAX_EXPLORE_AUTHOR_LENGTH);
    const isbn = pickBestNormalizedIsbn(work.isbn ?? []);
    const workKey = work.key?.startsWith('/works/') ? work.key.slice(0, 120) : undefined;
    const coverUrl =
      typeof work.cover_i === 'number' && work.cover_i > 0
        ? sanitizeExternalCoverUrl(`https://covers.openlibrary.org/b/id/${work.cover_i}-L.jpg`)
        : undefined;
    const language = work.language
      ?.map((code) => normalizeLanguageCode(code))
      .find((code): code is string => Boolean(code));
    const genres = cleanGenres(work.subject);
    const id = `openlibrary:${workKey ?? isbn ?? `trending-${i}`}`.slice(0, MAX_EXPLORE_ID_LENGTH);

    const validated = buildExploreBookItem({
      id,
      title,
      author,
      authors,
      ...(isbn ? { isbn } : {}),
      ...(workKey ? { workKey } : {}),
      publicationYear: extractPublicationYear(work.first_publish_year),
      ...(coverUrl ? { coverUrl } : {}),
      ...(genres.length > 0 ? { genres } : {}),
      ...(language ? { language } : {}),
      source: 'openlibrary',
      rank: items.length + 1,
      ...(typeof work.edition_count === 'number' && work.edition_count >= 0
        ? { trendScore: Math.min(1_000_000, work.edition_count) }
        : {}),
    });

    if (validated) {
      items.push(validated);
    }
  }

  return items;
}

// ==========================================
// Open Library Search (/search.json)
// ==========================================

const OpenLibraryExploreSearchDocSchema = z
  .object({
    key: boundedString.optional(),
    title: boundedString.optional(),
    author_name: z.array(boundedString).max(MAX_API_ARRAY).optional(),
    isbn: z.array(boundedString).max(MAX_API_ARRAY).optional(),
    publisher: z.array(boundedString).max(MAX_API_ARRAY).optional(),
    first_publish_year: z.number().optional(),
    number_of_pages_median: z.number().optional(),
    cover_i: z.number().optional(),
    language: z.array(boundedString).max(MAX_API_ARRAY).optional(),
    subject: z.array(boundedString).max(MAX_API_ARRAY).optional(),
    edition_count: z.number().optional(),
  })
  .passthrough();

export function parseOpenLibraryExploreSearchResponse(
  payload: unknown,
  limit = MAX_EXPLORE_FEED_ITEMS
): ExploreBookItem[] {
  const rawDocs = extractRawArray(payload, 'docs');
  if (!rawDocs) {
    return [];
  }

  const maxItems = Math.min(Math.max(1, limit), MAX_EXPLORE_FEED_ITEMS);
  const scanLimit = Math.min(rawDocs.length, MAX_API_ITEMS);
  const items: ExploreBookItem[] = [];

  for (let i = 0; i < scanLimit && items.length < maxItems; i++) {
    const parsedDoc = OpenLibraryExploreSearchDocSchema.safeParse(
      boundOpenLibraryRawEntry(rawDocs[i])
    );
    if (!parsedDoc.success) continue;

    const doc = parsedDoc.data;
    const title = doc.title ? stripHtmlTags(doc.title).slice(0, MAX_EXPLORE_TITLE_LENGTH) : '';
    if (!title) continue;

    const authors = cleanAuthors(doc.author_name);
    const author = authors.join(', ').slice(0, MAX_EXPLORE_AUTHOR_LENGTH);
    const isbn = pickBestNormalizedIsbn(doc.isbn ?? []);
    const publisherRaw = doc.publisher?.find((p) => p.trim().length > 0);
    const publisher = publisherRaw ? stripHtmlTags(publisherRaw).slice(0, 200) : undefined;
    const totalPages =
      typeof doc.number_of_pages_median === 'number' && doc.number_of_pages_median > 0
        ? Math.min(MAX_API_PAGES, Math.round(doc.number_of_pages_median))
        : undefined;
    const workKey = doc.key?.startsWith('/works/') ? doc.key.slice(0, 120) : undefined;
    const coverUrl =
      typeof doc.cover_i === 'number' && doc.cover_i > 0
        ? sanitizeExternalCoverUrl(`https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`)
        : undefined;
    const language = doc.language
      ?.map((code) => normalizeLanguageCode(code))
      .find((code): code is string => Boolean(code));
    const genres = cleanGenres(doc.subject);
    const id = `openlibrary:${workKey ?? isbn ?? `search-${i}`}`.slice(0, MAX_EXPLORE_ID_LENGTH);

    const validated = buildExploreBookItem({
      id,
      title,
      author,
      authors,
      ...(isbn ? { isbn } : {}),
      ...(workKey ? { workKey } : {}),
      ...(publisher ? { publisher } : {}),
      publicationYear: extractPublicationYear(doc.first_publish_year),
      ...(totalPages ? { totalPages } : {}),
      ...(coverUrl ? { coverUrl } : {}),
      ...(genres.length > 0 ? { genres } : {}),
      ...(language ? { language } : {}),
      source: 'openlibrary',
      ...(typeof doc.edition_count === 'number' && doc.edition_count >= 0
        ? { trendScore: Math.min(1_000_000, doc.edition_count) }
        : {}),
    });

    if (validated) {
      items.push(validated);
    }
  }

  return items;
}
