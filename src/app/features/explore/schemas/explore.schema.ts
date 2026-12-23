import '@core/zod-config';
import * as z from 'zod';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import {
  MAX_API_ARRAY,
  MAX_API_DESCRIPTION,
  MAX_API_ITEMS,
  MAX_API_PAGES,
  boundedDescription,
  boundedString,
  extractPublicationYear,
  normalizeLanguageCode,
  pickBestNormalizedIsbn,
  sanitizeExternalCoverUrl,
  sanitizeSynopsisText,
  stripHtmlTags,
} from '../../books/schemas/metadata/metadata-common.schema';
import type {
  ExploreBookItem,
  ExploreFeedResult,
  ExploreProviderSource,
} from '../models/explore.model';

export const MAX_EXPLORE_FEED_ITEMS = 50;
export const MAX_EXPLORE_GENRES = 12;
export const MAX_EXPLORE_AUTHORS = 20;
export const MAX_EXPLORE_TITLE_LENGTH = 400;
export const MAX_EXPLORE_AUTHOR_LENGTH = 200;
export const MAX_EXPLORE_ID_LENGTH = 200;

export const ExploreSectionKeySchema = z.enum(['trending', 'new-releases', 'for-you']);
export const ExploreResolvedLanguageSchema = z.enum(['es', 'en', 'global']);
export const ExploreProviderSourceSchema = z.enum(['openlibrary', 'googlebooks', 'applebooks']);
export const ExploreFeedOriginSchema = z.enum(['network', 'cache', 'empty']);

export const ExploreBookItemSchema = z.object({
  id: z.string().min(1).max(MAX_EXPLORE_ID_LENGTH),
  title: z.string().min(1).max(MAX_EXPLORE_TITLE_LENGTH),
  author: z.string().max(MAX_EXPLORE_AUTHOR_LENGTH),
  authors: z.array(z.string().min(1).max(MAX_EXPLORE_AUTHOR_LENGTH)).max(MAX_EXPLORE_AUTHORS),
  isbn: z.string().min(10).max(17).optional(),
  workKey: z.string().min(1).max(120).optional(),
  publisher: z.string().min(1).max(200).optional(),
  publicationYear: z.number().int().min(1000).max(2100).optional(),
  totalPages: z.number().int().min(1).max(MAX_API_PAGES).optional(),
  coverUrl: z.string().min(8).max(1000).optional(),
  synopsis: z.string().min(1).max(10_000).optional(),
  genres: z.array(z.string().min(1).max(80)).max(MAX_EXPLORE_GENRES).optional(),
  language: z.string().min(2).max(10).optional(),
  source: ExploreProviderSourceSchema,
  rank: z.number().int().min(1).max(100).optional(),
  trendScore: z.number().finite().min(0).max(1_000_000).optional(),
});

export const ExploreFeedResultSchema = z.object({
  section: ExploreSectionKeySchema,
  language: ExploreResolvedLanguageSchema,
  genre: z.string().min(1).max(80).optional(),
  items: z.array(ExploreBookItemSchema).max(MAX_EXPLORE_FEED_ITEMS),
  fetchedAt: z.number().finite().min(0),
  expiresAt: z.number().finite().min(0),
  origin: ExploreFeedOriginSchema,
});

export function isValidExploreFeedResult(payload: unknown): payload is ExploreFeedResult {
  return ExploreFeedResultSchema.safeParse(payload).success;
}

// ==========================================
// Open Library Trending (/trending/{daily|weekly}.json)
// ==========================================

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractRawArray(payload: unknown, key: string): unknown[] | null {
  if (!isRecord(payload)) return null;
  const candidate = payload[key];
  return Array.isArray(candidate) ? candidate : null;
}

function boundRawArrayField(value: unknown, max = MAX_API_ARRAY): unknown {
  return Array.isArray(value) ? value.slice(0, max) : value;
}

function boundRawStringField(value: unknown, max: number): unknown {
  return typeof value === 'string' && value.length > max ? value.slice(0, max) : value;
}

function boundOpenLibraryRawEntry(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  return {
    ...raw,
    author_name: boundRawArrayField(raw['author_name']),
    language: boundRawArrayField(raw['language']),
    isbn: boundRawArrayField(raw['isbn']),
    subject: boundRawArrayField(raw['subject']),
    publisher: boundRawArrayField(raw['publisher']),
    ia: boundRawArrayField(raw['ia']),
  };
}

function boundGoogleBooksRawEntry(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  const rawVolume = raw['volumeInfo'];
  if (!isRecord(rawVolume)) return raw;
  return {
    ...raw,
    volumeInfo: {
      ...rawVolume,
      authors: boundRawArrayField(rawVolume['authors']),
      categories: boundRawArrayField(rawVolume['categories']),
      industryIdentifiers: boundRawArrayField(rawVolume['industryIdentifiers']),
      description: boundRawStringField(rawVolume['description'], MAX_API_DESCRIPTION),
    },
  };
}

function cleanAuthors(rawAuthors?: readonly string[]): string[] {
  const seen = new Set<string>();
  const authors: string[] = [];
  for (const raw of rawAuthors ?? []) {
    const cleaned = stripHtmlTags(raw).slice(0, MAX_EXPLORE_AUTHOR_LENGTH).trim();
    if (!cleaned) continue;
    const key = normalizeSearchText(cleaned);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    authors.push(cleaned);
    if (authors.length >= MAX_EXPLORE_AUTHORS) break;
  }
  return authors;
}

