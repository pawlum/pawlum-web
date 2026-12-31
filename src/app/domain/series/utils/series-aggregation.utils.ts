export { buildSagaAggregations } from './series-volume-gaps.utils';
import { getLocaleCollator } from '@core/utils/date-formatter';
import { Book } from '@domain/books/models/book.model';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import { normalizeBookFormat } from '@domain/books/utils/book-format.utils';
import { normalizeGenreKey, normalizeGenreTag } from '@domain/books/utils/tag-normalization.utils';
import {
  SagaAggregation,
  SagaFilterState,
  SagaStatusCounts,
  SeriesMetadata,
} from '@domain/series/models/series.model';
import {
  matchesNormalizedSagaSearch,
  matchesSagaAdvancedFilters,
  normalizeSeriesKey,
} from '@domain/series/utils/series.utils';

export interface ExistingSeriesOption {
  id: string;
  normalizedKey: string;
  name: string;
  count: number;
  nextVolumeNumber: number;
}

export interface SagaFacetCounts {
  genres: { tag: string; count: number }[];
  authors: { name: string; count: number }[];
  formats: { name: string; count: number }[];
  readingYears: number[];
}

export function buildExistingSeriesOptions(
  sagas: readonly SagaAggregation[],
  metadataList: readonly SeriesMetadata[]
): ExistingSeriesOption[] {
  const options: ExistingSeriesOption[] = [];
  const seenKeys = new Set<string>();

  for (const saga of sagas) {
    seenKeys.add(saga.normalizedKey);
    const maxOwnedVolume = saga.books.reduce((max, book) => {
      const vol = book.series?.volumeNumber;
      return typeof vol === 'number' && Number.isInteger(vol) && vol > max ? vol : max;
    }, 0);

    options.push({
      id: saga.id,
      normalizedKey: saga.normalizedKey,
      name: saga.name,
      count: saga.ownedCount,
      nextVolumeNumber: maxOwnedVolume + 1,
    });
  }

  for (const meta of metadataList) {
    if (!seenKeys.has(meta.normalizedKey)) {
      seenKeys.add(meta.normalizedKey);
      options.push({
        id: meta.id,
        normalizedKey: meta.normalizedKey,
        name: meta.name,
        count: 0,
        nextVolumeNumber: 1,
      });
    }
  }

  const baseCollator = getLocaleCollator('es-ES', { sensitivity: 'base' });
  return options.sort((a, b) => baseCollator.compare(a.name, b.name));
}

export function computeSagaStatusCounts(
  sagas: readonly SagaAggregation[],
  searchQuery: string,
  state: SagaFilterState,
  readingYearsByBook: ReadonlyMap<string, ReadonlySet<number>>
): SagaStatusCounts {
  const normalizedQuery = normalizeSeriesKey(searchQuery);
  const counts: SagaStatusCounts = {
    all: 0,
    reading: 0,
    completed: 0,
    pending: 0,
    hasGaps: 0,
    dropped: 0,
  };

  for (const saga of sagas) {
    if (
      !matchesNormalizedSagaSearch(saga, normalizedQuery) ||
      !matchesSagaAdvancedFilters(saga, state, readingYearsByBook)
    ) {
      continue;
    }
    counts.all++;
    counts[saga.statusCategory]++;
    if (!saga.isDropped && saga.missingVolumes.length > 0) {
      counts.hasGaps++;
    }
  }

  return counts;
}

