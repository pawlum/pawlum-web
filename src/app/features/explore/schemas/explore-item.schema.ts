import '@core/zod-config';
import * as z from 'zod';
import { MAX_API_PAGES } from '../../books/schemas/metadata/metadata-common.schema';
import type { ExploreFeedResult } from '../models/explore.model';

export const MAX_EXPLORE_FEED_ITEMS = 50;
export const MAX_EXPLORE_GENRES = 12;
export const MAX_EXPLORE_AUTHORS = 20;
export const MAX_EXPLORE_TITLE_LENGTH = 400;
export const MAX_EXPLORE_AUTHOR_LENGTH = 200;
export const MAX_EXPLORE_ID_LENGTH = 200;

export const ExploreSectionKeySchema = z.enum(['trending', 'new-releases', 'for-you']);
export const ExploreResolvedLanguageSchema = z.enum(['es', 'en', 'global']);
export const ExploreProviderSourceSchema = z.enum(['openlibrary', 'googlebooks', 'applebooks']);
export const ExploreFeedOriginSchema = z.enum(['network', 'cache', 'empty']);

export const ExploreBookItemSchema = z.object({
  id: z.string().min(1).max(MAX_EXPLORE_ID_LENGTH),
  title: z.string().min(1).max(MAX_EXPLORE_TITLE_LENGTH),
  author: z.string().max(MAX_EXPLORE_AUTHOR_LENGTH),
  authors: z.array(z.string().min(1).max(MAX_EXPLORE_AUTHOR_LENGTH)).max(MAX_EXPLORE_AUTHORS),
  isbn: z.string().min(10).max(17).optional(),
  workKey: z.string().min(1).max(120).optional(),
  publisher: z.string().min(1).max(200).optional(),
  publicationYear: z.number().int().min(1000).max(2100).optional(),
  totalPages: z.number().int().min(1).max(MAX_API_PAGES).optional(),
  coverUrl: z.string().min(8).max(1000).optional(),
  synopsis: z.string().min(1).max(10_000).optional(),
  genres: z.array(z.string().min(1).max(80)).max(MAX_EXPLORE_GENRES).optional(),
  language: z.string().min(2).max(10).optional(),
  source: ExploreProviderSourceSchema,
  rank: z.number().int().min(1).max(100).optional(),
  trendScore: z.number().finite().min(0).max(1_000_000).optional(),
});

export const ExploreFeedResultSchema = z.object({
  section: ExploreSectionKeySchema,
  language: ExploreResolvedLanguageSchema,
  genre: z.string().min(1).max(80).optional(),
  items: z.array(ExploreBookItemSchema).max(MAX_EXPLORE_FEED_ITEMS),
  fetchedAt: z.number().finite().min(0),
  expiresAt: z.number().finite().min(0),
  origin: ExploreFeedOriginSchema,
});

export function isValidExploreFeedResult(payload: unknown): payload is ExploreFeedResult {
  return ExploreFeedResultSchema.safeParse(payload).success;
}
