import { matchesBookFormats } from '@domain/books/utils/book-format.utils';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import { normalizeGenreKey } from '@domain/books/utils/tag-normalization.utils';
import {
  extractYearFromIsoPrefix,
  isValidReadingActivityYear,
} from '@core/utils/temporal-bounds.utils';
import {
  SagaAggregation,
  SagaCoverFilter,
  SagaFilterState,
  SagaFilterStatus,
  SagaPublicationStatusFilter,
  SagaRatingFilter,
  SagaVolumeRangeFilter,
} from '@domain/series/models/series.model';
import { normalizeSeriesKey } from './series-key.utils';

/**
 * Checks whether a saga matches the search query across saga name, authors, book titles, or notes.
 */
/**
 * Checks whether a saga matches an already-normalized search query.
 */
export function matchesNormalizedSagaSearch(
  saga: SagaAggregation,
  normalizedQuery: string
): boolean {
  if (!normalizedQuery) {
    return true;
  }

  if (normalizeSeriesKey(saga.name).includes(normalizedQuery)) {
    return true;
  }

  if (saga.authors.some((author) => normalizeSeriesKey(author).includes(normalizedQuery))) {
    return true;
  }

  if (saga.books.some((book) => normalizeSeriesKey(book.title).includes(normalizedQuery))) {
    return true;
  }

  if (saga.metadata?.notes && normalizeSeriesKey(saga.metadata.notes).includes(normalizedQuery)) {
    return true;
  }

  return false;
}

export function matchesSagaSearch(saga: SagaAggregation, query: string): boolean {
  return matchesNormalizedSagaSearch(saga, normalizeSeriesKey(query));
}

/**
 * Checks whether a saga matches the selected status filter chip.
 */
export function matchesSagaStatusFilter(saga: SagaAggregation, status: SagaFilterStatus): boolean {
  switch (status) {
    case 'all':
      return true;
    case 'reading':
      return saga.statusCategory === 'reading';
    case 'completed':
      return saga.statusCategory === 'completed';
    case 'pending':
      return saga.statusCategory === 'pending';
    case 'has-gaps':
      return !saga.isDropped && saga.missingVolumes.length > 0;
    case 'dropped':
      return saga.isDropped || saga.statusCategory === 'dropped';
  }
}

/**
 * Checks whether a saga matches the selected publication status filter.
 */
export function matchesSagaPublicationStatus(
  saga: SagaAggregation,
  publicationStatus: SagaPublicationStatusFilter
): boolean {
  if (publicationStatus === 'all') {
    return true;
  }
  const current = saga.metadata?.publicationStatus;
  if (publicationStatus === 'unset') {
    return current === undefined;
  }
  return current === publicationStatus;
}

/**
 * Checks whether a saga's total target volume count matches the selected tier.
 */
export function matchesSagaVolumeRange(
  saga: SagaAggregation,
  volumeRange: SagaVolumeRangeFilter
): boolean {
  switch (volumeRange) {
    case 'all':
      return true;
    case 'short':
      return saga.totalTargetVolumes <= 3;
    case 'medium':
      return saga.totalTargetVolumes >= 4 && saga.totalTargetVolumes <= 6;
    case 'epic':
      return saga.totalTargetVolumes >= 7;
  }
}

/**
 * Checks whether a saga's average rating matches the selected rating filter.
 */
export function matchesSagaRating(saga: SagaAggregation, ratingFilter: SagaRatingFilter): boolean {
  const avg = saga.averageRating;
  switch (ratingFilter) {
    case 'all':
      return true;
    case 'unrated':
      return avg === undefined;
    case '3':
      return avg !== undefined && avg >= 6;
    case '4':
      return avg !== undefined && avg >= 8;
    case '4.5':
      return avg !== undefined && avg >= 9;
  }
}

/**
 * Checks whether at least one book in the saga matches the selected format.
 */
export function matchesSagaFormat(saga: SagaAggregation, format: string): boolean {
  if (!format || format === 'all') {
    return true;
  }
  return saga.books.some((book) => matchesBookFormats(book, format));
}

/**
 * Checks whether at least one book in the saga matches any of the selected genres (OR semantics).
 */
