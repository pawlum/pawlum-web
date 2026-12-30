import '@core/zod-config';
import * as z from 'zod';
import { BookMetadataCandidate } from '../../models/book-metadata.model';
import { cleanIsbnInput, normalizeIsbn } from '../../utils/isbn.utils';
import {
  MAX_API_ITEMS,
  MAX_API_ARRAY,
  MAX_API_PAGES,
  boundedString,
  boundedDescription,
  stripHtmlTags,
  sanitizeSynopsisText,
  normalizeLanguageCode,
  parsePositiveInt,
  sanitizeExternalCoverUrl,
  extractPublicationYear,
  pickBestNormalizedIsbn,
} from './metadata-common.schema';

// ==========================================
// Open Library Bibkey API (/api/books)
// ==========================================

const OpenLibraryNamedEntitySchema = z
  .object({
    name: boundedString.optional(),
  })
  .passthrough();

const OpenLibraryDescriptionSchema = z.union([
  boundedDescription,
  z.object({ value: boundedDescription }).passthrough(),
]);

const OpenLibraryLanguageRefSchema = z
  .object({
    key: boundedString.optional(),
  })
  .passthrough();

function extractOpenLibraryDescription(raw?: string | { value?: string }): string | undefined {
  if (!raw) {
    return undefined;
  }
  const text = typeof raw === 'string' ? raw : raw.value;
  return sanitizeSynopsisText(text);
}

function extractOpenLibraryLanguage(languages?: readonly { key?: string }[]): string | undefined {
  if (!languages) {
    return undefined;
  }
  for (const lang of languages) {
    const normalized = normalizeLanguageCode(lang.key);
    if (normalized) {
      return normalized;
    }
  }
  return undefined;
}

