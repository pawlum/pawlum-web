import type { Book, BookStatus } from '@domain/books/models/book.model';
import type { SeriesPublicationStatus } from '@domain/series/models/series.model';

export type ExploreSagaSource = 'wikidata' | 'openlibrary' | 'hybrid';

export type ExploreSagaReasonKind = 'author' | 'genre' | 'curated';

export interface ExploreSagaRecommendationReason {
  readonly kind: ExploreSagaReasonKind;
  readonly seed: string;
}

export interface ExploreSagaVolume {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly volumeNumber?: number;
  readonly publicationYear?: number;
  readonly isbn?: string;
  readonly coverUrl?: string;
  readonly totalPages?: number;
  readonly synopsis?: string;
  readonly genres?: readonly string[];
  readonly language?: string;
  readonly workKey?: string;
}

export interface ExploreSagaItem {
  readonly id: string;
  readonly title: string;
  readonly normalizedKey: string;
  readonly authors: readonly string[];
  readonly description?: string;
  readonly expectedVolumes?: number;
  readonly publicationStatus?: SeriesPublicationStatus;
  readonly genres: readonly string[];
  readonly coverUrls: readonly string[];
  readonly volumes: readonly ExploreSagaVolume[];
  readonly source: ExploreSagaSource;
  readonly reason?: ExploreSagaRecommendationReason;
  readonly externalUrl?: string;
  readonly fetchedAt: number;
}

export interface ExploreSagaVolumeMatch {
  readonly volume: ExploreSagaVolume;
  readonly existingBook?: Book;
  readonly alreadyLinkedToSaga: boolean;
}

export interface ExploreSagaImportOptions {
  readonly initialStatus?: BookStatus;
  readonly undoLabel?: string;
}

export interface ExploreSagaImportResult {
  readonly seriesId: string;
  readonly seriesName: string;
  readonly addedCount: number;
  readonly linkedCount: number;
  readonly skippedCount: number;
}

export type ExploreSagaFeedOrigin = 'network' | 'cache' | 'offline' | 'empty' | 'error';

export interface ExploreSagaSearchResult {
  readonly items: readonly ExploreSagaItem[];
  readonly origin: ExploreSagaFeedOrigin;
  readonly fetchedAt: number;
  readonly errorMessage?: string;
}
