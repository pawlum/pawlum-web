import { UndoHistoryService } from '@core/services/undo-history.service';
import { TabSyncService } from '@core/services/tab-sync.service';
import { WritableSignal, Injector } from '@angular/core';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { CoverBlobService } from '@core/services/cover-blob.service';
import { Book } from '@domain/books/models/book.model';
import { parseStoredBooks } from '@domain/books/schemas/book.schema';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import {
  runBackgroundCoverMigration,
  runBackgroundBookmarkMigration,
} from '@domain/books/utils/books-cascade.utils';

export function hydrateBooks(deps: {
  storage: StorageAdapterService;
  storeName: string;
  books: WritableSignal<Book[]>;
  persist: (books: Book[]) => Promise<boolean>;
  coverBlob: CoverBlobService;
  injector: Injector;
}): Promise<void> {
  return deps.storage
    .getAll<unknown>(deps.storeName)
    .then((storedBooks) => {
      const legacyZeroIds = new Set(
        storedBooks
          .filter(
            (item): item is Record<string, unknown> =>
              Boolean(item) &&
              typeof item === 'object' &&
              !Array.isArray(item) &&
              (item as Record<string, unknown>)['totalPages'] === 0 &&
              typeof (item as Record<string, unknown>)['id'] === 'string'
          )
          .map((item) => item['id'] as string)
      );
      const parsed = parseStoredBooks(storedBooks);
      deps.books.set(parsed);
      const persist = (items: Book[]) => deps.persist(items);
      queueMicrotask(() => {
        if (legacyZeroIds.size > 0) {
          const repaired = parsed.filter((book) => legacyZeroIds.has(book.id));
          if (repaired.length > 0) {
            void persist(repaired);
          }
        }
        void runBackgroundCoverMigration(parsed, deps.coverBlob, persist);
        void runBackgroundBookmarkMigration(
          parsed,
          () => deps.injector.get(ReadingAnnotationsService, null),
          persist
        );
      });
    })
    .catch((error: unknown) => {
      console.error('[BooksService] Failed to initialize books list:', error);
      deps.books.set([]);
    });
}

export async function rehydrateBooks(
  storage: StorageAdapterService,
  storeName: string,
  books: WritableSignal<Book[]>
): Promise<void> {
  try {
    books.set(parseStoredBooks(await storage.getAll<unknown>(storeName)));
  } catch (error: unknown) {
    console.error('[BooksService] Failed to rehydrate books from storage:', error);
  }
}

export async function persistBookUpdate(
  book: Book,
  storage: StorageAdapterService,
  storeName: string,
  books: WritableSignal<Book[]>,
  tabSync: TabSyncService,
  onError: () => void
): Promise<Book | null> {
  if ((await storage.set(storeName, book)) === false) {
    onError();
    return null;
  }
  books.update((current) => current.map((item) => (item.id === book.id ? book : item)));
  tabSync.notify('books');
  return book;
}

export async function applySingleBookMutation(
  bookId: string,
  mutate: (book: Book) => Book | null,
  getLabel: (book: Book) => string,
  books: WritableSignal<Book[]>,
  persist: (book: Book) => Promise<Book | null>,
  undoHistory: UndoHistoryService
): Promise<Book | null> {
  const book = books().find((item) => item.id === bookId);
  const updated = book ? mutate(book) : null;
  if (!book || !updated) return null;
  const result = await persist(updated);
  if (result) {
    undoHistory.record({
      label: getLabel(book),
      undo: async () => void (await persist(book)),
      redo: async () => void (await persist(result)),
    });
  }
  return result;
}
