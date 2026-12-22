import '@core/zod-config';
import * as z from 'zod';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import type { ExploreAuthorSummary, ExploreAuthorWorksResult } from '../models/explore.model';

const MAX_AUTHOR_BIO_LENGTH = 2_400;
const MAX_AUTHOR_DOCS = 5;
const MAX_AUTHOR_TOP_SUBJECTS = 6;
const MAX_AUTHOR_BOOKS_CACHED = 50;

const OpenLibraryBioSchema = z.union([
  z.string().max(10_000),
  z.object({
    value: z.string().max(10_000),
  }),
]);

export const OpenLibraryAuthorSearchDocSchema = z.object({
  key: z.string().min(1).max(64).optional(),
  name: z.string().min(1).max(200).optional(),
  birth_date: z.string().max(80).optional(),
  death_date: z.string().max(80).optional(),
  top_work: z.string().max(300).optional(),
  work_count: z.number().int().min(0).max(100_000).optional(),
  top_subjects: z.array(z.string().max(120)).max(25).optional(),
});

export const OpenLibraryAuthorSearchResponseSchema = z.object({
  docs: z.array(z.unknown()).max(20).default([]),
});

export const OpenLibraryAuthorDetailSchema = z.object({
  key: z.string().min(1).max(64).optional(),
  name: z.string().min(1).max(200).optional(),
  bio: OpenLibraryBioSchema.optional(),
  birth_date: z.string().max(80).optional(),
  death_date: z.string().max(80).optional(),
  photos: z.array(z.number().int().min(-10).max(2_000_000_000)).max(20).optional(),
  remote_ids: z
    .object({
      wikidata: z.string().min(1).max(40).optional(),
    })
    .optional(),
});

export const WikipediaSummarySchema = z.object({
  type: z.string().max(40).optional(),
  title: z.string().min(1).max(250).optional(),
  description: z.string().max(400).optional(),
  extract: z.string().max(10_000).optional(),
  thumbnail: z
    .object({
      source: z.string().min(1).max(1_000),
    })
    .optional(),
});

export const CachedExploreAuthorSummarySchema = z.object({
  name: z.string().min(1).max(200),
  normalizedName: z.string().min(1).max(200),
  workCount: z.number().int().min(0).max(100_000),
  topGenres: z.array(z.string().max(120)).max(20),
  sampleCoverUrl: z.string().max(1_000).optional(),
  photoUrl: z.string().max(1_000).optional(),
  bio: z.string().max(MAX_AUTHOR_BIO_LENGTH).optional(),
  birthYear: z.number().int().min(1).max(2100).optional(),
  deathYear: z.number().int().min(1).max(2100).optional(),
  country: z.string().max(120).optional(),
  openLibraryAuthorKey: z.string().max(64).optional(),
  wikidataId: z.string().max(40).optional(),
});

export const CachedExploreAuthorWorksResultSchema = z.object({
  author: CachedExploreAuthorSummarySchema,
  books: z.array(z.unknown()).max(MAX_AUTHOR_BOOKS_CACHED),
  fetchedAt: z.number().finite().min(0),
});

export const AuthorPhotoCacheRecordSchema = z.object({
  photoUrl: z.string().min(1).max(1_000).nullable(),
  checkedAt: z.number().finite().min(0),
});

export interface AuthorPhotoCacheRecord {
  readonly photoUrl: string | null;
  readonly checkedAt: number;
}

export interface ParsedAuthorSearchMatch {
  readonly key: string;
  readonly name: string;
  readonly birthYear?: number;
  readonly deathYear?: number;
  readonly topSubjects: readonly string[];
}

export interface ParsedOpenLibraryAuthorDetail {
  readonly bio?: string;
  readonly birthYear?: number;
  readonly deathYear?: number;
  readonly photoUrl?: string;
  readonly openLibraryAuthorKey?: string;
  readonly wikidataId?: string;
}

export interface ParsedWikipediaAuthorSummary {
  readonly bio?: string;
  readonly photoUrl?: string;
  readonly description?: string;
  readonly country?: string;
}

export function sanitizeAuthorPlainText(
  raw: string | undefined,
  maxLength = MAX_AUTHOR_BIO_LENGTH
): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\{\{[^}]+\}\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return undefined;
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
}

export function extractYearFromDateString(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const match = raw.match(/\b(\d{4})\b/);
  if (!match) return undefined;
  const year = Number.parseInt(match[1], 10);
  if (!Number.isFinite(year) || year < 1 || year > 2100) return undefined;
  return year;
}

export function normalizeOpenLibraryAuthorKey(rawKey: string | undefined): string | undefined {
  if (!rawKey) return undefined;
  const cleaned = rawKey.trim().replace(/^\/?authors\//i, '');
  return /^OL\d+A$/i.test(cleaned) ? cleaned.toUpperCase() : undefined;
}

export function isSafeHttpsUrl(rawUrl: string | undefined): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('https://')) return undefined;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function pickBestOpenLibraryAuthorMatch(
  payload: unknown,
  targetAuthorName: string
): ParsedAuthorSearchMatch | null {
  const envelope = OpenLibraryAuthorSearchResponseSchema.safeParse(payload);
  if (!envelope.success) return null;

  const targetNormalized = normalizeSearchText(targetAuthorName);
  const docs = envelope.data.docs.slice(0, MAX_AUTHOR_DOCS);
  let best: ParsedAuthorSearchMatch | null = null;
  let bestScore = -1;

  for (const rawDoc of docs) {
    const parsed = OpenLibraryAuthorSearchDocSchema.safeParse(rawDoc);
    if (!parsed.success) continue;

    const key = normalizeOpenLibraryAuthorKey(parsed.data.key);
    const name = parsed.data.name?.trim();
    if (!key || !name) continue;

    const candidateNormalized = normalizeSearchText(name);
    let score = 0;
    if (candidateNormalized === targetNormalized) {
      score += 100;
    } else if (
      candidateNormalized.includes(targetNormalized) ||
      targetNormalized.includes(candidateNormalized)
    ) {
      score += 40;
    }
    score += Math.min(30, parsed.data.work_count ?? 0);

    if (score > bestScore) {
      bestScore = score;
      best = {
        key,
        name,
        birthYear: extractYearFromDateString(parsed.data.birth_date),
        deathYear: extractYearFromDateString(parsed.data.death_date),
        topSubjects: (parsed.data.top_subjects ?? [])
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, MAX_AUTHOR_TOP_SUBJECTS),
      };
    }
  }

  return best;
}

