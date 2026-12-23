import '@core/zod-config';
import * as z from 'zod';
import type { ExploreRecommendationsCachePayload } from '../models/explore-recommendations.model';
import { ExploreBookItemSchema, MAX_EXPLORE_FEED_ITEMS } from './explore.schema';

export const MAX_RECOMMENDATION_SEED_LENGTH = 200;
export const MAX_RECOMMENDATION_ITEMS = 30;

export const ExploreRecommendationReasonSchema = z.object({
  kind: z.enum(['author', 'genre', 'discovery']),
  seed: z.string().min(1).max(MAX_RECOMMENDATION_SEED_LENGTH),
});

export const RecommendedExploreBookItemSchema = ExploreBookItemSchema.extend({
  reason: ExploreRecommendationReasonSchema,
});

export const ExploreRecommendationsCachePayloadSchema = z.object({
  signature: z.string().min(1).max(300),
  items: z
    .array(RecommendedExploreBookItemSchema)
    .max(Math.min(MAX_RECOMMENDATION_ITEMS, MAX_EXPLORE_FEED_ITEMS)),
  fetchedAt: z.number().finite().min(0),
  expiresAt: z.number().finite().min(0),
});

export function isValidExploreRecommendationsCachePayload(
  payload: unknown
): payload is ExploreRecommendationsCachePayload {
  return ExploreRecommendationsCachePayloadSchema.safeParse(payload).success;
}
