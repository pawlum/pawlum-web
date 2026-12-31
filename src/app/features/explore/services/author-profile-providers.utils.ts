import {
  parseOpenLibraryAuthorDetail,
  parseWikipediaAuthorSummary,
  pickBestOpenLibraryAuthorMatch,
} from '../schemas/explore-author.schema';

const AUTHOR_PROFILE_TIMEOUT_MS = 6_000;

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<unknown> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = (): void => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} for ${url}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function fetchOpenLibraryAuthorProfile(
  authorName: string,
  signal?: AbortSignal
): Promise<{
  name: string;
  bio?: string;
  birthYear?: number;
  deathYear?: number;
  photoUrl?: string;
  openLibraryAuthorKey?: string;
  wikidataId?: string;
  topSubjects: readonly string[];
} | null> {
  const searchUrl = `https://openlibrary.org/search/authors.json?q=${encodeURIComponent(authorName)}&limit=3`;
  const searchPayload = await fetchJsonWithTimeout(searchUrl, AUTHOR_PROFILE_TIMEOUT_MS, signal);
  const match = pickBestOpenLibraryAuthorMatch(searchPayload, authorName);
  if (!match) return null;

  let detail = null;
  try {
    const detailUrl = `https://openlibrary.org/authors/${match.key}.json`;
    const detailPayload = await fetchJsonWithTimeout(detailUrl, AUTHOR_PROFILE_TIMEOUT_MS, signal);
    detail = parseOpenLibraryAuthorDetail(detailPayload, match.key);
  } catch {
    detail = null;
  }

  return {
    name: match.name,
    bio: detail?.bio,
    birthYear: detail?.birthYear ?? match.birthYear,
    deathYear: detail?.deathYear ?? match.deathYear,
    photoUrl: detail?.photoUrl,
    openLibraryAuthorKey: detail?.openLibraryAuthorKey ?? match.key,
    wikidataId: detail?.wikidataId,
    topSubjects: match.topSubjects,
  };
}

export async function fetchWikipediaAuthorSummary(
  authorName: string,
  locale: 'es' | 'en',
  signal?: AbortSignal
) {
  const slug = encodeURIComponent(authorName.trim().replace(/\s+/g, '_'));
  const primaryUrl = `https://${locale}.wikipedia.org/api/rest_v1/page/summary/${slug}`;
  try {
    const payload = await fetchJsonWithTimeout(primaryUrl, AUTHOR_PROFILE_TIMEOUT_MS, signal);
    const parsed = parseWikipediaAuthorSummary(payload);
    if (parsed) return parsed;
  } catch {
    // Fall back to English Wikipedia if localized lookup failed.
  }

  if (locale !== 'en') {
    try {
      const fallbackUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`;
      const fallbackPayload = await fetchJsonWithTimeout(
        fallbackUrl,
        AUTHOR_PROFILE_TIMEOUT_MS,
        signal
      );
      return parseWikipediaAuthorSummary(fallbackPayload);
    } catch {
      return null;
    }
  }

  return null;
}
