import { Book } from '@domain/books/models/book.model';
import { SagaSortOption } from '@core/models/series-preferences.model';

export {
  DEFAULT_SAGA_SORT,
  DEFAULT_SAGA_VIEW_MODE,
  SAGA_SORT_OPTIONS,
  SAGA_VIEW_MODES,
  isSagaSortOption,
  isSagaViewMode,
} from '@core/models/series-preferences.model';
export type { SagaSortOption, SagaViewMode } from '@core/models/series-preferences.model';

export type SeriesPublicationStatus = 'ongoing' | 'completed' | 'hiatus';

export type SeriesUserStatus = 'active' | 'dropped';

export type SagaBentoScale = 'compact' | 'medium' | 'showcase';

export type SagaFilterStatus = 'all' | 'reading' | 'completed' | 'pending' | 'has-gaps' | 'dropped';

export type SagaPublicationStatusFilter = 'all' | SeriesPublicationStatus | 'unset';

export type SagaVolumeRangeFilter = 'all' | 'short' | 'medium' | 'epic';

export type SagaRatingFilter = 'all' | '3' | '4' | '4.5' | 'unrated';

export type SagaCoverFilter = 'all' | 'complete-covers' | 'missing-covers';

export interface SeriesMetadata {
  id: string;
  normalizedKey: string;
  name: string;
  expectedVolumes?: number;
  publicationStatus?: SeriesPublicationStatus;
  userStatus?: SeriesUserStatus;
  description?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SagaVolumeSlot {
  volumeNumber: number | null;
  kind: 'owned' | 'missing';
  book?: Book;
}

export interface SagaAggregation {
  id: string;
  normalizedKey: string;
  name: string;
  authors: string[];
  books: Book[];
  timelineSlots: SagaVolumeSlot[];
  metadata?: SeriesMetadata;
  ownedCount: number;
  expectedVolumes?: number;
  totalTargetVolumes: number;
  completedCount: number;
  readingCount: number;
  pendingCount: number;
  abandonedCount: number;
  discardedCount: number;
  isDropped: boolean;
  missingVolumes: number[];
  totalPages: number;
  readPages: number;
  progressPercent: number;
  averageRating?: number;
  totalReadingMinutes: number;
  nextBookToRead: Book | null;
  statusCategory: 'reading' | 'completed' | 'pending' | 'dropped';
  bentoScale: SagaBentoScale;
  lastActivityAt: string;
}

export interface SagaStatusCounts {
  all: number;
  reading: number;
  completed: number;
  pending: number;
  hasGaps: number;
  dropped: number;
}

export interface SagaFilterState {
  searchQuery: string;
  status: SagaFilterStatus;
  sort: SagaSortOption;
  publicationStatus: SagaPublicationStatusFilter;
  volumeRange: SagaVolumeRangeFilter;
  ratingFilter: SagaRatingFilter;
  format: string;
  genres: string[];
  author?: string;
  readingYear?: number;
  coverFilter: SagaCoverFilter;
}

export const DEFAULT_SAGA_FILTER_STATE: Readonly<SagaFilterState> = Object.freeze({
  searchQuery: '',
  status: 'all',
  sort: 'recent',
  publicationStatus: 'all',
  volumeRange: 'all',
  ratingFilter: 'all',
  format: 'all',
  genres: [],
  coverFilter: 'all',
});