export function matchesSagaGenres(saga: SagaAggregation, genres: readonly string[]): boolean {
  if (!genres || genres.length === 0) {
    return true;
  }
  const normalizedTargets = new Set(genres.map((g) => normalizeGenreKey(g)).filter(Boolean));
  if (normalizedTargets.size === 0) {
    return true;
  }
  return saga.books.some((book) =>
    (book.genre ?? []).some((tag) => {
      const genreKey = normalizeGenreKey(tag);
      return Boolean(genreKey && normalizedTargets.has(genreKey));
    })
  );
}

/**
 * Checks whether a saga's authors include the selected author (case- and diacritic-insensitive).
 */
export function matchesSagaAuthor(saga: SagaAggregation, author?: string): boolean {
  const target = normalizeSearchText(author);
  if (!target) {
    return true;
  }
  return saga.authors.some((item) => normalizeSearchText(item) === target);
}

/**
 * Checks whether a saga has at least one book started, finished, or logged in `readingYear`.
 */
export function matchesSagaReadingYear(
  saga: SagaAggregation,
  readingYear?: number,
  readingYearsByBook?: ReadonlyMap<string, ReadonlySet<number>>
): boolean {
  if (readingYear === undefined) {
    return true;
  }
  return saga.books.some((book) => {
    if (readingYearsByBook?.get(book.id)?.has(readingYear)) {
      return true;
    }
    const startYear = extractYearFromIsoPrefix(book.startDate);
    const endYear = extractYearFromIsoPrefix(book.endDate);
    return (
      (startYear === readingYear && isValidReadingActivityYear(startYear)) ||
      (endYear === readingYear && isValidReadingActivityYear(endYear))
    );
  });
}

/**
 * Checks whether a saga matches the selected cover completeness filter.
 */
export function matchesSagaCoverFilter(
  saga: SagaAggregation,
  coverFilter: SagaCoverFilter
): boolean {
  switch (coverFilter) {
    case 'all':
      return true;
    case 'missing-covers':
      return saga.books.some((book) => !book.coverUrl?.trim());
    case 'complete-covers':
      return saga.books.length > 0 && saga.books.every((book) => Boolean(book.coverUrl?.trim()));
  }
}

/**
 * Checks whether a saga matches all advanced secondary filter criteria.
 */
export function matchesSagaAdvancedFilters(
  saga: SagaAggregation,
  state: Pick<
    SagaFilterState,
    | 'publicationStatus'
    | 'volumeRange'
    | 'ratingFilter'
    | 'format'
    | 'genres'
    | 'author'
    | 'readingYear'
    | 'coverFilter'
  >,
  readingYearsByBook?: ReadonlyMap<string, ReadonlySet<number>>
): boolean {
  return (
    matchesSagaPublicationStatus(saga, state.publicationStatus) &&
    matchesSagaVolumeRange(saga, state.volumeRange) &&
    matchesSagaRating(saga, state.ratingFilter) &&
    matchesSagaFormat(saga, state.format) &&
    matchesSagaGenres(saga, state.genres) &&
    matchesSagaAuthor(saga, state.author) &&
    matchesSagaReadingYear(saga, state.readingYear, readingYearsByBook) &&
    matchesSagaCoverFilter(saga, state.coverFilter)
  );
}

/**
 * Counts how many advanced (secondary) saga filters are currently active.
 */
export function countActiveSagaAdvancedFilters(
  state: Pick<
    SagaFilterState,
    | 'publicationStatus'
    | 'volumeRange'
    | 'ratingFilter'
    | 'format'
    | 'genres'
    | 'author'
    | 'readingYear'
    | 'coverFilter'
  >
): number {
  let count = 0;
  if (state.publicationStatus !== 'all') {
    count++;
  }
  if (state.volumeRange !== 'all') {
    count++;
  }
  if (state.ratingFilter !== 'all') {
    count++;
  }
  if (state.format && state.format !== 'all') {
    count++;
  }
  if (state.genres.length > 0) {
    count++;
  }
  if (state.author?.trim()) {
    count++;
  }
  if (state.readingYear !== undefined) {
    count++;
  }
  if (state.coverFilter !== 'all') {
    count++;
  }
  return count;
}
