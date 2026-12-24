import { Book } from '@domain/books/models/book.model';
import { isSafeCoverUrl } from '@domain/books/schemas/book.schema';
import { BookMetadataCandidate } from '../../books/models/book-metadata.model';
import type { RemoteCoverOptimizationResult } from '../../books/services/image-optimizer.service';
import {
  mergeCandidateIntoBook,
  MIN_COVER_HEIGHT_PX,
  MIN_COVER_WIDTH_PX,
} from './cover-enrichment-merge.utils';

export interface VisualAssistantDeps {
  optimizeRemoteUrl: (
    url: string,
    options: { minWidth: number; minHeight: number }
  ) => Promise<string | null>;
  optimizeRemoteUrlDetailed?: (
    url: string,
    options: { minWidth: number; minHeight: number }
  ) => Promise<RemoteCoverOptimizationResult>;
  searchByQuery: (
    query: string,
    hints: { title: string; author: string }
  ) => Promise<BookMetadataCandidate[]>;
  updateBook: (bookId: string, updatedBook: Book) => Promise<void>;
}

export function createAssistantQueue(books: readonly Book[]): Book[] {
  return books.filter((book) => !book.coverUrl?.trim());
}

export function filterAssistantCoverCandidates(
  candidates: readonly BookMetadataCandidate[]
): BookMetadataCandidate[] {
  return candidates.filter((candidate) => Boolean(candidate.coverUrl?.trim()));
}

export async function applyAssistantCandidateToBook(
  book: Book,
  candidate: BookMetadataCandidate,
  deps: Pick<VisualAssistantDeps, 'optimizeRemoteUrl' | 'optimizeRemoteUrlDetailed' | 'updateBook'>
): Promise<boolean> {
  const coverUrl = candidate.coverUrl?.trim();
  if (!coverUrl) {
    return false;
  }

  const isSafeHttps = coverUrl.startsWith('https://') && isSafeCoverUrl(coverUrl);
  let resolvedCover: string | null = null;

  try {
    if (deps.optimizeRemoteUrlDetailed) {
      const result = await deps.optimizeRemoteUrlDetailed(coverUrl, {
        minWidth: MIN_COVER_WIDTH_PX,
        minHeight: MIN_COVER_HEIGHT_PX,
      });
      if (result.ok) {
        resolvedCover = result.dataUrl;
      } else if (
        (result.reason === 'fetch_failed' || result.reason === 'render_failed') &&
        isSafeHttps
      ) {
        resolvedCover = coverUrl;
      } else {
        return false;
      }
    } else {
      resolvedCover = await deps.optimizeRemoteUrl(coverUrl, {
        minWidth: MIN_COVER_WIDTH_PX,
        minHeight: MIN_COVER_HEIGHT_PX,
      });
    }
  } catch {
    if (isSafeHttps) {
      resolvedCover = coverUrl;
    } else {
      return false;
    }
  }

  if (!resolvedCover) {
    return false;
  }

  try {
    const { updatedBook, coverChanged, metadataChanged } = mergeCandidateIntoBook(
      book,
      candidate,
      resolvedCover
    );

    if (!coverChanged && !metadataChanged) {
      return false;
    }

    await deps.updateBook(book.id, updatedBook);
    return true;
  } catch {
    return false;
  }
}

export type AssistantStepResolution =
  | { type: 'exhausted' }
  | { type: 'aborted' }
  | { type: 'candidates'; candidates: BookMetadataCandidate[] };

export async function resolveAssistantQueueStep(
  getCurrentBook: () => Book | null,
  isActive: () => boolean,
  onNotFound: (book: Book) => void,
  onAdvanceIndex: () => void,
  deps: VisualAssistantDeps
): Promise<AssistantStepResolution> {
  while (isActive()) {
    const currentBook = getCurrentBook();
    if (!currentBook) {
      return { type: 'exhausted' };
    }

    let candidatesWithCover: BookMetadataCandidate[] = [];
    try {
      const results = await deps.searchByQuery(`${currentBook.title} ${currentBook.author}`, {
        title: currentBook.title,
        author: currentBook.author,
      });
      candidatesWithCover = filterAssistantCoverCandidates(results);
    } catch {
      candidatesWithCover = [];
    }

    if (!isActive()) {
      return { type: 'aborted' };
    }

    if (candidatesWithCover.length === 0) {
      onNotFound(currentBook);
      onAdvanceIndex();
      continue;
    }

    if (candidatesWithCover.length === 1) {
      const applied = await applyAssistantCandidateToBook(
        currentBook,
        candidatesWithCover[0],
        deps
      );
      if (!isActive()) {
        return { type: 'aborted' };
      }
      if (!applied) {
        onNotFound(currentBook);
      }
      onAdvanceIndex();
      continue;
    }

    return { type: 'candidates', candidates: candidatesWithCover };
  }

  return { type: 'aborted' };
}