function cleanGenres(rawSubjects?: readonly string[]): string[] {
  const seen = new Set<string>();
  const genres: string[] = [];
  for (const raw of rawSubjects ?? []) {
    const cleaned = stripHtmlTags(raw).slice(0, 80).trim();
    if (!cleaned) continue;
    const key = normalizeSearchText(cleaned);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    genres.push(cleaned);
    if (genres.length >= MAX_EXPLORE_GENRES) break;
  }
  return genres;
}

function buildExploreBookItem(
  item: Omit<ExploreBookItem, 'id'> & { id: string }
): ExploreBookItem | null {
  const parsed = ExploreBookItemSchema.safeParse(item);
  return parsed.success ? parsed.data : null;
}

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

// ==========================================
// Google Books Volumes (/books/v1/volumes)
// ==========================================

const GoogleBooksExploreItemSchema = z
  .object({
    id: boundedString.optional(),
    volumeInfo: z
      .object({
        title: boundedString.optional(),
        subtitle: boundedString.optional(),
        authors: z.array(boundedString).max(MAX_API_ARRAY).optional(),
        publisher: boundedString.optional(),
        publishedDate: boundedString.optional(),
        pageCount: z.number().optional(),
        description: boundedDescription.optional(),
        language: boundedString.optional(),
        categories: z.array(boundedString).max(MAX_API_ARRAY).optional(),
        industryIdentifiers: z
          .array(
            z
              .object({
                type: boundedString.optional(),
                identifier: boundedString.optional(),
              })
              .passthrough()
          )
          .max(MAX_API_ARRAY)
          .optional(),
        imageLinks: z
          .object({
            extraLarge: boundedString.optional(),
            large: boundedString.optional(),
            medium: boundedString.optional(),
            small: boundedString.optional(),
            thumbnail: boundedString.optional(),
            smallThumbnail: boundedString.optional(),
          })
          .passthrough()
          .optional(),
      })
      .passthrough(),
  })
  .passthrough();

export function parseGoogleBooksExploreResponse(
  payload: unknown,
  limit = MAX_EXPLORE_FEED_ITEMS
): ExploreBookItem[] {
  const rawItems = extractRawArray(payload, 'items');
  if (!rawItems) {
    return [];
  }

  const maxItems = Math.min(Math.max(1, limit), MAX_EXPLORE_FEED_ITEMS);
  const scanLimit = Math.min(rawItems.length, MAX_API_ITEMS);
  const items: ExploreBookItem[] = [];

  for (let i = 0; i < scanLimit && items.length < maxItems; i++) {
    const parsedEntry = GoogleBooksExploreItemSchema.safeParse(
      boundGoogleBooksRawEntry(rawItems[i])
    );
    if (!parsedEntry.success) continue;

    const entry = parsedEntry.data;
    const info = entry.volumeInfo;
    if (!info.title) continue;

    const baseTitle = stripHtmlTags(info.title);
    if (!baseTitle) continue;
    const subtitle = info.subtitle ? stripHtmlTags(info.subtitle) : '';
    const fullTitle =
      subtitle && !baseTitle.toLowerCase().includes(subtitle.toLowerCase())
        ? `${baseTitle}: ${subtitle}`
        : baseTitle;
    const title = fullTitle.slice(0, MAX_EXPLORE_TITLE_LENGTH);

    const authors = cleanAuthors(info.authors);
    const author = authors.join(', ').slice(0, MAX_EXPLORE_AUTHOR_LENGTH);
    const identifiers = info.industryIdentifiers ?? [];
    const isbn = pickBestNormalizedIsbn([
      ...identifiers.filter((id) => id.type === 'ISBN_13').map((id) => id.identifier),
      ...identifiers.filter((id) => id.type === 'ISBN_10').map((id) => id.identifier),
      ...identifiers.map((id) => id.identifier),
    ]);
    const publisher = info.publisher ? stripHtmlTags(info.publisher).slice(0, 200) : undefined;
    const totalPages =
      typeof info.pageCount === 'number' && info.pageCount > 0
        ? Math.min(MAX_API_PAGES, Math.round(info.pageCount))
        : undefined;
    const genres = cleanGenres(info.categories);
    const coverUrl = sanitizeExternalCoverUrl(
      info.imageLinks?.extraLarge ??
        info.imageLinks?.large ??
        info.imageLinks?.medium ??
        info.imageLinks?.thumbnail ??
        info.imageLinks?.small ??
        info.imageLinks?.smallThumbnail
    );
    const synopsis = sanitizeSynopsisText(info.description);
    const language = normalizeLanguageCode(info.language);
    const source: ExploreProviderSource = 'googlebooks';
    const id = `googlebooks:${entry.id ?? isbn ?? i}`.slice(0, MAX_EXPLORE_ID_LENGTH);

    const validated = buildExploreBookItem({
      id,
      title,
      author,
      authors,
      ...(isbn ? { isbn } : {}),
      ...(publisher ? { publisher } : {}),
      publicationYear: extractPublicationYear(info.publishedDate),
      ...(totalPages ? { totalPages } : {}),
      ...(coverUrl ? { coverUrl } : {}),
      ...(synopsis ? { synopsis } : {}),
      ...(genres.length > 0 ? { genres } : {}),
      ...(language ? { language } : {}),
      source,
    });

    if (validated) {
      items.push(validated);
    }
  }

  return items;
}
