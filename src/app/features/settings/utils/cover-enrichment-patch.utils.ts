import { Book } from '@domain/books/models/book.model';
import { BookMetadataCandidate } from '../../books/models/book-metadata.model';
import {
  sanitizeSynopsisText,
  stripHtmlTags,
} from '../../books/schemas/metadata/metadata-common.schema';
import { buildBookSeriesPayload } from '../../books/utils/book-form.utils';
import { isValidIsbn, normalizeIsbn } from '../../books/utils/isbn.utils';
import {
  CoverEnrichmentState,
  CoverEnrichmentUpdatedField,
} from '../models/cover-enrichment.model';

export const MIN_COVER_WIDTH_PX = 80;
export const MIN_COVER_HEIGHT_PX = 120;
const MAX_ENRICHED_GENRES = 30;
const MAX_ENRICHED_GENRE_LENGTH = 100;

function normalizeCandidateGenres(genres?: readonly string[]): string[] | undefined {
  if (!genres || genres.length === 0) return undefined;
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const raw of genres) {
    const cleaned = stripHtmlTags(raw).trim().slice(0, MAX_ENRICHED_GENRE_LENGTH);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(cleaned);
    if (normalized.length >= MAX_ENRICHED_GENRES) break;
  }
  return normalized.length > 0 ? normalized : undefined;
}

export function createInitialEnrichmentState(): CoverEnrichmentState {
  return {
    status: 'idle',
    mode: null,
    processedCount: 0,
    totalCount: 0,
    downloadedCount: 0,
    metadataUpdatedCount: 0,
    fieldCounts: {},
    updatedItems: [],
    skippedItems: [],
  };
}

export function buildEnrichmentPatch(
  book: Book,
  candidate: BookMetadataCandidate,
  optimizedCover?: string
): {
  patch: Partial<Book>;
  coverChanged: boolean;
  metadataChanged: boolean;
  updatedFields: CoverEnrichmentUpdatedField[];
} {
  const nextCover =
    !book.coverUrl?.trim() && optimizedCover?.trim() ? optimizedCover.trim() : undefined;
  const coverChanged = Boolean(nextCover);
  const nextPages =
    book.totalPages <= 1 && candidate.totalPages && candidate.totalPages > 1
      ? Math.max(candidate.totalPages, book.currentPage)
      : undefined;
  const nextYear =
    !book.publicationYear && candidate.publicationYear ? candidate.publicationYear : undefined;
  const trimmedPublisher = candidate.publisher?.trim();
  const nextPublisher = !book.publisher?.trim() && trimmedPublisher ? trimmedPublisher : undefined;
  const canBackfillIsbn =
    (!book.isbn?.trim() || !isValidIsbn(book.isbn)) &&
    Boolean(candidate.isbn && isValidIsbn(candidate.isbn));
  const nextIsbn = canBackfillIsbn
    ? (normalizeIsbn(candidate.isbn ?? '') ?? candidate.isbn)
    : undefined;
  const nextSeries =
    !book.series?.name?.trim() && candidate.seriesName?.trim()
      ? buildBookSeriesPayload({
          enabled: true,
          name: candidate.seriesName,
          volumeNumber: candidate.seriesOrder,
        })
      : undefined;
  const normalizedSynopsis = candidate.synopsis
    ? sanitizeSynopsisText(candidate.synopsis)
    : undefined;
  const nextSynopsis =
    !book.synopsis?.trim() && normalizedSynopsis ? normalizedSynopsis : undefined;
  const nextGenre = !book.genre?.length ? normalizeCandidateGenres(candidate.genre) : undefined;

  const updatedFields: CoverEnrichmentUpdatedField[] = [];
  if (nextCover) updatedFields.push('cover');
  if (nextPages !== undefined) updatedFields.push('totalPages');
  if (nextYear !== undefined) updatedFields.push('publicationYear');
  if (nextPublisher !== undefined) updatedFields.push('publisher');
  if (nextIsbn !== undefined) updatedFields.push('isbn');
  if (nextSeries !== undefined) updatedFields.push('series');
  if (nextSynopsis !== undefined) updatedFields.push('synopsis');
  if (nextGenre !== undefined) updatedFields.push('genre');

  const metadataChanged = Boolean(
    nextPages !== undefined ||
    nextYear !== undefined ||
    nextPublisher !== undefined ||
    nextIsbn !== undefined ||
    nextSeries !== undefined ||
    nextSynopsis !== undefined ||
    nextGenre !== undefined
  );

  const patch: Partial<Book> = {
    ...(nextCover ? { coverUrl: nextCover } : {}),
    ...(nextPages !== undefined ? { totalPages: nextPages } : {}),
    ...(nextYear !== undefined ? { publicationYear: nextYear } : {}),
    ...(nextPublisher !== undefined ? { publisher: nextPublisher } : {}),
    ...(nextIsbn !== undefined ? { isbn: nextIsbn } : {}),
    ...(nextSeries !== undefined ? { series: nextSeries } : {}),
    ...(nextSynopsis !== undefined ? { synopsis: nextSynopsis } : {}),
    ...(nextGenre !== undefined ? { genre: nextGenre } : {}),
  };

  return { patch, coverChanged, metadataChanged, updatedFields };
}