export function computeSagaFacetCounts(
  sagas: readonly SagaAggregation[],
  readingYearsByBook: ReadonlyMap<string, ReadonlySet<number>>
): SagaFacetCounts {
  const genreCounts = new Map<string, { tag: string; count: number }>();
  const authorCounts = new Map<string, { name: string; count: number }>();
  const formatCounts = new Map<string, { name: string; count: number }>();
  const readingYears = new Set<number>();

  for (const saga of sagas) {
    const seenGenres = new Set<string>();
    const seenAuthors = new Set<string>();
    const seenFormats = new Set<string>();

    for (const author of saga.authors) {
      const trimmed = author.trim();
      const key = normalizeSearchText(trimmed);
      if (!trimmed || !key || seenAuthors.has(key)) continue;
      seenAuthors.add(key);
      const entry = authorCounts.get(key);
      if (entry) entry.count++;
      else authorCounts.set(key, { name: trimmed, count: 1 });
    }

    for (const book of saga.books) {
      for (const rawGenre of book.genre ?? []) {
        const displayTag = normalizeGenreTag(rawGenre);
        const key = normalizeGenreKey(displayTag);
        if (!displayTag || !key || seenGenres.has(key)) continue;
        seenGenres.add(key);
        const entry = genreCounts.get(key);
        if (entry) entry.count++;
        else genreCounts.set(key, { tag: displayTag, count: 1 });
      }

      const rawFormats = book.formats && book.formats.length > 0 ? book.formats : [book.format];
      for (const rawFormat of rawFormats) {
        const normalizedFormat = normalizeBookFormat(rawFormat);
        const formatKey = normalizedFormat.toLowerCase();
        if (normalizedFormat && !seenFormats.has(formatKey)) {
          seenFormats.add(formatKey);
          const entry = formatCounts.get(formatKey);
          if (entry) entry.count++;
          else formatCounts.set(formatKey, { name: normalizedFormat, count: 1 });
        }
      }

      const bookYears = readingYearsByBook.get(book.id);
      if (bookYears) {
        for (const year of bookYears) readingYears.add(year);
      }
    }
  }

  const baseCollator = getLocaleCollator('es-ES', { sensitivity: 'base' });
  return {
    genres: [...genreCounts.values()].sort(
      (a, b) => b.count - a.count || baseCollator.compare(a.tag, b.tag)
    ),
    authors: [...authorCounts.values()].sort(
      (a, b) => b.count - a.count || baseCollator.compare(a.name, b.name)
    ),
    formats: [...formatCounts.values()].sort(
      (a, b) => b.count - a.count || baseCollator.compare(a.name, b.name)
    ),
    readingYears: [...readingYears].sort((a, b) => b - a),
  };
}

export function buildLinkedSeriesBooks(
  currentBooks: readonly Book[],
  bookIds: readonly string[],
  canonicalId: string,
  canonicalName: string,
  startingVolume: number,
  nowIso: string
): Book[] {
  const modifiedBooks: Book[] = [];
  let nextVolume = startingVolume;

  for (const bookId of bookIds) {
    const book = currentBooks.find((b) => b.id === bookId);
    if (!book) continue;
    modifiedBooks.push({
      ...book,
      series: {
        ...book.series,
        id: canonicalId,
        name: canonicalName,
        volumeNumber: nextVolume,
      },
      updatedAt: nowIso,
    });
    nextVolume++;
  }

  return modifiedBooks;
}

export interface SeriesMetadataUpsertInput {
  id?: string;
  normalizedKey?: string;
  name: string;
  expectedVolumes?: number | null;
  publicationStatus?: SeriesMetadata['publicationStatus'] | null;
  userStatus?: SeriesMetadata['userStatus'] | null;
  description?: string | null;
  notes?: string | null;
}

export function buildUpsertedSeriesMetadata(
  payload: SeriesMetadataUpsertInput,
  existing: SeriesMetadata | undefined,
  canonicalId: string,
  targetNormalizedKey: string,
  trimmedName: string,
  nowIso: string
): SeriesMetadata {
  const expectedVolumes =
    payload.expectedVolumes === null
      ? undefined
      : typeof payload.expectedVolumes === 'number' &&
          Number.isInteger(payload.expectedVolumes) &&
          payload.expectedVolumes > 0
        ? payload.expectedVolumes
        : existing?.expectedVolumes;

  const publicationStatus =
    payload.publicationStatus === null
      ? undefined
      : payload.publicationStatus !== undefined
        ? payload.publicationStatus
        : existing?.publicationStatus;

  const userStatus =
    payload.userStatus === null
      ? undefined
      : payload.userStatus !== undefined
        ? payload.userStatus
        : existing?.userStatus;

  const description =
    payload.description === null
      ? undefined
      : typeof payload.description === 'string'
        ? payload.description.trim() || undefined
        : existing?.description;

  const notes =
    payload.notes === null
      ? undefined
      : typeof payload.notes === 'string'
        ? payload.notes.trim() || undefined
        : existing?.notes;

  return {
    id: canonicalId,
    normalizedKey: targetNormalizedKey,
    name: trimmedName,
    expectedVolumes,
    publicationStatus,
    userStatus,
    description,
    notes,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
}