const OpenLibraryBookDataSchema = z
  .object({
    title: boundedString.optional(),
    authors: z.array(OpenLibraryNamedEntitySchema).max(MAX_API_ARRAY).optional(),
    publishers: z.array(OpenLibraryNamedEntitySchema).max(MAX_API_ARRAY).optional(),
    publish_date: boundedString.optional(),
    number_of_pages: z.number().max(MAX_API_PAGES).optional(),
    description: OpenLibraryDescriptionSchema.optional(),
    languages: z.array(OpenLibraryLanguageRefSchema).max(MAX_API_ARRAY).optional(),
    identifiers: z
      .object({
        isbn_13: z.array(boundedString).max(MAX_API_ARRAY).optional(),
        isbn_10: z.array(boundedString).max(MAX_API_ARRAY).optional(),
      })
      .passthrough()
      .optional(),
    cover: z
      .object({
        large: boundedString.optional(),
        medium: boundedString.optional(),
        small: boundedString.optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

const OpenLibraryBibkeyResponseSchema = z
  .record(boundedString, OpenLibraryBookDataSchema)
  .refine((record) => Object.keys(record).length <= MAX_API_ITEMS, {
    message: 'Too many bibkey records',
  });

function mapOpenLibraryBookData(
  entry: z.infer<typeof OpenLibraryBookDataSchema>,
  cleanedRequested: string,
  normalizedRequested: string | null
): BookMetadataCandidate | null {
  if (!entry?.title) {
    return null;
  }

  const title = stripHtmlTags(entry.title);
  if (!title) {
    return null;
  }

  const author = (entry.authors ?? [])
    .map((a) => (a.name ? stripHtmlTags(a.name) : ''))
    .filter(Boolean)
    .join(', ');

  const publisherRaw = entry.publishers?.find((p) => p.name)?.name;
  const publisher = publisherRaw ? stripHtmlTags(publisherRaw) : undefined;

  const isbn =
    pickBestNormalizedIsbn([
      ...(entry.identifiers?.isbn_13 ?? []),
      ...(entry.identifiers?.isbn_10 ?? []),
      normalizedRequested ?? undefined,
    ]) ??
    (cleanedRequested || undefined);

  const totalPages =
    typeof entry.number_of_pages === 'number' && entry.number_of_pages > 0
      ? Math.round(entry.number_of_pages)
      : undefined;

  const coverUrl = sanitizeExternalCoverUrl(
    entry.cover?.large ?? entry.cover?.medium ?? entry.cover?.small
  );
  const synopsis = extractOpenLibraryDescription(entry.description);
  const language = extractOpenLibraryLanguage(entry.languages);

  return {
    id: `openlibrary:${isbn ?? cleanedRequested}`,
    title,
    author,
    isbn,
    publisher: publisher || undefined,
    publicationYear: extractPublicationYear(entry.publish_date),
    totalPages,
    coverUrl,
    ...(synopsis ? { synopsis } : {}),
    ...(language ? { language } : {}),
    source: 'openlibrary',
  };
}

/**
 * Validates and maps an Open Library `/api/books?bibkeys=...&jscmd=data` payload.
 */
export function parseOpenLibraryBibkeyResponse(
  payload: unknown,
  requestedIsbn: string
): BookMetadataCandidate | null {
  const parsed = OpenLibraryBibkeyResponseSchema.safeParse(payload);
  if (!parsed.success) {
    return null;
  }

  const cleanedRequested = cleanIsbnInput(requestedIsbn);
  const normalizedRequested = normalizeIsbn(cleanedRequested);

  const entry =
    parsed.data[`ISBN:${cleanedRequested}`] ??
    (normalizedRequested ? parsed.data[`ISBN:${normalizedRequested}`] : undefined) ??
    Object.values(parsed.data)[0];

  if (!entry) {
    return null;
  }

  return mapOpenLibraryBookData(entry, cleanedRequested, normalizedRequested);
}

/**
 * Validates and maps a multi-ISBN Open Library `/api/books?bibkeys=ISBN:...,ISBN:...&jscmd=data`
 * batch payload into a Map keyed by normalized ISBN-13.
 */
export function parseOpenLibraryBibkeyBatchResponse(
  payload: unknown,
  requestedIsbns: readonly string[]
): Map<string, BookMetadataCandidate> {
  const results = new Map<string, BookMetadataCandidate>();
  const parsed = OpenLibraryBibkeyResponseSchema.safeParse(payload);
  if (!parsed.success) {
    return results;
  }

  for (const rawIsbn of requestedIsbns) {
    const cleaned = cleanIsbnInput(rawIsbn);
    const normalized = normalizeIsbn(cleaned);
    if (!normalized) {
      continue;
    }

    const entry =
      parsed.data[`ISBN:${normalized}`] ??
      parsed.data[`ISBN:${cleaned}`] ??
      parsed.data[`ISBN:${rawIsbn.trim()}`];

    if (!entry) {
      continue;
    }

    const candidate = mapOpenLibraryBookData(entry, cleaned, normalized);
    if (candidate) {
      results.set(normalized, candidate);
    }
  }

  return results;
}

// ==========================================
// Open Library Search API (/search.json)
// ==========================================

const OpenLibrarySearchDocSchema = z
  .object({
    key: boundedString.optional(),
    title: boundedString.optional(),
    author_name: z.array(boundedString).max(MAX_API_ARRAY).optional(),
    isbn: z.array(boundedString).max(MAX_API_ARRAY).optional(),
    publisher: z.array(boundedString).max(MAX_API_ARRAY).optional(),
    first_publish_year: z.number().optional(),
    number_of_pages_median: z.number().max(MAX_API_PAGES).optional(),
    cover_i: z.number().optional(),
    language: z.array(boundedString).max(MAX_API_ARRAY).optional(),
  })
  .passthrough();

const OpenLibrarySearchResponseSchema = z
  .object({
    docs: z.array(OpenLibrarySearchDocSchema).max(MAX_API_ITEMS),
  })
  .passthrough();

/**
 * Validates and maps an Open Library `/search.json` payload into `BookMetadataCandidate[]`.
 */
export function parseOpenLibrarySearchResponse(payload: unknown): BookMetadataCandidate[] {
  const parsed = OpenLibrarySearchResponseSchema.safeParse(payload);
  if (!parsed.success) {
    return [];
  }

  const candidates: BookMetadataCandidate[] = [];

  for (let index = 0; index < parsed.data.docs.length; index++) {
    const doc = parsed.data.docs[index];
    if (!doc.title) {
      continue;
    }

    const title = stripHtmlTags(doc.title);
    if (!title) {
      continue;
    }

    const author = (doc.author_name ?? [])
      .map((name) => stripHtmlTags(name))
      .filter(Boolean)
      .join(', ');

    const isbn = pickBestNormalizedIsbn(doc.isbn ?? []);
    const publisherRaw = doc.publisher?.find((p) => p.trim().length > 0);
    const publisher = publisherRaw ? stripHtmlTags(publisherRaw) : undefined;

    const totalPages =
      typeof doc.number_of_pages_median === 'number' && doc.number_of_pages_median > 0
        ? Math.round(doc.number_of_pages_median)
        : undefined;

    const coverUrl =
      typeof doc.cover_i === 'number' && doc.cover_i > 0
        ? sanitizeExternalCoverUrl(`https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`)
        : undefined;

    const workKey = doc.key?.startsWith('/works/') ? doc.key : undefined;
    const language = doc.language
      ?.map((code) => normalizeLanguageCode(code))
      .find((code): code is string => Boolean(code));

    candidates.push({
      id: `openlibrary:${doc.key ?? isbn ?? index}`,
      title,
      author,
      isbn,
      publisher: publisher || undefined,
      publicationYear: extractPublicationYear(doc.first_publish_year),
      totalPages,
      coverUrl,
      ...(workKey ? { workKey } : {}),
      ...(language ? { language } : {}),
      source: 'openlibrary',
    });
  }

  return candidates;
}

// ==========================================
// Open Library Work Editions API (/works/{OLID}/editions.json)
// ==========================================

const OpenLibraryWorkEditionSchema = z
  .object({
    key: boundedString.optional(),
    title: boundedString.optional(),
    number_of_pages: z.number().max(MAX_API_PAGES).optional(),
    publishers: z
      .array(z.union([boundedString, OpenLibraryNamedEntitySchema]))
      .max(MAX_API_ARRAY)
      .optional(),
    publish_date: boundedString.optional(),
    isbn_13: z.array(boundedString).max(MAX_API_ARRAY).optional(),
    isbn_10: z.array(boundedString).max(MAX_API_ARRAY).optional(),
    covers: z.array(z.number()).max(MAX_API_ARRAY).optional(),
    description: OpenLibraryDescriptionSchema.optional(),
    languages: z.array(OpenLibraryLanguageRefSchema).max(MAX_API_ARRAY).optional(),
  })
  .passthrough();

const OpenLibraryWorkEditionsResponseSchema = z
  .object({
    entries: z.array(OpenLibraryWorkEditionSchema).max(MAX_API_ITEMS),
  })
  .passthrough();

/**
 * Validates and maps an Open Library `/works/{OLID}/editions.json` payload into `BookMetadataCandidate[]`.
 */
export function parseOpenLibraryWorkEditionsResponse(
  payload: unknown,
  fallbackWorkInfo?: { title?: string; author?: string }
): BookMetadataCandidate[] {
  const parsed = OpenLibraryWorkEditionsResponseSchema.safeParse(payload);
  if (!parsed.success) {
    return [];
  }

  const fallbackTitle = fallbackWorkInfo?.title ? stripHtmlTags(fallbackWorkInfo.title) : '';
  const fallbackAuthor = fallbackWorkInfo?.author ? stripHtmlTags(fallbackWorkInfo.author) : '';
  const candidates: BookMetadataCandidate[] = [];

  for (let index = 0; index < parsed.data.entries.length; index++) {
    const entry = parsed.data.entries[index];
    const title = (entry.title ? stripHtmlTags(entry.title) : '') || fallbackTitle;
    if (!title) {
      continue;
    }

    const isbn = pickBestNormalizedIsbn([...(entry.isbn_13 ?? []), ...(entry.isbn_10 ?? [])]);

    const publisherRaw = entry.publishers
      ?.map((pub) => (typeof pub === 'string' ? pub : (pub.name ?? '')))
      .find((name) => name.trim().length > 0);
    const publisher = publisherRaw ? stripHtmlTags(publisherRaw) : undefined;

    const totalPages = parsePositiveInt(entry.number_of_pages);
    const coverId = entry.covers?.find((id) => typeof id === 'number' && id > 0);
    const coverUrl = coverId
      ? sanitizeExternalCoverUrl(`https://covers.openlibrary.org/b/id/${coverId}-L.jpg`)
      : undefined;
    const synopsis = extractOpenLibraryDescription(entry.description);
    const language = extractOpenLibraryLanguage(entry.languages);

    candidates.push({
      id: `openlibrary:${entry.key ?? isbn ?? index}`,
      title,
      author: fallbackAuthor,
      isbn,
      publisher: publisher || undefined,
      publicationYear: extractPublicationYear(entry.publish_date),
      totalPages,
      coverUrl,
      ...(synopsis ? { synopsis } : {}),
      ...(language ? { language } : {}),
      source: 'openlibrary',
    });
  }

  return candidates;
}

// ==========================================
// Open Library Work API (/works/{OLID}.json)
// ==========================================

const MAX_WORK_GENRES = 30;
const MAX_WORK_GENRE_LENGTH = 100;

const OpenLibraryWorkSchema = z
  .object({
    description: OpenLibraryDescriptionSchema.optional(),
    subjects: z.array(z.string().max(120)).max(MAX_API_ARRAY).optional(),
  })
  .passthrough();

/**
 * Validates and extracts normalized `synopsis` and `genre` from an Open Library `/works/{key}.json` payload.
 */
export function parseOpenLibraryWorkResponse(
  payload: unknown
): { synopsis?: string; genre?: string[] } | null {
  const parsed = OpenLibraryWorkSchema.safeParse(payload);
  if (!parsed.success) {
    return null;
  }

  const synopsis = extractOpenLibraryDescription(parsed.data.description);
  const seenGenres = new Set<string>();
  const genres: string[] = [];

  for (const rawSubject of parsed.data.subjects ?? []) {
    const cleaned = stripHtmlTags(rawSubject).trim().slice(0, MAX_WORK_GENRE_LENGTH);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seenGenres.has(key)) continue;
    seenGenres.add(key);
    genres.push(cleaned);
    if (genres.length >= MAX_WORK_GENRES) break;
  }

  if (!synopsis && genres.length === 0) {
    return null;
  }

  return {
    ...(synopsis ? { synopsis } : {}),
    ...(genres.length > 0 ? { genre: genres } : {}),
  };
}