export function mergeCandidateIntoBook(
  book: Book,
  candidate: BookMetadataCandidate,
  optimizedCover?: string
): {
  updatedBook: Book;
  coverChanged: boolean;
  metadataChanged: boolean;
  updatedFields: CoverEnrichmentUpdatedField[];
} {
  const { patch, coverChanged, metadataChanged, updatedFields } = buildEnrichmentPatch(
    book,
    candidate,
    optimizedCover
  );

  if (!coverChanged && !metadataChanged) {
    return { updatedBook: book, coverChanged: false, metadataChanged: false, updatedFields: [] };
  }

  return {
    updatedBook: {
      ...book,
      ...patch,
      updatedAt: new Date().toISOString(),
    },
    coverChanged,
    metadataChanged,
    updatedFields,
  };
}

export function isBookMissingField(book: Book, field: CoverEnrichmentUpdatedField): boolean {
  switch (field) {
    case 'cover':
      return !book.coverUrl?.trim();
    case 'totalPages':
      return book.totalPages <= 1;
    case 'publicationYear':
      return !book.publicationYear;
    case 'publisher':
      return !book.publisher?.trim();
    case 'isbn':
      return !book.isbn?.trim() || !isValidIsbn(book.isbn);
    case 'series':
      return !book.series?.name?.trim();
    case 'synopsis':
      return !book.synopsis?.trim();
    case 'genre':
      return !book.genre?.length;
  }
}

export function filterBooksMissingFields(
  books: readonly Book[],
  targetFields?: readonly CoverEnrichmentUpdatedField[]
): Book[] {
  if (!targetFields || targetFields.length === 0) {
    return [...books];
  }
  return books.filter((book) => targetFields.some((field) => isBookMissingField(book, field)));
}

export function bookNeedsMoreFields(book: Book, candidate: BookMetadataCandidate | null): boolean {
  const needsCover = !book.coverUrl?.trim() && !candidate?.coverUrl?.trim();
  const needsPages = book.totalPages <= 1 && !(candidate?.totalPages && candidate.totalPages > 1);
  const needsYear = !book.publicationYear && !candidate?.publicationYear;
  const needsPublisher = !book.publisher?.trim() && !candidate?.publisher?.trim();
  const needsIsbn =
    (!book.isbn?.trim() || !isValidIsbn(book.isbn)) &&
    !(candidate?.isbn && isValidIsbn(candidate.isbn));
  const needsSynopsis = !book.synopsis?.trim() && !candidate?.synopsis?.trim();
  const needsGenre = !book.genre?.length && !candidate?.genre?.length;

  return (
    needsCover ||
    needsPages ||
    needsYear ||
    needsPublisher ||
    needsIsbn ||
    needsSynopsis ||
    needsGenre
  );
}
