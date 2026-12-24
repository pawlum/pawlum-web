import { Book } from '@domain/books/models/book.model';
import { isSafeCoverUrl } from '@domain/books/schemas/book.schema';
import { BookMetadataCandidate } from '../../books/models/book-metadata.model';
import type { RemoteCoverOptimizationResult } from '../../books/services/image-optimizer.service';
import {
  sanitizeSynopsisText,
  stripHtmlTags,
} from '../../books/schemas/metadata/metadata-common.schema';
import { mergeCandidates } from '../../books/services/book-metadata.service';
import { buildBookSeriesPayload } from '../../books/utils/book-form.utils';
import { isValidIsbn, normalizeIsbn } from '../../books/utils/isbn.utils';
import {
  CoverEnrichmentFailureReason,
  CoverEnrichmentSkippedItem,
  CoverEnrichmentState,
  CoverEnrichmentUpdatedField,
  CoverEnrichmentUpdatedItem,
  MissingCoverSummary,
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

export function computeMissingCoverSummary(allBooks: readonly Book[]): MissingCoverSummary {
  const booksWithoutCovers: Book[] = [];
  const booksWithIsbn: Book[] = [];
  const booksWithoutIsbn: Book[] = [];
  const incompleteBooks: Book[] = [];

  let missingPagesCount = 0;
  let missingYearCount = 0;
  let missingPublisherCount = 0;
  let missingIsbnCount = 0;
  let missingSynopsisCount = 0;
  let missingGenreCount = 0;

  for (const book of allBooks) {
    const missingCover = !book.coverUrl?.trim();
    const hasValidIsbn = Boolean(book.isbn && isValidIsbn(book.isbn));
    const missingPages = book.totalPages <= 1;
    const missingYear = !book.publicationYear;
    const missingPublisher = !book.publisher?.trim();
    const missingIsbn = !hasValidIsbn;
    const missingSynopsis = !book.synopsis?.trim();
    const missingGenre = !book.genre?.length;

    if (missingCover) {
      booksWithoutCovers.push(book);
      if (hasValidIsbn) booksWithIsbn.push(book);
      else booksWithoutIsbn.push(book);
    }

    if (missingPages) missingPagesCount++;
    if (missingYear) missingYearCount++;
    if (missingPublisher) missingPublisherCount++;
    if (missingIsbn) missingIsbnCount++;
    if (missingSynopsis) missingSynopsisCount++;
    if (missingGenre) missingGenreCount++;

    if (
      missingCover ||
      missingPages ||
      missingYear ||
      missingPublisher ||
      missingIsbn ||
      missingSynopsis ||
      missingGenre
    ) {
      incompleteBooks.push(book);
    }
  }

  return {
    totalMissing: booksWithoutCovers.length,
    withValidIsbnCount: booksWithIsbn.length,
    withoutValidIsbnCount: booksWithoutIsbn.length,
    booksWithIsbn,
    booksWithoutIsbn,
    totalIncomplete: incompleteBooks.length,
    missingCoverCount: booksWithoutCovers.length,
    missingPagesCount,
    missingYearCount,
    missingPublisherCount,
    missingIsbnCount,
    missingSynopsisCount,
    missingGenreCount,
    incompleteBooks,
  };
}

export function appendUpdatedEnrichmentItem(
  existing: CoverEnrichmentUpdatedItem[],
  book: Book,
  updatedFields: CoverEnrichmentUpdatedField[]
): CoverEnrichmentUpdatedItem[] {
  if (updatedFields.length === 0) return existing;

  const index = existing.findIndex((item) => item.bookId === book.id);
  if (index === -1) {
    return [
      ...existing,
      {
        bookId: book.id,
        title: book.title,
        author: book.author,
        ...(book.isbn ? { isbn: book.isbn } : {}),
        updatedFields,
      },
    ];
  }

  const current = existing[index];
  const mergedFields = Array.from(new Set([...current.updatedFields, ...updatedFields]));
  const nextItem: CoverEnrichmentUpdatedItem = {
    ...current,
    ...(book.isbn ? { isbn: book.isbn } : {}),
    updatedFields: mergedFields,
  };
  return existing.map((item, i) => (i === index ? nextItem : item));
}

export function createSkippedEnrichmentItem(
  book: Book,
  reason: CoverEnrichmentFailureReason
): CoverEnrichmentSkippedItem {
  return {
    bookId: book.id,
    title: book.title,
    author: book.author,
    ...(book.isbn ? { isbn: book.isbn } : {}),
    reason,
  };
}

export interface BookEnrichmentDeps {
  lookupByIsbn: (isbn: string) => Promise<BookMetadataCandidate | null>;
  searchByQuery: (
    query: string,
    hints: { title: string; author: string }
  ) => Promise<BookMetadataCandidate[]>;
  verifyStrictTitleAuthorCandidate: (
    book: Book,
    candidates: readonly BookMetadataCandidate[]
  ) => BookMetadataCandidate | null;
  optimizeRemoteUrl: (
    url: string,
    options: { minWidth: number; minHeight: number }
  ) => Promise<string | null>;
  optimizeRemoteUrlDetailed?: (
    url: string,
    options: { minWidth: number; minHeight: number }
  ) => Promise<RemoteCoverOptimizationResult>;
  enrichCandidateOnApply?: (candidate: BookMetadataCandidate) => Promise<BookMetadataCandidate>;
}

export type SingleBookEnrichmentOutcome =
  | {
      type: 'updated';
      updatedBook: Book;
      coverChanged: boolean;
      metadataChanged: boolean;
      updatedFields: CoverEnrichmentUpdatedField[];
    }
  | {
      type: 'skipped';
      reason: CoverEnrichmentFailureReason;
      metadataUpdate?: { updatedBook: Book; updatedFields: CoverEnrichmentUpdatedField[] };
    };

function isSafeRemoteCoverFallback(url: string): boolean {
  return url.startsWith('https://') && isSafeCoverUrl(url);
}

export async function optimizeCoverIfNeeded(
  book: Book,
  candidate: BookMetadataCandidate,
  optimizeRemoteUrl: BookEnrichmentDeps['optimizeRemoteUrl'],
  optimizeRemoteUrlDetailed?: BookEnrichmentDeps['optimizeRemoteUrlDetailed']
): Promise<{ optimizedCover?: string; coverFailureReason?: CoverEnrichmentFailureReason }> {
  const coverUrl = candidate.coverUrl?.trim();
  if (book.coverUrl?.trim() || !coverUrl) {
    return {
      coverFailureReason: !book.coverUrl?.trim() && !coverUrl ? 'no_cover_in_provider' : undefined,
    };
  }

  try {
    if (optimizeRemoteUrlDetailed) {
      const result = await optimizeRemoteUrlDetailed(coverUrl, {
        minWidth: MIN_COVER_WIDTH_PX,
        minHeight: MIN_COVER_HEIGHT_PX,
      });
      if (result.ok) {
        return { optimizedCover: result.dataUrl };
      }
      if (
        result.reason === 'undersized' ||
        result.reason === 'invalid_mime' ||
        result.reason === 'invalid_url'
      ) {
        return { coverFailureReason: 'invalid_cover_dimensions' };
      }
      if (
        (result.reason === 'fetch_failed' || result.reason === 'render_failed') &&
        isSafeRemoteCoverFallback(coverUrl)
      ) {
        return { optimizedCover: coverUrl };
      }
      return { coverFailureReason: 'network_error' };
    }

    const optimized = await optimizeRemoteUrl(coverUrl, {
      minWidth: MIN_COVER_WIDTH_PX,
      minHeight: MIN_COVER_HEIGHT_PX,
    });
    return optimized
      ? { optimizedCover: optimized }
      : { coverFailureReason: 'invalid_cover_dimensions' };
  } catch {
    return isSafeRemoteCoverFallback(coverUrl)
      ? { optimizedCover: coverUrl }
      : { coverFailureReason: 'network_error' };
  }
}

export async function evaluateIntegralBookEnrichment(
  book: Book,
  batchCandidate: BookMetadataCandidate | null,
  deps: BookEnrichmentDeps
): Promise<SingleBookEnrichmentOutcome> {
  let candidate = batchCandidate;
  let hadNetworkError = false;
  const hasValidIsbn = Boolean(book.isbn && isValidIsbn(book.isbn));

  if (hasValidIsbn && (!candidate?.coverUrl?.trim() || bookNeedsMoreFields(book, candidate))) {
    try {
      const isbnFallback = await deps.lookupByIsbn(book.isbn ?? '');
      if (isbnFallback)
        candidate = candidate ? mergeCandidates(candidate, isbnFallback) : isbnFallback;
    } catch {
      hadNetworkError = true;
    }
  }

  if (!hasValidIsbn || !candidate?.coverUrl?.trim() || bookNeedsMoreFields(book, candidate)) {
    try {
      const searchResults = await deps.searchByQuery(`${book.title} ${book.author}`, {
        title: book.title,
        author: book.author,
      });
      const verified = deps.verifyStrictTitleAuthorCandidate(book, searchResults);
      if (verified) candidate = candidate ? mergeCandidates(candidate, verified) : verified;
    } catch {
      hadNetworkError = true;
    }
  }

  if (!candidate) {
    return { type: 'skipped', reason: hadNetworkError ? 'network_error' : 'no_metadata_found' };
  }

  if (candidate.workKey && deps.enrichCandidateOnApply && bookNeedsMoreFields(book, candidate)) {
    try {
      candidate = await deps.enrichCandidateOnApply(candidate);
    } catch {
      // Optional work enrichment must not fail the overall book outcome
    }
  }

  const { optimizedCover, coverFailureReason } = await optimizeCoverIfNeeded(
    book,
    candidate,
    deps.optimizeRemoteUrl,
    deps.optimizeRemoteUrlDetailed
  );
  const { updatedBook, coverChanged, metadataChanged, updatedFields } = mergeCandidateIntoBook(
    book,
    candidate,
    optimizedCover
  );

  if (coverChanged || metadataChanged) {
    return { type: 'updated', updatedBook, coverChanged, metadataChanged, updatedFields };
  }

  return {
    type: 'skipped',
    reason:
      coverFailureReason ??
      (!book.coverUrl?.trim() && !candidate.coverUrl?.trim()
        ? 'no_cover_in_provider'
        : 'no_metadata_found'),
  };
}

export async function evaluateIsbnBookEnrichment(
  book: Book,
  batchCandidate: BookMetadataCandidate | null,
  deps: Pick<BookEnrichmentDeps, 'lookupByIsbn' | 'optimizeRemoteUrl' | 'optimizeRemoteUrlDetailed'>
): Promise<SingleBookEnrichmentOutcome> {
  let candidate = batchCandidate;
  if (!candidate?.coverUrl?.trim()) {
    try {
      const fallback = await deps.lookupByIsbn(book.isbn ?? '');
      if (fallback) candidate = candidate ? mergeCandidates(candidate, fallback) : fallback;
    } catch {
      return { type: 'skipped', reason: 'network_error' };
    }
  }

  if (!candidate) {
    return { type: 'skipped', reason: 'no_metadata_found' };
  }

  const { optimizedCover, coverFailureReason } = await optimizeCoverIfNeeded(
    book,
    candidate,
    deps.optimizeRemoteUrl,
    deps.optimizeRemoteUrlDetailed
  );
  const { updatedBook, coverChanged, metadataChanged, updatedFields } = mergeCandidateIntoBook(
    book,
    candidate,
    optimizedCover
  );

  if (!coverChanged) {
    return {
      type: 'skipped',
      reason: coverFailureReason ?? 'no_cover_in_provider',
      ...(metadataChanged ? { metadataUpdate: { updatedBook, updatedFields } } : {}),
    };
  }

  return { type: 'updated', updatedBook, coverChanged, metadataChanged, updatedFields };
}

export async function evaluateStrictTitleAuthorEnrichment(
  book: Book,
  deps: Pick<
    BookEnrichmentDeps,
    | 'searchByQuery'
    | 'verifyStrictTitleAuthorCandidate'
    | 'optimizeRemoteUrl'
    | 'optimizeRemoteUrlDetailed'
  >
): Promise<SingleBookEnrichmentOutcome> {
  let candidates: BookMetadataCandidate[];
  try {
    candidates = await deps.searchByQuery(`${book.title} ${book.author}`, {
      title: book.title,
      author: book.author,
    });
  } catch {
    return { type: 'skipped', reason: 'network_error' };
  }

  if (candidates.length === 0) {
    return { type: 'skipped', reason: 'no_metadata_found' };
  }

  const verified = deps.verifyStrictTitleAuthorCandidate(book, candidates);
  if (!verified) {
    const reason: CoverEnrichmentFailureReason = candidates.some((c) => Boolean(c.coverUrl?.trim()))
      ? 'mismatch_verification'
      : 'no_cover_in_provider';
    return { type: 'skipped', reason };
  }

  const { optimizedCover, coverFailureReason } = await optimizeCoverIfNeeded(
    book,
    verified,
    deps.optimizeRemoteUrl,
    deps.optimizeRemoteUrlDetailed
  );
  const { updatedBook, coverChanged, metadataChanged, updatedFields } = mergeCandidateIntoBook(
    book,
    verified,
    optimizedCover
  );

  if (!coverChanged) {
    return {
      type: 'skipped',
      reason: coverFailureReason ?? 'no_cover_in_provider',
      ...(metadataChanged ? { metadataUpdate: { updatedBook, updatedFields } } : {}),
    };
  }

  return { type: 'updated', updatedBook, coverChanged, metadataChanged, updatedFields };
}
