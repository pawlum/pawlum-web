import type { Book, BookStatus } from '@domain/books/models/book.model';
import type { BookMetadataCandidate } from '@features/books/models/book-metadata.model';
import type { ExploreBookItem } from '../models/explore.model';
import { buildTitleAuthorKey, normalizeBookIsbn } from './reader-taste-profile.utils';

export type ExploreSearchMode = 'all' | 'books' | 'authors' | 'sagas';

/**
 * Builds an O(N) lookup map from ISBN and normalized title+author keys to BookStatus.
 * Used by Explore cards for O(1) live library ownership badges.
 */
export function buildExploreLibraryIndex(books: readonly Book[]): ReadonlyMap<string, BookStatus> {
  const index = new Map<string, BookStatus>();
  for (let i = 0; i < books.length; i++) {
    const book = books[i];
    const isbn = normalizeBookIsbn(book.isbn);
    if (isbn && !index.has(`isbn:${isbn}`)) {
      index.set(`isbn:${isbn}`, book.status);
    }
    if (book.title) {
      const taKey = buildTitleAuthorKey(book.title, book.author ?? '');
      if (!index.has(taKey)) {
        index.set(taKey, book.status);
      }
      const titleOnlyKey = buildTitleAuthorKey(book.title, '');
      if (!index.has(titleOnlyKey)) {
        index.set(titleOnlyKey, book.status);
      }
    }
  }
  return index;
}

export function lookupExploreBookStatus(
  item: Pick<ExploreBookItem, 'isbn' | 'title' | 'author' | 'authors'>,
  index: ReadonlyMap<string, BookStatus>
): BookStatus | null {
  if (index.size === 0) return null;

  const isbn = normalizeBookIsbn(item.isbn);
  if (isbn) {
    const status = index.get(`isbn:${isbn}`);
    if (status) return status;
  }

  const primaryAuthor = item.authors[0] ?? item.author;
  if (primaryAuthor) {
    const status = index.get(buildTitleAuthorKey(item.title, primaryAuthor));
    if (status) return status;
  }

  if (item.author && item.author !== primaryAuthor) {
    const status = index.get(buildTitleAuthorKey(item.title, item.author));
    if (status) return status;
  }

  return index.get(buildTitleAuthorKey(item.title, '')) ?? null;
}

export function mapCandidateToExploreBookItem(candidate: BookMetadataCandidate): ExploreBookItem {
  const source: ExploreBookItem['source'] =
    candidate.source === 'googlebooks' ? 'googlebooks' : 'openlibrary';
  return {
    id: candidate.id,
    title: candidate.title,
    author: candidate.author,
    authors: candidate.author ? [candidate.author] : [],
    ...(candidate.isbn ? { isbn: candidate.isbn } : {}),
    ...(candidate.workKey ? { workKey: candidate.workKey } : {}),
    ...(candidate.publisher ? { publisher: candidate.publisher } : {}),
    ...(candidate.publicationYear !== undefined
      ? { publicationYear: candidate.publicationYear }
      : {}),
    ...(candidate.totalPages !== undefined ? { totalPages: candidate.totalPages } : {}),
    ...(candidate.coverUrl ? { coverUrl: candidate.coverUrl } : {}),
    ...(candidate.synopsis ? { synopsis: candidate.synopsis } : {}),
    ...(candidate.genre?.length ? { genres: candidate.genre } : {}),
    ...(candidate.language ? { language: candidate.language } : {}),
    source,
  };
}
