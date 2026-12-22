import {
  resolveRootGenreId,
  resolveRootGenreLabel,
  resolveRootGenreProviderQuery,
} from '@domain/books/utils/genre-taxonomy.utils';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';

export interface ExploreGenrePill {
  readonly key: string;
  readonly label: string;
  readonly providerQuery: string;
}

export function normalizeExploreGenreKey(raw: string): string {
  const normalized = normalizeSearchText(raw).replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  const rootId = resolveRootGenreId(raw);
  return rootId ? resolveRootGenreProviderQuery(rootId) : normalized;
}

export function toExploreGenreProviderQuery(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const rootId = resolveRootGenreId(trimmed);
  return rootId ? resolveRootGenreProviderQuery(rootId) : trimmed;
}

export function formatExploreGenreLabel(raw: string, locale: 'es' | 'en'): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const rootId = resolveRootGenreId(trimmed);
  return rootId ? resolveRootGenreLabel(rootId, locale) : trimmed;
}

function formatSubjectClause(rawGenre: string): string {
  const mapped = toExploreGenreProviderQuery(rawGenre).replace(/"/g, '').trim();
  if (!mapped) return '';
  return /\s/.test(mapped) ? `subject:"${mapped}"` : `subject:${mapped}`;
}

export function formatOpenLibrarySubjectQuery(rawGenre: string): string {
  return formatSubjectClause(rawGenre);
}

export function formatGoogleBooksSubjectQuery(rawGenre: string): string {
  return formatSubjectClause(rawGenre);
}

export function buildExploreGenrePills(
  profileGenres: readonly string[],
  defaultGenres: readonly string[],
  locale: 'es' | 'en',
  limit = 6
): ExploreGenrePill[] {
  const pills: ExploreGenrePill[] = [];
  const seenKeys = new Set<string>();

  for (const raw of [...profileGenres, ...defaultGenres]) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = normalizeExploreGenreKey(trimmed);
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);

    pills.push({
      key,
      label: formatExploreGenreLabel(trimmed, locale),
      providerQuery: toExploreGenreProviderQuery(trimmed),
    });

    if (pills.length >= limit) break;
  }

  return pills;
}
