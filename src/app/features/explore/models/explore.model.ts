export type { ExploreLanguageScope } from '@core/models/app-preferences.model';

export type ExploreResolvedLanguage = 'es' | 'en' | 'global';

export type ExploreSectionKey = 'trending' | 'new-releases' | 'for-you';

export type ExploreProviderSource = 'openlibrary' | 'googlebooks' | 'applebooks';

export type ExploreFeedOrigin = 'network' | 'cache' | 'empty';

export interface ExploreBookItem {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly authors: readonly string[];
  readonly isbn?: string;
  readonly workKey?: string;
  readonly publisher?: string;
  readonly publicationYear?: number;
  readonly totalPages?: number;
  readonly coverUrl?: string;
  readonly synopsis?: string;
  readonly genres?: readonly string[];
  readonly language?: string;
  readonly source: ExploreProviderSource;
  readonly rank?: number;
  readonly trendScore?: number;
}

export interface ExploreAuthorSummary {
  readonly name: string;
  readonly normalizedName: string;
  readonly workCount: number;
  readonly topGenres: readonly string[];
  readonly sampleCoverUrl?: string;
  readonly photoUrl?: string;
  readonly bio?: string;
  readonly birthYear?: number;
  readonly deathYear?: number;
  readonly country?: string;
  readonly openLibraryAuthorKey?: string;
  readonly wikidataId?: string;
}

export interface ExploreFeedResult {
  readonly section: ExploreSectionKey;
  readonly language: ExploreResolvedLanguage;
  readonly genre?: string;
  readonly items: readonly ExploreBookItem[];
  readonly fetchedAt: number;
  readonly expiresAt: number;
  readonly origin: ExploreFeedOrigin;
}

export interface ExploreAuthorWorksResult {
  readonly author: ExploreAuthorSummary;
  readonly books: readonly ExploreBookItem[];
  readonly fetchedAt: number;
}
