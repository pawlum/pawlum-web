import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import {
  MAX_API_ARRAY,
  MAX_API_DESCRIPTION,
  stripHtmlTags,
} from '../../books/schemas/metadata/metadata-common.schema';
import type { ExploreBookItem } from '../models/explore.model';
import {
  ExploreBookItemSchema,
  MAX_EXPLORE_AUTHOR_LENGTH,
  MAX_EXPLORE_AUTHORS,
  MAX_EXPLORE_GENRES,
} from './explore-item.schema';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function extractRawArray(payload: unknown, key: string): unknown[] | null {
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

export function boundOpenLibraryRawEntry(raw: unknown): unknown {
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

export function boundGoogleBooksRawEntry(raw: unknown): unknown {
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

export function cleanAuthors(rawAuthors?: readonly string[]): string[] {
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

export function cleanGenres(rawSubjects?: readonly string[]): string[] {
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

export function buildExploreBookItem(
  item: Omit<ExploreBookItem, 'id'> & { id: string }
): ExploreBookItem | null {
  const parsed = ExploreBookItemSchema.safeParse(item);
  return parsed.success ? parsed.data : null;
}
