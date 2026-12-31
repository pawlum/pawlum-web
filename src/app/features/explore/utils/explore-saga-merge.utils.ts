import { getLocaleCollator } from '@core/utils/date-formatter';
import type { Book } from '@domain/books/models/book.model';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import { sanitizeSynopsisText } from '../../books/schemas/metadata/metadata-common.schema';
import { normalizeTextForComparison } from '../../books/utils/metadata-matching.utils';
import type { SagaMetadataCandidate } from '../../series/models/series-metadata-lookup.model';
import type {
  ExploreSagaItem,
  ExploreSagaRecommendationReason,
  ExploreSagaSource,
  ExploreSagaVolume,
  ExploreSagaVolumeMatch,
} from '../models/explore-saga.model';
import { buildTitleAuthorKey, normalizeBookIsbn } from './reader-taste-profile.utils';

const MAX_DESCRIPTION_LENGTH = 500;
const MAX_COVER_URLS = 4;
const MAX_VOLUMES_PER_SAGA = 100;

function truncateDescription(text?: string): string | undefined {
  const sanitized = sanitizeSynopsisText(text);
  if (!sanitized) return undefined;
  return sanitized.length > MAX_DESCRIPTION_LENGTH
    ? sanitized.slice(0, MAX_DESCRIPTION_LENGTH).trim()
    : sanitized;
}

export function mapSagaCandidateToExploreSagaItem(
  candidate: SagaMetadataCandidate,
  reason?: ExploreSagaRecommendationReason,
  fetchedAt: number = Date.now(),
  genres: readonly string[] = []
): ExploreSagaItem {
  const normalizedKey =
    normalizeSeriesKey(candidate.title) || normalizeTextForComparison(candidate.id);
  const primaryAuthor = candidate.authors[0] ?? '';

  const volumes: ExploreSagaVolume[] = candidate.volumes
    .slice(0, MAX_VOLUMES_PER_SAGA)
    .map((vol, index) => ({
      id: `${normalizedKey}:${normalizeTextForComparison(vol.title) || index + 1}`,
      title: vol.title.trim(),
      author: primaryAuthor,
      ...(vol.volumeNumber !== undefined ? { volumeNumber: vol.volumeNumber } : {}),
      ...(vol.publicationYear !== undefined ? { publicationYear: vol.publicationYear } : {}),
    }));

  return {
    id: candidate.id,
    title: candidate.title.trim(),
    normalizedKey,
    authors: candidate.authors.slice(0, 20),
    ...(candidate.description ? { description: truncateDescription(candidate.description) } : {}),
    ...(candidate.expectedVolumes !== undefined
      ? { expectedVolumes: candidate.expectedVolumes }
      : {}),
    ...(candidate.publicationStatus ? { publicationStatus: candidate.publicationStatus } : {}),
    genres: genres.slice(0, 20),
    coverUrls: [],
    volumes,
    source: candidate.source,
    ...(reason ? { reason } : {}),
    ...(candidate.externalUrl ? { externalUrl: candidate.externalUrl } : {}),
    fetchedAt,
  };
}

function mergeVolumes(
  base: readonly ExploreSagaVolume[],
  incoming: readonly ExploreSagaVolume[]
): ExploreSagaVolume[] {
  const byKey = new Map<string, ExploreSagaVolume>();
  for (const vol of [...base, ...incoming]) {
    const key = normalizeTextForComparison(vol.title);
    if (!key) continue;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, vol);
      continue;
    }
    byKey.set(key, {
      ...prev,
      author: prev.author || vol.author,
      volumeNumber: prev.volumeNumber ?? vol.volumeNumber,
      publicationYear: prev.publicationYear ?? vol.publicationYear,
      isbn: prev.isbn ?? vol.isbn,
      coverUrl: prev.coverUrl ?? vol.coverUrl,
      totalPages: prev.totalPages ?? vol.totalPages,
      synopsis: prev.synopsis ?? vol.synopsis,
      genres: prev.genres?.length ? prev.genres : vol.genres,
      language: prev.language ?? vol.language,
      workKey: prev.workKey ?? vol.workKey,
    });
  }

  const collator = getLocaleCollator();
  return Array.from(byKey.values())
    .sort((a, b) => {
      if (a.volumeNumber !== undefined && b.volumeNumber !== undefined) {
        if (a.volumeNumber !== b.volumeNumber) return a.volumeNumber - b.volumeNumber;
      } else if (a.volumeNumber !== undefined) {
        return -1;
      } else if (b.volumeNumber !== undefined) {
        return 1;
      }
      if (a.publicationYear !== undefined && b.publicationYear !== undefined) {
        if (a.publicationYear !== b.publicationYear) return a.publicationYear - b.publicationYear;
      }
      return collator.compare(a.title, b.title);
    })
    .slice(0, MAX_VOLUMES_PER_SAGA);
}

