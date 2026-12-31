import { coverBlobToDataUrl } from './cover-blob.utils';
import { BookCoverRecord } from '../models/cover-blob.model';
import { buildIdbCoverUrl, dataUrlToCoverBlob } from './cover-blob.utils';

export function prepareInlineCoverMigration<T extends { id: string; coverUrl?: string }>(
  source: readonly T[],
  includeUnchanged: boolean
): { records: BookCoverRecord[]; books: T[] } {
  const now = new Date().toISOString();
  const records: BookCoverRecord[] = [];
  const books: T[] = [];
  for (const book of source) {
    const cover = book.coverUrl?.trim();
    const converted = cover?.startsWith('data:image/') ? dataUrlToCoverBlob(cover) : null;
    if (!converted) {
      if (includeUnchanged) books.push(book);
      continue;
    }
    records.push({
      bookId: book.id,
      blob: converted.blob,
      mimeType: converted.mimeType,
      sizeBytes: converted.blob.size,
      updatedAt: now,
    });
    books.push({ ...book, coverUrl: buildIdbCoverUrl(book.id) });
  }
  return { records, books };
}

export async function offloadInlineCovers<T extends { id: string; coverUrl?: string }>(
  books: readonly T[],
  canStore: () => Promise<boolean>,
  persist: (records: BookCoverRecord[]) => Promise<boolean>,
  revoke: (id: string) => void
): Promise<{ books: T[]; offloadedCount: number }> {
  if (!(await canStore())) {
    return { books: [...books], offloadedCount: 0 };
  }

  const { records, books: nextBooks } = prepareInlineCoverMigration(books, true);

  if (records.length === 0) {
    return { books: nextBooks, offloadedCount: 0 };
  }

  const persisted = await persist(records);
  if (!persisted) {
    return { books: [...books], offloadedCount: 0 };
  }

  for (const record of records) {
    revoke(record.bookId);
  }

  return { books: nextBooks, offloadedCount: records.length };
}

export async function migrateInlineCovers<T extends { id: string; coverUrl?: string }>(
  books: readonly T[] | undefined,
  canStore: () => Promise<boolean>,
  load: () => Promise<T[]>,
  persist: (records: BookCoverRecord[]) => Promise<boolean>,
  saveBooks: (books: T[]) => Promise<unknown>,
  revoke: (id: string) => void
): Promise<T[]> {
  if (!(await canStore())) {
    return [];
  }

  const sourceBooks = books ?? (await load());
  const { records, books: migratedBooks } = prepareInlineCoverMigration(sourceBooks, false);

  if (records.length === 0) {
    return [];
  }

  const savedBlobs = await persist(records);
  if (!savedBlobs) {
    return [];
  }

  if (!books) {
    await saveBooks(migratedBooks);
  }

  for (const record of records) {
    revoke(record.bookId);
  }

  return migratedBooks;
}

export async function exportCoverDataUrl(
  storage: { getBookCover: (id: string) => Promise<BookCoverRecord | null> },
  bookId: string
): Promise<string | undefined> {
  if (typeof storage.getBookCover !== 'function') {
    return undefined;
  }
  const record = await storage.getBookCover(bookId);
  if (!record?.blob) {
    return undefined;
  }
  return coverBlobToDataUrl(record.blob, record.mimeType);
}
