export type MetadataCacheNamespace = 'book' | 'saga' | 'explore' | 'author' | 'author-photo';

export const METADATA_CACHE_MAX_ENTRIES = 150;
export const METADATA_CACHE_L1_MAX_ENTRIES = 50;

const DAY_MS = 24 * 60 * 60 * 1000;

export const METADATA_CACHE_TTL_MS: Record<MetadataCacheNamespace, number> = {
  book: 7 * DAY_MS,
  saga: 14 * DAY_MS,
  explore: DAY_MS,
  author: 14 * DAY_MS,
  'author-photo': 14 * DAY_MS,
};

export interface MetadataCacheReadResult<T> {
  readonly payload: T;
  readonly createdAt: number;
  readonly expiresAt: number;
}

export interface MetadataCacheEntry<T = unknown> {
  readonly key: string;
  readonly namespace: MetadataCacheNamespace;
  readonly createdAt: number;
  readonly lastAccessedAt: number;
  readonly expiresAt: number;
  readonly payload: T;
}

export interface MetadataCacheStats {
  readonly entryCount: number;
  readonly bookCount: number;
  readonly sagaCount: number;
}