export function mergeExploreSagaItems(items: readonly ExploreSagaItem[]): ExploreSagaItem[] {
  const merged = new Map<string, ExploreSagaItem>();

  for (const item of items) {
    const key = item.normalizedKey || normalizeSeriesKey(item.title);
    if (!key) continue;

    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, item);
      continue;
    }

    const source: ExploreSagaSource = prev.source === item.source ? prev.source : 'hybrid';
    const authors = Array.from(new Set([...prev.authors, ...item.authors])).slice(0, 20);
    const genres = Array.from(new Set([...prev.genres, ...item.genres])).slice(0, 20);
    const coverUrls = Array.from(new Set([...prev.coverUrls, ...item.coverUrls])).slice(
      0,
      MAX_COVER_URLS
    );
    const volumes = mergeVolumes(prev.volumes, item.volumes);
    const description =
      (prev.description?.length ?? 0) >= (item.description?.length ?? 0)
        ? prev.description
        : item.description;

    merged.set(key, {
      ...prev,
      title: prev.title.length > 0 ? prev.title : item.title,
      authors,
      description,
      expectedVolumes: Math.max(prev.expectedVolumes ?? 0, item.expectedVolumes ?? 0) || undefined,
      publicationStatus: prev.publicationStatus ?? item.publicationStatus,
      genres,
      coverUrls,
      volumes,
      source,
      reason: prev.reason ?? item.reason,
      externalUrl: prev.externalUrl ?? item.externalUrl,
      fetchedAt: Math.max(prev.fetchedAt, item.fetchedAt),
    });
  }

  return Array.from(merged.values());
}

export function matchSagaVolumesWithLibrary(
  saga: ExploreSagaItem,
  libraryBooks: readonly Book[]
): ExploreSagaVolumeMatch[] {
  const byIsbn = new Map<string, Book>();
  const byTitleAuthor = new Map<string, Book>();
  const byTitleOnly = new Map<string, Book>();

  for (const book of libraryBooks) {
    const isbn = normalizeBookIsbn(book.isbn);
    if (isbn && !byIsbn.has(isbn)) byIsbn.set(isbn, book);
    if (book.title) {
      const taKey = buildTitleAuthorKey(book.title, book.author ?? '');
      if (!byTitleAuthor.has(taKey)) byTitleAuthor.set(taKey, book);
      const tKey = buildTitleAuthorKey(book.title, '');
      if (!byTitleOnly.has(tKey)) byTitleOnly.set(tKey, book);
    }
  }

  const targetSagaKey = saga.normalizedKey || normalizeSeriesKey(saga.title);
  return saga.volumes.map((volume) => {
    const isbn = normalizeBookIsbn(volume.isbn);
    const author = volume.author || saga.authors[0] || '';
    const existingBook =
      (isbn ? byIsbn.get(isbn) : undefined) ??
      byTitleAuthor.get(buildTitleAuthorKey(volume.title, author)) ??
      byTitleOnly.get(buildTitleAuthorKey(volume.title, ''));

    const alreadyLinkedToSaga = Boolean(
      existingBook?.series?.name && normalizeSeriesKey(existingBook.series.name) === targetSagaKey
    );

    return { volume, existingBook, alreadyLinkedToSaga };
  });
}
