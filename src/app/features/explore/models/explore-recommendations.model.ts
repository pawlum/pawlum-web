import { InjectionToken, inject } from '@angular/core';
import type { ExploreBookItem, ExploreFeedOrigin, ExploreLanguageScope } from './explore.model';
import { LocalHeuristicRecommendationsProvider } from '../services/local-recommendations.provider';

export type ExploreRecommendationReasonKind = 'author' | 'genre' | 'discovery';

export interface ExploreRecommendationReason {
  readonly kind: ExploreRecommendationReasonKind;
  readonly seed: string;
}

export interface RecommendedExploreBookItem extends ExploreBookItem {
  readonly reason: ExploreRecommendationReason;
}

export interface RankedGenreScore {
  readonly name: string;
  readonly normalizedName: string;
  readonly score: number;
  readonly bookCount: number;
}

export interface LocalAuthorCacheEntry {
  readonly name: string;
  readonly normalizedName: string;
  readonly bookCount: number;
  readonly completedCount: number;
  readonly ratedCount: number;
  readonly averageRating: number;
  readonly score: number;
  readonly isFavorite: boolean;
}

export interface ReaderTasteProfile {
  readonly totalBooks: number;
  readonly eligibleBooksCount: number;
  readonly isColdStart: boolean;
  readonly topGenres: readonly RankedGenreScore[];
  readonly favoriteAuthors: readonly LocalAuthorCacheEntry[];
  readonly localAuthorCache: readonly LocalAuthorCacheEntry[];
  readonly exclusionSet: ReadonlySet<string>;
  readonly signature: string;
}

export interface ExploreRecommendationsCachePayload {
  readonly signature: string;
  readonly items: readonly RecommendedExploreBookItem[];
  readonly fetchedAt: number;
  readonly expiresAt: number;
}

export interface ExploreRecommendationsResult {
  readonly items: readonly RecommendedExploreBookItem[];
  readonly fetchedAt: number;
  readonly expiresAt: number;
  readonly origin: ExploreFeedOrigin;
  readonly isColdStart: boolean;
  readonly disabled: boolean;
  readonly signature: string;
}

export interface ExploreRecommendationsOptions {
  readonly forceRefresh?: boolean;
  readonly signal?: AbortSignal;
}

export interface ExploreRecommendationsProvider {
  readonly id: string;
  getRecommendations(
    profile: ReaderTasteProfile,
    scope: ExploreLanguageScope,
    signal?: AbortSignal
  ): Promise<readonly RecommendedExploreBookItem[]>;
}

export const EXPLORE_RECOMMENDATIONS_PROVIDER = new InjectionToken<ExploreRecommendationsProvider>(
  'EXPLORE_RECOMMENDATIONS_PROVIDER',
  {
    providedIn: 'root',
    factory: () => inject(LocalHeuristicRecommendationsProvider),
  }
);
