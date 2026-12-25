import { DestroyRef, Injectable, Injector, inject, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { CoverBlobService } from '@core/services/cover-blob.service';
import { CoverColorService } from '@core/services/cover-color.service';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { TabSyncService } from '@core/services/tab-sync.service';
import { UndoHistoryService } from '@core/services/undo-history.service';
import { CreateBookPrefill, UiStateService } from '@core/services/ui-state.service';
import { Book, BookLoanInfo, BookReadSession } from '@domain/books/models/book.model';
import { parseStoredBooks } from '@domain/books/schemas/book.schema';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import {
  BooksCascadeDeps,
  cleanupReplacedCoverIfNeeded,
  offloadBookCoverIfNeeded,
  recordBookUndoToast,
  removeManyBooksCascade,
  removeSingleBookCascade,
  restoreManyBooksSnapshot,
  restoreSingleBookSnapshot,
  runBackgroundBookmarkMigration,
  runBackgroundCoverMigration,
  runShelfBatchWithUndo,
  SingleBookCascadeSnapshot,
  snapshotManyBooksCascade,
  snapshotSingleBookCascade,
  ManyBooksCascadeSnapshot,
} from '@domain/books/utils/books-cascade.utils';
import {
  buildLoanUpdate,
  buildReadHistoryEntryRemoval,
  buildReadHistoryEntryUpdate,
  buildReadingDeltaUpdate,
  buildRereadBookUpdate,
  buildReturnBookUpdate,
  buildShelfRemovalBatch,
  buildShelfRenameBatch,
  syncUpdatedBookEbookProgress,
} from '@domain/books/utils/books-mutation.utils';

export type { CreateBookPrefill } from '@core/services/ui-state.service';

export interface BookUpdateOptions {
  source?: 'manual' | 'reader' | 'undo';
  skipUndo?: boolean;
}

@Injectable({ providedIn: 'root' })
export class BooksService {
  private readonly storage = inject(StorageAdapterService);
  private readonly uiState = inject(UiStateService);
  private readonly coverColor = inject(CoverColorService);
  private readonly coverBlob = inject(CoverBlobService);
  private readonly i18n = inject(I18nService);
  private readonly injector = inject(Injector);
  private readonly tabSync = inject(TabSyncService);
  private readonly undoHistory = inject(UndoHistoryService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly storeName = 'books';
  private initPromise: Promise<void> | null = null;
  private readonly cascadeDeps: BooksCascadeDeps = {
    storeName: this.storeName,
    storage: this.storage,
    coverBlob: this.coverBlob,
    coverColor: this.coverColor,
    getEbookStorage: () => this.injector.get(EbookStorageService),
    getAudiobookStorage: async () => {
      const { AudiobookStorageService } =
        await import('@domain/books/services/audiobook-storage.service');
      return this.injector.get(AudiobookStorageService);
    },
    getReadingLogService: () => this.injector.get(ReadingLogService),
    getAnnotationsService: () => this.injector.get(ReadingAnnotationsService),
  };

  readonly books = signal<Book[]>([]);
  readonly isCreateModalOpen = this.uiState.isCreateModalOpen;
  readonly createModalPrefill = this.uiState.createModalPrefill;

  constructor() {
    void this.ensureInitialized();
    this.tabSync.onRemoteChange(['books', 'factoryReset'], () => this.rehydrateFromStorage(), {
      destroyRef: this.destroyRef,
    });
  }

  async rehydrateFromStorage(): Promise<void> {
    await this.ensureInitialized();
    try {
      this.books.set(parseStoredBooks(await this.storage.getAll<unknown>(this.storeName)));
    } catch (error: unknown) {
      console.error('[BooksService] Failed to rehydrate books from storage:', error);
    }
  }

  private ensureInitialized(): Promise<void> {
    this.initPromise ??= this.storage
      .getAll<unknown>(this.storeName)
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
        this.books.set(parsed);
        const persist = (items: Book[]) => this.updateMany(items);
        queueMicrotask(() => {
          if (legacyZeroIds.size > 0) {
            const repaired = parsed.filter((book) => legacyZeroIds.has(book.id));
            if (repaired.length > 0) {
              void persist(repaired);
            }
          }
          void runBackgroundCoverMigration(parsed, this.coverBlob, persist);
          void runBackgroundBookmarkMigration(
            parsed,
            () => this.injector.get(ReadingAnnotationsService, null),
            persist
          );
        });
      })
      .catch((error: unknown) => {
        console.error('[BooksService] Failed to initialize books list:', error);
        this.books.set([]);
      });
    return this.initPromise;
  }

  async getAll(): Promise<Book[]> {
    await this.ensureInitialized();
    return this.books();
  }

  async getById(id: string): Promise<Book | undefined> {
    await this.ensureInitialized();
    return this.books().find((book) => book.id === id);
  }

  async add(book: Book): Promise<void> {
    await this.ensureInitialized();
    const persisted = await offloadBookCoverIfNeeded(book.id, book.coverUrl, book, this.coverBlob);
    if ((await this.storage.set(this.storeName, persisted)) === false) {
      this.uiState.showToast(this.i18n.t().books.persistenceError);
      throw new Error('Failed to persist new book.');
    }
    this.books.update((current) => [...current, persisted]);
    this.tabSync.notify('books');
    this.undoHistory.record({
      label: this.i18n.t().undo.bookAdded.replace('{title}', persisted.title),
      undo: () => this.removeWithoutHistory(persisted.id),
      redo: () =>
        this.restoreSingle(persisted, {
          logs: [],
          annotations: [],
          coverBlob: null,
          ebookRecord: null,
        }),
    });
  }

  async addMany(books: Book[], options?: { undoLabel?: string }): Promise<Book[]> {
    await this.ensureInitialized();
    if (books.length === 0) return [];
    const persisted = await Promise.all(
      books.map((book) => offloadBookCoverIfNeeded(book.id, book.coverUrl, book, this.coverBlob))
    );
    if ((await this.storage.putMany(this.storeName, persisted)) === false) {
      this.uiState.showToast(this.i18n.t().books.persistenceError);
      throw new Error('Failed to persist new books.');
    }
    this.books.update((current) => [...current, ...persisted]);
    this.tabSync.notify('books');
    const addedIds = persisted.map((book) => book.id);
    const emptySnap: ManyBooksCascadeSnapshot = {
      books: persisted,
      logs: [],
      annotations: [],
      coverBlobs: new Map<string, Blob>(),
    };
    const label =
      options?.undoLabel ??
      this.i18n.t().undo.booksAddedMany.replace('{count}', String(persisted.length));
    this.undoHistory.record({
      label,
      undo: async () => {
        const idSet = new Set(addedIds);
        await removeManyBooksCascade(addedIds, this.cascadeDeps);
        this.books.update((current) => current.filter((book) => !idSet.has(book.id)));
        this.tabSync.notify('books');
      },
      redo: () => this.restoreMany(emptySnap),
    });
    return persisted;
  }

  async update(id: string, updatedBook: Book, options?: BookUpdateOptions): Promise<void> {
    await this.ensureInitialized();
    const prev = this.books().find((b) => b.id === id);
    const synced = syncUpdatedBookEbookProgress(prev, updatedBook, options?.source);
    const next = await offloadBookCoverIfNeeded(id, updatedBook.coverUrl, synced, this.coverBlob);
    if ((await this.storage.set(this.storeName, next)) === false) {
      this.uiState.showToast(this.i18n.t().books.persistenceError);
      throw new Error('Failed to persist updated book.');
    }
    await cleanupReplacedCoverIfNeeded(id, prev, next, this.coverColor, this.coverBlob);
    this.books.update((current) => current.map((b) => (b.id === id ? next : b)));
    this.tabSync.notify('books');
    if (prev && options?.source !== 'reader' && options?.source !== 'undo' && !options?.skipUndo) {
      this.undoHistory.record({
        label: this.i18n.t().undo.bookUpdated.replace('{title}', next.title),
        undo: () => this.update(id, prev, { source: 'undo', skipUndo: true }),
        redo: () => this.update(id, next, { source: 'undo', skipUndo: true }),
      });
    }
  }

  async updateMany(updatedBooks: Book[]): Promise<boolean> {
    await this.ensureInitialized();
    if (updatedBooks.length === 0) return true;
    if (!(await this.storage.putMany(this.storeName, updatedBooks))) return false;
    const byId = new Map(updatedBooks.map((book) => [book.id, book]));
    this.books.update((current) => current.map((book) => byId.get(book.id) ?? book));
    this.tabSync.notify('books');
    return true;
  }

  async renameShelf(oldShelf: string, newShelf: string): Promise<number> {
    await this.ensureInitialized();
    const batch = buildShelfRenameBatch(this.books(), oldShelf, newShelf);
    if (batch.afterBooks.length === 0 || !batch.normalizedNew) return 0;
    const t = this.i18n.t();
    return runShelfBatchWithUndo(
      batch.beforeBooks,
      batch.afterBooks,
      t.undo.shelfRenamed.replace('{old}', oldShelf).replace('{next}', batch.normalizedNew),
      t.catalog.shelvesModal.renamedToast
        .replace('{old}', oldShelf)
        .replace('{next}', batch.normalizedNew)
        .replace('{count}', String(batch.afterBooks.length)),
      t.toast.undoAction,
      t.books.persistenceError,
      (items) => this.updateMany(items),
      this.undoHistory,
      this.uiState
    );
  }

  async removeShelf(shelf: string): Promise<number> {
    await this.ensureInitialized();
    const batch = buildShelfRemovalBatch(this.books(), shelf);
    if (batch.afterBooks.length === 0) return 0;
    const t = this.i18n.t();
    return runShelfBatchWithUndo(
      batch.beforeBooks,
      batch.afterBooks,
      t.undo.shelfRemoved.replace('{name}', shelf),
      t.catalog.shelvesModal.removedToast
        .replace('{name}', shelf)
        .replace('{count}', String(batch.afterBooks.length)),
      t.toast.undoAction,
      t.books.persistenceError,
      (items) => this.updateMany(items),
      this.undoHistory,
      this.uiState
    );
  }

  async applyReadingDelta(bookId: string, deltaPages: number): Promise<void> {
    await this.ensureInitialized();
    const book = this.books().find((item) => item.id === bookId);
    const updated = book ? buildReadingDeltaUpdate(book, deltaPages) : null;
    if (updated) await this.persistSingleBookUpdate(updated);
  }

  startReread(bookId: string): Promise<Book | null> {
    return this.applySingleMutation(bookId, buildRereadBookUpdate, (b) =>
      this.i18n.t().undo.rereadStarted.replace('{title}', b.title)
    );
  }

  updateReadHistoryEntry(bookId: string, session: BookReadSession): Promise<Book | null> {
    return this.applySingleMutation(
      bookId,
      (b) => buildReadHistoryEntryUpdate(b, session),
      (b) => this.i18n.t().undo.bookUpdated.replace('{title}', b.title)
    );
  }

  removeReadHistoryEntry(bookId: string, sessionId: string): Promise<Book | null> {
    return this.applySingleMutation(
      bookId,
      (b) => buildReadHistoryEntryRemoval(b, sessionId),
      (b) => this.i18n.t().undo.bookUpdated.replace('{title}', b.title)
    );
  }

  lendBook(bookId: string, loan: BookLoanInfo): Promise<Book | null> {
    return this.applySingleMutation(
      bookId,
      (b) => buildLoanUpdate(b, loan),
      (b) => this.i18n.t().undo.bookLent.replace('{title}', b.title)
    );
  }

  markBookReturned(bookId: string): Promise<Book | null> {
    return this.applySingleMutation(bookId, buildReturnBookUpdate, (b) =>
      this.i18n.t().undo.bookReturned.replace('{title}', b.title)
    );
  }

  private async applySingleMutation(
    bookId: string,
    mutate: (book: Book) => Book | null,
    getLabel: (book: Book) => string
  ): Promise<Book | null> {
    await this.ensureInitialized();
    const book = this.books().find((item) => item.id === bookId);
    const updated = book ? mutate(book) : null;
    if (!book || !updated) return null;
    const result = await this.persistSingleBookUpdate(updated);
    if (result) {
      this.undoHistory.record({
        label: getLabel(book),
        undo: async () => void (await this.persistSingleBookUpdate(book)),
        redo: async () => void (await this.persistSingleBookUpdate(result)),
      });
    }
    return result;
  }

  private async persistSingleBookUpdate(updatedBook: Book): Promise<Book | null> {
    if ((await this.storage.set(this.storeName, updatedBook)) === false) {
      this.uiState.showToast(this.i18n.t().books.persistenceError);
      return null;
    }
    this.books.update((c) => c.map((item) => (item.id === updatedBook.id ? updatedBook : item)));
    this.tabSync.notify('books');
    return updatedBook;
  }

  async remove(id: string): Promise<void> {
    await this.ensureInitialized();
    const book = this.books().find((b) => b.id === id);
    const snap = await snapshotSingleBookCascade(id, book, this.cascadeDeps);
    await this.removeWithoutHistory(id);
    if (!book) return;
    const t = this.i18n.t();
    recordBookUndoToast(this.undoHistory, this.uiState, {
      label: t.undo.bookDeleted.replace('{title}', book.title),
      toastMessage: t.toast.bookDeleted,
      undoActionLabel: t.toast.undoAction,
      durationMs: 5000,
      fallbackToDirectUndo: true,
      undo: () => this.restoreSingle(book, snap),
      redo: () => this.removeWithoutHistory(book.id),
    });
  }

  async removeMany(
    ids: string[],
    options?: { enableUndo?: boolean; toastMessage?: string }
  ): Promise<void> {
    await this.ensureInitialized();
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const snap = options?.enableUndo
      ? await snapshotManyBooksCascade(this.books(), idSet, this.cascadeDeps)
      : null;
    await removeManyBooksCascade(ids, this.cascadeDeps);
    this.books.update((current) => current.filter((b) => !idSet.has(b.id)));
    this.tabSync.notify('books');
    if (!snap || snap.books.length === 0) return;
    const t = this.i18n.t();
    const count = String(snap.books.length);
    recordBookUndoToast(this.undoHistory, this.uiState, {
      label: t.undo.booksDeletedMany.replace('{count}', count),
      toastMessage: options?.toastMessage ?? t.catalog.bulk.deletedToast.replace('{count}', count),
      undoActionLabel: t.toast.undoAction,
      durationMs: 5000,
      fallbackToDirectUndo: true,
      undo: () => this.restoreMany(snap),
      redo: () => this.removeMany(ids, { enableUndo: false }),
    });
  }

  private async removeWithoutHistory(id: string): Promise<void> {
    await removeSingleBookCascade(id, this.cascadeDeps);
    this.books.update((current) => current.filter((b) => b.id !== id));
    this.tabSync.notify('books');
  }

  private async restoreSingle(book: Book, snap: SingleBookCascadeSnapshot): Promise<void> {
    await this.ensureInitialized();
    if (!(await restoreSingleBookSnapshot(book, snap, this.cascadeDeps))) {
      this.uiState.showToast(this.i18n.t().books.persistenceError);
      return;
    }
    this.books.update((current) => [book, ...current.filter((b) => b.id !== book.id)]);
    this.tabSync.notify('books');
  }

  private async restoreMany(snap: ManyBooksCascadeSnapshot): Promise<void> {
    await this.ensureInitialized();
    if (!(await restoreManyBooksSnapshot(snap, this.cascadeDeps))) {
      this.uiState.showToast(this.i18n.t().books.persistenceError);
      return;
    }
    const restoredIds = new Set(snap.books.map((b) => b.id));
    this.books.update((c) => [...snap.books, ...c.filter((b) => !restoredIds.has(b.id))]);
    this.tabSync.notify('books');
  }

  async replaceAll(books: Book[], options?: { skipStorageWrite?: boolean }): Promise<void> {
    await this.ensureInitialized();
    if (!options?.skipStorageWrite && !(await this.storage.replaceStore(this.storeName, books))) {
      throw new Error('Failed to persist replaced books collection.');
    }
    this.books.set([...books]);
    if (!options?.skipStorageWrite) this.tabSync.notify('books');
  }

  async clearAll(): Promise<void> {
    await this.ensureInitialized();
    await this.storage.clearStore(this.storeName);
    await this.coverBlob.clearAll();
    await this.injector.get(EbookStorageService).clearAll();
    if (this.cascadeDeps.getAudiobookStorage) {
      await (await this.cascadeDeps.getAudiobookStorage()).clearAll();
    }
    this.books.set([]);
    this.undoHistory.clear();
    this.tabSync.notify('books');
  }

  openCreateModal(prefill?: CreateBookPrefill): void {
    this.uiState.openCreateModal(prefill);
  }

  closeCreateModal(): void {
    this.uiState.closeCreateModal();
  }
}