export function parseOpenLibraryAuthorDetail(
  payload: unknown,
  fallbackKey?: string
): ParsedOpenLibraryAuthorDetail | null {
  const parsed = OpenLibraryAuthorDetailSchema.safeParse(payload);
  if (!parsed.success) return null;

  const key =
    normalizeOpenLibraryAuthorKey(parsed.data.key) ?? normalizeOpenLibraryAuthorKey(fallbackKey);
  const rawBio = typeof parsed.data.bio === 'string' ? parsed.data.bio : parsed.data.bio?.value;
  const positivePhotoId = parsed.data.photos?.find((id) => id > 0);
  const photoUrl = positivePhotoId
    ? `https://covers.openlibrary.org/a/id/${positivePhotoId}-M.jpg`
    : key
      ? `https://covers.openlibrary.org/a/olid/${key}-M.jpg?default=false`
      : undefined;

  const wikidataRaw = parsed.data.remote_ids?.wikidata?.trim();
  const wikidataId =
    wikidataRaw && /^Q\d+$/i.test(wikidataRaw) ? wikidataRaw.toUpperCase() : undefined;

  return {
    bio: sanitizeAuthorPlainText(rawBio),
    birthYear: extractYearFromDateString(parsed.data.birth_date),
    deathYear: extractYearFromDateString(parsed.data.death_date),
    photoUrl: isSafeHttpsUrl(photoUrl),
    openLibraryAuthorKey: key,
    wikidataId,
  };
}

const WIKIPEDIA_AUTHOR_HINT_REGEX =
  /\b(writer|author|novelist|poet|playwright|essayist|journalist|historian|biographer|screenwriter|escritor|escritora|autor|autora|novelista|poeta|dramaturgo|dramaturga|ensayista|periodista|historiador|historiadora|literat|comic|mangaka|philosopher|filósofo|filósofa)\b/i;

export function inferCountryFromWikipediaDescription(
  description: string | undefined
): string | undefined {
  if (!description) return undefined;
  const trimmed = description.trim();
  const esMatch = trimmed.match(
    /\b(?:escritor|escritora|autor|autora|novelista|poeta|dramaturgo|dramaturga|ensayista)\s+([a-záéíóúüñ]{4,24})(?:\s|\(|,|$)/i
  );
  if (esMatch?.[1]) {
    const word = esMatch[1].trim();
    return word.charAt(0).toUpperCase() + word.slice(1);
  }
  const enMatch = trimmed.match(
    /^([A-Z][a-z]+(?:-[a-z]+)?)\s+(?:[a-z]+\s+){0,2}(?:writer|author|novelist|poet|playwright|essayist|journalist|historian)\b/
  );
  if (enMatch?.[1]) {
    return enMatch[1].trim();
  }
  return undefined;
}

export function parseWikipediaAuthorSummary(payload: unknown): ParsedWikipediaAuthorSummary | null {
  const parsed = WikipediaSummarySchema.safeParse(payload);
  if (!parsed.success) return null;

  if (parsed.data.type === 'disambiguation' || parsed.data.type === 'no-extract') {
    return null;
  }

  const description = sanitizeAuthorPlainText(parsed.data.description, 200);
  const extract = sanitizeAuthorPlainText(parsed.data.extract);
  const looksLikeAuthor =
    WIKIPEDIA_AUTHOR_HINT_REGEX.test(description ?? '') ||
    WIKIPEDIA_AUTHOR_HINT_REGEX.test((extract ?? '').slice(0, 260));

  if (!looksLikeAuthor) {
    return null;
  }

  return {
    bio: extract,
    photoUrl: isSafeHttpsUrl(parsed.data.thumbnail?.source),
    description,
    country: inferCountryFromWikipediaDescription(description),
  };
}

export function isValidExploreAuthorWorksResult(
  payload: unknown
): payload is ExploreAuthorWorksResult {
  if (!payload || typeof payload !== 'object') return false;
  const result = CachedExploreAuthorWorksResultSchema.safeParse(payload);
  if (!result.success) return false;
  const author = result.data.author as ExploreAuthorSummary;
  return Boolean(author.name && author.normalizedName);
}

export function isValidAuthorPhotoCacheRecord(payload: unknown): payload is AuthorPhotoCacheRecord {
  if (!payload || typeof payload !== 'object') return false;
  const result = AuthorPhotoCacheRecordSchema.safeParse(payload);
  if (!result.success) return false;
  if (result.data.photoUrl === null) return true;
  return Boolean(isSafeHttpsUrl(result.data.photoUrl));
}

export function getAuthorInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .map((part) => part.match(/[\p{L}\p{N}]/u)?.[0] ?? '')
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].toUpperCase();
  return `${parts[0]}${parts[parts.length - 1]}`.toUpperCase();
}
