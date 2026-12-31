import type { ExploreRefreshFrequency } from '@core/models/app-preferences.model';
import type {
  ExploreFeedResult,
  ExploreResolvedLanguage,
  ExploreSectionKey,
} from '../models/explore.model';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;
const MAX_SESSION_CACHE_ENTRIES = 24;

export function getExploreTtlMs(frequency: ExploreRefreshFrequency): number {
  switch (frequency) {
    case 'daily':
      return DAY_MS;
    case 'weekly':
      return WEEK_MS;
    case 'manual':
      return WEEK_MS;
    case 'off':
      return 0;
  }
}

export function buildExploreCacheKey(section: ExploreSectionKey, genre?: string): string {
  const normalizedGenre = genre?.trim().toLowerCase().replace(/\s+/g, '-') || 'all';
  return `${section}:${normalizedGenre}`;
}

export function buildExploreSessionCacheKey(
  section: ExploreSectionKey,
  language: ExploreResolvedLanguage,
  genre?: string
): string {
  const normalizedGenre = genre?.trim().toLowerCase().replace(/\s+/g, '-') || 'all';
  return `${section}:${language}:${normalizedGenre}`;
}

export function getValidSessionEntry(
  sessionCache: Map<string, ExploreFeedResult>,
  key: string
): ExploreFeedResult | null {
  const entry = sessionCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt > 0 && Date.now() > entry.expiresAt) {
    sessionCache.delete(key);
    return null;
  }
  return entry;
}

export function setSessionEntry(
  sessionCache: Map<string, ExploreFeedResult>,
  key: string,
  result: ExploreFeedResult
): void {
  if (sessionCache.has(key)) {
    sessionCache.delete(key);
  } else if (sessionCache.size >= MAX_SESSION_CACHE_ENTRIES) {
    const oldestKey = sessionCache.keys().next().value;
    if (oldestKey !== undefined) {
      sessionCache.delete(oldestKey);
    }
  }
  sessionCache.set(key, result);
}

export function shouldSkipNetwork(
  offline: boolean,
  frequency: ExploreRefreshFrequency,
  forceRefresh: boolean
): boolean {
  if (offline) {
    return true;
  }
  if (frequency === 'off') {
    return true;
  }
  if (frequency === 'manual' && !forceRefresh) {
    return true;
  }
  return false;
}

export function emptyFeed(
  section: ExploreSectionKey,
  language: ExploreResolvedLanguage,
  genre?: string
): ExploreFeedResult {
  return {
    section,
    language,
    ...(genre?.trim() ? { genre: genre.trim() } : {}),
    items: [],
    fetchedAt: 0,
    expiresAt: 0,
    origin: 'empty',
  };
}

export function createLinkedAbortController(externalSignal?: AbortSignal): {
  controller: AbortController;
  cleanup: () => void;
} {
  const controller = new AbortController();
  if (!externalSignal) {
    return { controller, cleanup: () => undefined };
  }
  if (externalSignal.aborted) {
    controller.abort(externalSignal.reason);
    return { controller, cleanup: () => undefined };
  }
  const onAbort = (): void => {
    controller.abort(externalSignal.reason);
  };
  externalSignal.addEventListener('abort', onAbort, { once: true });
  return {
    controller,
    cleanup: () => externalSignal.removeEventListener('abort', onAbort),
  };
}

export function isAbortError(error: unknown, signal: AbortSignal): boolean {
  return signal.aborted || (error instanceof Error && error.name === 'AbortError');
}
