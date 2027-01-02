import { Book, ReadingLog } from '@domain/books/models/book.model';

function normalizeTitleAuthorKey(title: string, author: string): string {
  return `${title.trim().toLowerCase()}|${author.trim().toLowerCase()}`;
}

function normalizeIsbnKey(isbn?: string): string | null {
  if (!isbn) {
    return null;
  }
  const cleaned = isbn.replace(/[\s-]+/g, '').toUpperCase();
  return cleaned.length >= 10 ? cleaned : null;
}

export function countSnapshotBookConflicts(
  existingBooks: readonly Book[],
  incomingBooks: readonly Book[]
): { duplicateBooksCount: number; newBooksCount: number } {
  const existingTitleAuthorKeys = new Set(
    existingBooks.map((book) => normalizeTitleAuthorKey(book.title, book.author))
  );
  const existingIsbnKeys = new Set(
    existingBooks
      .map((book) => normalizeIsbnKey(book.isbn))
      .filter((key): key is string => key !== null)
  );

  let duplicateBooksCount = 0;
  let newBooksCount = 0;

  for (const book of incomingBooks) {
    const isbnKey = normalizeIsbnKey(book.isbn);
    const titleAuthorKey = normalizeTitleAuthorKey(book.title, book.author);
    if (
      (isbnKey !== null && existingIsbnKeys.has(isbnKey)) ||
      existingTitleAuthorKeys.has(titleAuthorKey)
    ) {
      duplicateBooksCount++;
    } else {
      newBooksCount++;
    }
  }

  return { duplicateBooksCount, newBooksCount };
}

/**
 * Non-destructive merge for shared Book/Saga `.json` snapshots.
 * Deduplicates by normalized ISBN or title+author and ONLY fills missing bibliographic metadata;
 * never overwrites personal progress, status, notes, rating, loans, shelves, dates, logs, or eBooks.
 */
export function mergeSnapshotBooksNonDestructive(
  existingBooks: readonly Book[],
  incomingBooks: readonly Book[]
): Book[] {
  const mergedBooks = [...existingBooks];
  const indexByIsbn = new Map<string, number>();
  const indexByTitleAuthor = new Map<string, number>();

  mergedBooks.forEach((book, idx) => {
    const isbnKey = normalizeIsbnKey(book.isbn);
    if (isbnKey !== null) {
      indexByIsbn.set(isbnKey, idx);
    }
    indexByTitleAuthor.set(normalizeTitleAuthorKey(book.title, book.author), idx);
  });

  for (const incoming of incomingBooks) {
    const isbnKey = normalizeIsbnKey(incoming.isbn);
    const titleAuthorKey = normalizeTitleAuthorKey(incoming.title, incoming.author);
    const matchedIdx =
      (isbnKey !== null ? indexByIsbn.get(isbnKey) : undefined) ??
      indexByTitleAuthor.get(titleAuthorKey);

    if (matchedIdx !== undefined) {
      const existing = mergedBooks[matchedIdx];
      mergedBooks[matchedIdx] = {
        ...existing,
        isbn: existing.isbn || incoming.isbn,
        publisher: existing.publisher || incoming.publisher,
        publicationYear: existing.publicationYear ?? incoming.publicationYear,
        totalPages:
          existing.totalPages > 1
            ? existing.totalPages
            : incoming.totalPages || existing.totalPages,
        totalWords: existing.totalWords ?? incoming.totalWords,
        totalCharacters: existing.totalCharacters ?? incoming.totalCharacters,
        totalChapters: existing.totalChapters ?? incoming.totalChapters,
        format: existing.format ?? incoming.format,
        formats:
          existing.formats && existing.formats.length > 0 ? existing.formats : incoming.formats,
        series: existing.series ?? incoming.series,
        genre: existing.genre && existing.genre.length > 0 ? existing.genre : incoming.genre,
        synopsis: existing.synopsis || incoming.synopsis,
        coverUrl: existing.coverUrl || incoming.coverUrl,
      };
    } else {
      const nextIdx = mergedBooks.length;
      mergedBooks.push(incoming);
      if (isbnKey !== null) {
        indexByIsbn.set(isbnKey, nextIdx);
      }
      indexByTitleAuthor.set(titleAuthorKey, nextIdx);
    }
  }

  return mergedBooks;
}

export function countBookConflicts(
  existingBooks: readonly Book[],
  incomingBooks: readonly Book[]
): { duplicateBooksCount: number; newBooksCount: number } {
  const existingIds = new Set(existingBooks.map((book) => book.id));
  const existingKeys = new Set(
    existingBooks.map((book) => normalizeTitleAuthorKey(book.title, book.author))
  );

  let duplicateBooksCount = 0;
  let newBooksCount = 0;

  for (const book of incomingBooks) {
    const key = normalizeTitleAuthorKey(book.title, book.author);
    if (existingIds.has(book.id) || existingKeys.has(key)) duplicateBooksCount++;
    else newBooksCount++;
  }

  return { duplicateBooksCount, newBooksCount };
}

export function buildMergedCollections(
  existingBooks: readonly Book[],
  existingLogs: readonly ReadingLog[],
  incomingBooks: readonly Book[],
  incomingLogs: readonly ReadingLog[]
): { mergedBooks: Book[]; mergedLogs: ReadingLog[]; idRemap: Map<string, string> } {
  const mergedBooks = [...existingBooks];
  const indexById = new Map<string, number>();
  const indexByTitleAuthor = new Map<string, number>();

  mergedBooks.forEach((book, idx) => {
    indexById.set(book.id, idx);
    indexByTitleAuthor.set(normalizeTitleAuthorKey(book.title, book.author), idx);
  });

  const idRemap = new Map<string, string>();

  for (const incoming of incomingBooks) {
    const titleAuthorKey = normalizeTitleAuthorKey(incoming.title, incoming.author);
    const matchedIdx = indexById.get(incoming.id) ?? indexByTitleAuthor.get(titleAuthorKey);

    if (matchedIdx !== undefined) {
      const existing = mergedBooks[matchedIdx];
      const preservedId = existing.id;
      idRemap.set(incoming.id, preservedId);
      mergedBooks[matchedIdx] = {
        ...existing,
        ...incoming,
        id: preservedId,
        coverUrl: incoming.coverUrl ?? existing.coverUrl,
        ebook: existing.ebook ?? incoming.ebook,
      };
    } else {
      const newIdx = mergedBooks.length;
      mergedBooks.push(incoming);
      indexById.set(incoming.id, newIdx);
      indexByTitleAuthor.set(titleAuthorKey, newIdx);
    }
  }

  const mergedLogs = [...existingLogs];
  const logIndexById = new Map<string, number>();
  mergedLogs.forEach((log, idx) => {
    logIndexById.set(log.id, idx);
  });

  for (const incomingLog of incomingLogs) {
    const remappedLog: ReadingLog = {
      ...incomingLog,
      bookId: idRemap.get(incomingLog.bookId) ?? incomingLog.bookId,
    };

    const existingLogIdx = logIndexById.get(remappedLog.id);
    if (existingLogIdx !== undefined) mergedLogs[existingLogIdx] = remappedLog;
    else {
      logIndexById.set(remappedLog.id, mergedLogs.length);
      mergedLogs.push(remappedLog);
    }
  }

  return { mergedBooks, mergedLogs, idRemap };
}
