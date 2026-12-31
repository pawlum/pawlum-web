import {
  MetadataCacheEntry,
  MetadataCacheNamespace,
  MetadataCacheStats,
} from '../models/metadata-cache.model';

export function isValidEntry(raw: unknown): raw is MetadataCacheEntry<unknown> {
  if (!raw || typeof raw !== 'object') {
    return false;
  }
  const e = raw as Record<string, unknown>;
  return (
    typeof e['key'] === 'string' &&
    e['key'].length >= 1 &&
    e['key'].length <= 512 &&
    (e['namespace'] === 'book' ||
      e['namespace'] === 'saga' ||
      e['namespace'] === 'explore' ||
      e['namespace'] === 'author') &&
    typeof e['createdAt'] === 'number' &&
    Number.isFinite(e['createdAt']) &&
    e['createdAt'] >= 0 &&
    typeof e['lastAccessedAt'] === 'number' &&
    Number.isFinite(e['lastAccessedAt']) &&
    e['lastAccessedAt'] >= 0 &&
    typeof e['expiresAt'] === 'number' &&
    Number.isFinite(e['expiresAt']) &&
    e['expiresAt'] >= 0
  );
}

export const EMPTY_STATS: MetadataCacheStats = {
  entryCount: 0,
  bookCount: 0,
  sagaCount: 0,
};

export function normalizeMetadataCacheKey(
  namespace: MetadataCacheNamespace,
  rawKey: string,
  locale = 'es'
): string {
  const normalizedKey = rawKey.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 480);
  const normalizedLocale = locale.trim().toLowerCase().slice(0, 16) || 'es';
  return `${namespace}:${normalizedKey}:${normalizedLocale}`;
}

export function computeStats(
  entries: ReadonlyArray<{ namespace: MetadataCacheNamespace }>
): MetadataCacheStats {
  let bookCount = 0;
  let sagaCount = 0;
  let otherCount = 0;
  for (const entry of entries) {
    if (entry.namespace === 'book') {
      bookCount++;
    } else if (entry.namespace === 'saga') {
      sagaCount++;
    } else {
      otherCount++;
    }
  }
  return {
    entryCount: bookCount + sagaCount + otherCount,
    bookCount,
    sagaCount,
  };
}
