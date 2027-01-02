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
} from './metadata-common.schema';
import {
  mapOpenLibraryBookData,
  mapOpenLibrarySearchDocs,
  mapOpenLibraryEditions,
} from './open-library-mapper.utils';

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

export const OpenLibraryBookDataSchema = z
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

export const OpenLibrarySearchDocSchema = z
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

  return mapOpenLibrarySearchDocs(parsed.data.docs);
}

// ==========================================
// Open Library Work Editions API (/works/{OLID}/editions.json)
// ==========================================

export const OpenLibraryWorkEditionSchema = z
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

  return mapOpenLibraryEditions(parsed.data.entries, fallbackWorkInfo);
}

export { parseOpenLibraryWorkResponse } from './open-library-work.schema';
