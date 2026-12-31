import '@core/zod-config';
import * as z from 'zod';
import { MAX_API_ARRAY, boundedDescription, stripHtmlTags } from './metadata-common.schema';
import { extractOpenLibraryDescription } from './open-library-mapper.utils';

const OpenLibraryDescriptionSchema = z.union([
  boundedDescription,
  z.object({ value: boundedDescription }).passthrough(),
]);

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
