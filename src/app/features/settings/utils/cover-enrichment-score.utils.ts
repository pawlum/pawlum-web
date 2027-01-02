import { Book } from '@domain/books/models/book.model';
import { isSafeCoverUrl } from '@domain/books/schemas/book.schema';
import { BookMetadataCandidate } from '../../books/models/book-metadata.model';
import type { RemoteCoverOptimizationResult } from '../../books/services/image-optimizer.service';
import { mergeCandidates } from '../../books/services/book-metadata.service';
import { isValidIsbn } from '../../books/utils/isbn.utils';
import {
  CoverEnrichmentFailureReason,
  CoverEnrichmentUpdatedField,
} from '../models/cover-enrichment.model';

import {
  bookNeedsMoreFields,
  mergeCandidateIntoBook,
  MIN_COVER_WIDTH_PX,
  MIN_COVER_HEIGHT_PX,
} from './cover-enrichment-patch.utils';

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
