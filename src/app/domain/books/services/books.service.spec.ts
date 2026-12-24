import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { UiStateService } from '@core/services/ui-state.service';
import { UndoHistoryService } from '@core/services/undo-history.service';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'El Nombre del Viento',
    author: 'Patrick Rothfuss',
    totalPages: 500,
    currentPage: 0,
    status: 'pending',
    format: 'Físico',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('BooksService', () => {
  let storedRecords: unknown[];
  let storageMock: Pick<
    StorageAdapterService,
    | 'getAll'
    | 'set'
    | 'putMany'
    | 'remove'
    | 'replaceStore'
    | 'clearStore'
    | 'listEbookFileInfos'
    | 'deleteEbookFile'
    | 'clearEbookFiles'
  >;

  beforeEach(() => {
    storedRecords = [makeBook(), { id: 'corrupted-book', title: '', totalPages: -5 }];

    storageMock = {
      getAll: async <T>(): Promise<T[]> => storedRecords as T[],
      set: vi.fn(async () => true),
      putMany: vi.fn(async () => true),
      remove: vi.fn(async () => undefined),
      replaceStore: vi.fn(async () => true),
      clearStore: vi.fn(async () => undefined),
      listEbookFileInfos: vi.fn(async () => []),
      deleteEbookFile: vi.fn(async () => undefined),
      clearEbookFiles: vi.fn(async () => undefined),
    };

    TestBed.configureTestingModule({
      providers: [{ provide: StorageAdapterService, useValue: storageMock }],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should initialize from storage and discard corrupted records via Zod', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const service = TestBed.inject(BooksService);

    const books = await service.getAll();
    expect(books).toHaveLength(1);
    expect(books[0].id).toBe('book-1');
  });

  it('should recover and persist legacy books with totalPages === 0 (regression)', async () => {
    storedRecords = [makeBook({ id: 'legacy-zero-book', totalPages: 0, currentPage: 0 })];
    const service = TestBed.inject(BooksService);

    const books = await service.getAll();
    expect(books).toHaveLength(1);
    expect(books[0].id).toBe('legacy-zero-book');
    expect(books[0].totalPages).toBe(1);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(storageMock.putMany).toHaveBeenCalledWith(
      'books',
      expect.arrayContaining([
        expect.objectContaining({ id: 'legacy-zero-book', totalPages: 1, currentPage: 0 }),
      ])
    );
  });

  it('should add, getById, update, and remove books', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const service = TestBed.inject(BooksService);
    const created = makeBook({ id: 'book-2', title: 'El Temor de un Hombre Sabio' });

    await service.add(created);
    expect(await service.getById('book-2')).toEqual(created);

    const updated = { ...created, title: 'Updated Title' };
    await service.update('book-2', updated);
    expect((await service.getById('book-2'))?.title).toBe('Updated Title');

    await service.remove('book-2');
    expect(await service.getById('book-2')).toBeUndefined();
  });

  it('should apply reading deltas with status transitions and page clamping', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const service = TestBed.inject(BooksService);

    // pending (0/500) + 120 -> reading (120/500)
    await service.applyReadingDelta('book-1', 120);
    let book = await service.getById('book-1');
    expect(book?.currentPage).toBe(120);
    expect(book?.status).toBe('reading');

    // reading (120/500) + 500 -> completed (clamped at 500/500)
    await service.applyReadingDelta('book-1', 500);
    book = await service.getById('book-1');
    expect(book?.currentPage).toBe(500);
    expect(book?.status).toBe('completed');

    // completed (500/500) - 50 -> reading (450/500)
    await service.applyReadingDelta('book-1', -50);
    book = await service.getById('book-1');
    expect(book?.currentPage).toBe(450);
    expect(book?.status).toBe('reading');

    // No-op on zero, NaN, or unknown book
    await service.applyReadingDelta('book-1', 0);
    await service.applyReadingDelta('missing-id', 25);
    expect((await service.getById('book-1'))?.currentPage).toBe(450);
  });

  it('should toggle global create modal state and manage prefill payload', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const service = TestBed.inject(BooksService);
    expect(service.isCreateModalOpen()).toBe(false);
    expect(service.createModalPrefill()).toBeNull();

    service.openCreateModal({ seriesName: 'Mistborn', seriesVolumeNumber: 2 });
    expect(service.isCreateModalOpen()).toBe(true);
    expect(service.createModalPrefill()).toEqual({
      seriesName: 'Mistborn',
      seriesVolumeNumber: 2,
    });

    service.closeCreateModal();
    expect(service.isCreateModalOpen()).toBe(false);
    expect(service.createModalPrefill()).toBeNull();

    service.openCreateModal();
    expect(service.isCreateModalOpen()).toBe(true);
    expect(service.createModalPrefill()).toBeNull();
  });

  it('should replaceAll and clearAll books atomically in storage and signal', async () => {
    const service = TestBed.inject(BooksService);
    await service.add(makeBook({ id: 'book-1', title: 'Original' }));

    const replacement = [
      makeBook({ id: 'book-2', title: 'Replaced 1' }),
      makeBook({ id: 'book-3', title: 'Replaced 2' }),
    ];
    await service.replaceAll(replacement);

    expect(service.books().map((b) => b.id)).toEqual(['book-2', 'book-3']);
    expect((await service.getAll()).map((b) => b.id)).toEqual(['book-2', 'book-3']);

    await service.clearAll();
    expect(service.books()).toEqual([]);
    expect(await service.getAll()).toEqual([]);
  });

  it('should batch-update multiple books with updateMany in a single signal update', async () => {
    const service = TestBed.inject(BooksService);
    await service.replaceAll([
      makeBook({ id: 'b1', title: 'Book 1', currentPage: 10 }),
      makeBook({ id: 'b2', title: 'Book 2', currentPage: 20 }),
      makeBook({ id: 'b3', title: 'Book 3', currentPage: 30 }),
    ]);

    expect(await service.updateMany([])).toBe(true);

    const updated = await service.updateMany([
      makeBook({ id: 'b1', title: 'Book 1 Updated', currentPage: 50 }),
      makeBook({ id: 'b3', title: 'Book 3 Updated', currentPage: 90 }),
    ]);
    expect(updated).toBe(true);

    expect(service.books().map((b) => [b.id, b.title, b.currentPage])).toEqual([
      ['b1', 'Book 1 Updated', 50],
      ['b2', 'Book 2', 20],
      ['b3', 'Book 3 Updated', 90],
    ]);
    expect((await service.getById('b1'))?.currentPage).toBe(50);
    expect((await service.getById('b3'))?.currentPage).toBe(90);
  });

  it('should cascade-delete orphan readingLogs and cover tint cache entries on remove()', async () => {
    const service = TestBed.inject(BooksService);
    const { ReadingLogService } = await import('./reading-log.service');
    const { CoverColorService } = await import('../../../core/services/cover-color.service');
    const { CoverBlobService } = await import('../../../core/services/cover-blob.service');
    const logService = TestBed.inject(ReadingLogService);
    const coverColor = TestBed.inject(CoverColorService);
    const coverBlob = TestBed.inject(CoverBlobService);

    const removeByBookIdSpy = vi.spyOn(logService, 'removeByBookId').mockResolvedValue(undefined);
    const evictBookSpy = vi.spyOn(coverColor, 'evictBook');
    const deleteCoverSpy = vi.spyOn(coverBlob, 'deleteCover').mockResolvedValue(undefined);

    await service.add(makeBook({ id: 'cascade-1', title: 'Cascade Book' }));
    await service.remove('cascade-1');

    expect(removeByBookIdSpy).toHaveBeenCalledWith('cascade-1');
    expect(evictBookSpy).toHaveBeenCalledWith('cascade-1');
    expect(deleteCoverSpy).toHaveBeenCalledWith('cascade-1');
  });

  it('should cascade-delete cover blobs on removeMany()', async () => {
    const service = TestBed.inject(BooksService);
    const { CoverBlobService } = await import('../../../core/services/cover-blob.service');
    const coverBlob = TestBed.inject(CoverBlobService);
    const deleteManyCoversSpy = vi
      .spyOn(coverBlob, 'deleteManyCovers')
      .mockResolvedValue(undefined);

    await service.add(makeBook({ id: 'batch-del-1', title: 'Batch 1' }));
    await service.add(makeBook({ id: 'batch-del-2', title: 'Batch 2' }));
    await service.removeMany(['batch-del-1', 'batch-del-2']);

    expect(deleteManyCoversSpy).toHaveBeenCalledWith(['batch-del-1', 'batch-del-2']);
  });

  it('should keep memory consistent and show toast when storage.set returns false', async () => {
    const service = TestBed.inject(BooksService);
    const { StorageAdapterService } =
      await import('../../../core/services/storage-adapter.service');
    const { UiStateService } = await import('../../../core/services/ui-state.service');
    const storage = TestBed.inject(StorageAdapterService);
    const uiState = TestBed.inject(UiStateService);
    const toastSpy = vi.spyOn(uiState, 'showToast');

    await service.getAll();
    vi.spyOn(storage, 'set').mockResolvedValueOnce(false);

    await expect(service.add(makeBook({ id: 'fail-1', title: 'Quota Fail' }))).rejects.toThrow();
    expect(service.books().map((b) => b.id)).toEqual(['book-1']);
    expect(toastSpy).toHaveBeenCalledTimes(1);
  });

  it('should rehydrate books from storage when rehydrateFromStorage() is triggered', async () => {
    const service = TestBed.inject(BooksService);
    const { StorageAdapterService } =
      await import('../../../core/services/storage-adapter.service');
    const storage = TestBed.inject(StorageAdapterService);

    await service.getAll();
    const remoteBook = makeBook({ id: 'remote-book-2', title: 'Synced From Tab B' });
    vi.spyOn(storage, 'getAll').mockResolvedValueOnce([
      makeBook({ id: 'book-1', title: 'Existing Book' }),
      remoteBook,
    ]);

    await service.rehydrateFromStorage();
    expect(service.books().map((b) => b.id)).toEqual(['book-1', 'remote-book-2']);
  });

  it('should show 5-second Undo toast on remove() and restore book, logs, annotations, and cover', async () => {
    const service = TestBed.inject(BooksService);
    const { ReadingLogService } = await import('./reading-log.service');
    const { ReadingAnnotationsService } = await import('./reading-annotations.service');
    const { UiStateService } = await import('../../../core/services/ui-state.service');
    const logService = TestBed.inject(ReadingLogService);
    const annotationsService = TestBed.inject(ReadingAnnotationsService);
    const uiState = TestBed.inject(UiStateService);

    await service.add(makeBook({ id: 'undo-book-1', title: 'Undo Book' }));
    await logService.add(
      {
        id: 'undo-log-1',
        bookId: 'undo-book-1',
        date: '2026-04-01',
        pagesRead: 30,
        notes: 'Chapter 1',
        createdAt: '2026-04-01T10:00:00.000Z',
      },
      { skipBookProgressSync: true }
    );
    await annotationsService.addAnnotation({
      id: 'undo-ann-1',
      bookId: 'undo-book-1',
      type: 'quote',
      content: 'Quote to restore on undo',
    });

    await service.remove('undo-book-1');
    expect(service.books().some((b) => b.id === 'undo-book-1')).toBe(false);
    expect(logService.readingLogs().some((l) => l.id === 'undo-log-1')).toBe(false);
    expect(annotationsService.annotations().some((a) => a.id === 'undo-ann-1')).toBe(false);
    expect(uiState.toastAction()).toBeTruthy();

    uiState.triggerToastAction();
    await new Promise((resolve) => setTimeout(resolve, 40));

    expect(service.books().some((b) => b.id === 'undo-book-1')).toBe(true);
    expect(logService.readingLogs().some((l) => l.id === 'undo-log-1')).toBe(true);
    expect(annotationsService.annotations().some((a) => a.id === 'undo-ann-1')).toBe(true);
  });

  it('archives completed read via startReread and updates/removes readHistory entries', async () => {
    const service = TestBed.inject(BooksService);
    const completedBook = makeBook({
      id: 'reread-book-1',
      status: 'completed',
      totalPages: 400,
      currentPage: 400,
      rating: 9.5,
      startDate: '2024-03-01',
      endDate: '2024-03-18',
    });
    await service.add(completedBook);

    const rereadBook = await service.startReread('reread-book-1');
    expect(rereadBook).not.toBeNull();
    expect(rereadBook?.status).toBe('reading');
    expect(rereadBook?.currentPage).toBe(0);
    expect(rereadBook?.endDate).toBeUndefined();
    expect(rereadBook?.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(rereadBook?.readHistory).toHaveLength(1);
    expect(rereadBook?.readHistory?.[0]).toMatchObject({
      startDate: '2024-03-01',
      finishDate: '2024-03-18',
      rating: 9.5,
    });

    const sessionId = rereadBook!.readHistory![0].id;
    const updated = await service.updateReadHistoryEntry('reread-book-1', {
      id: sessionId,
      startDate: '2024-03-01',
      finishDate: '2024-03-19',
      rating: 10,
      notes: 'Masterpiece',
    });
    expect(updated?.readHistory?.[0].notes).toBe('Masterpiece');
    expect(updated?.readHistory?.[0].rating).toBe(10);

    const afterRemove = await service.removeReadHistoryEntry('reread-book-1', sessionId);
    expect(afterRemove?.readHistory).toBeUndefined();
  });

  it('restores deleted books, reading logs, and annotations when undoing removeMany()', async () => {
    const service = TestBed.inject(BooksService);
    const { ReadingLogService } = await import('./reading-log.service');
    const { ReadingAnnotationsService } = await import('./reading-annotations.service');
    const { UiStateService } = await import('../../../core/services/ui-state.service');
    const logService = TestBed.inject(ReadingLogService);
    const annotationsService = TestBed.inject(ReadingAnnotationsService);
    const uiState = TestBed.inject(UiStateService);

    await service.add(makeBook({ id: 'bulk-undo-1', title: 'Bulk Undo 1' }));
    await service.add(makeBook({ id: 'bulk-undo-2', title: 'Bulk Undo 2' }));
    await logService.add(
      {
        id: 'bulk-undo-log-1',
        bookId: 'bulk-undo-1',
        date: '2026-03-10',
        pagesRead: 35,
        createdAt: '2026-03-10T10:00:00.000Z',
      },
      { skipBookProgressSync: true }
    );
    await annotationsService.addAnnotation({
      id: 'bulk-undo-ann-1',
      bookId: 'bulk-undo-2',
      type: 'note',
      content: 'Important bulk note',
    });

    await service.removeMany(['bulk-undo-1', 'bulk-undo-2'], { enableUndo: true });

    expect(service.books().some((b) => b.id === 'bulk-undo-1')).toBe(false);
    expect(service.books().some((b) => b.id === 'bulk-undo-2')).toBe(false);
    expect(logService.readingLogs().some((l) => l.id === 'bulk-undo-log-1')).toBe(false);
    expect(annotationsService.annotations().some((a) => a.id === 'bulk-undo-ann-1')).toBe(false);
    expect(uiState.toastAction()).toBeTruthy();

    uiState.triggerToastAction();
    await new Promise((resolve) => setTimeout(resolve, 40));

    expect(service.books().some((b) => b.id === 'bulk-undo-1')).toBe(true);
    expect(service.books().some((b) => b.id === 'bulk-undo-2')).toBe(true);
    expect(logService.readingLogs().some((l) => l.id === 'bulk-undo-log-1')).toBe(true);
    expect(annotationsService.annotations().some((a) => a.id === 'bulk-undo-ann-1')).toBe(true);
  });

  it('persists physical loan and clears it with markBookReturned()', async () => {
    const service = TestBed.inject(BooksService);
    const book = makeBook({ id: 'loan-book-1', shelves: ['Favorites'] });
    await service.add(book);

    const lent = await service.lendBook('loan-book-1', {
      borrower: 'Alex',
      lentDate: '2026-11-10',
      notes: 'Signed copy',
    });
    expect(lent?.loan).toEqual({
      borrower: 'Alex',
      lentDate: '2026-11-10',
      notes: 'Signed copy',
    });

    const returned = await service.markBookReturned('loan-book-1');
    expect(returned?.loan).toBeUndefined();
    expect(service.books().find((b) => b.id === 'loan-book-1')?.loan).toBeUndefined();
  });

  it('renameShelf() updates matching books in 1 ACID batch, deduplicates merges, and supports Undo', async () => {
    const service = TestBed.inject(BooksService);
    const uiState = TestBed.inject(UiStateService);

    await service.add(makeBook({ id: 'shelf-ren-1', shelves: ['SciFi', 'Signed'] }));
    await service.add(makeBook({ id: 'shelf-ren-2', shelves: ['SciFi', 'Favorites'] }));
    await service.add(makeBook({ id: 'shelf-ren-3', shelves: ['Signed'] }));

    const updatedCount = await service.renameShelf('SciFi', 'Favorites');
    expect(updatedCount).toBe(2);

    const b1 = service.books().find((b) => b.id === 'shelf-ren-1');
    const b2 = service.books().find((b) => b.id === 'shelf-ren-2');
    const b3 = service.books().find((b) => b.id === 'shelf-ren-3');

    expect(b1?.shelves).toEqual(['Favorites', 'Signed']);
    expect(b2?.shelves).toEqual(['Favorites']);
    expect(b3?.shelves).toEqual(['Signed']);
    expect(uiState.toastAction()).toBeTruthy();

    uiState.triggerToastAction();
    await new Promise((resolve) => setTimeout(resolve, 40));

    expect(service.books().find((b) => b.id === 'shelf-ren-1')?.shelves).toEqual([
      'SciFi',
      'Signed',
    ]);
    expect(service.books().find((b) => b.id === 'shelf-ren-2')?.shelves).toEqual([
      'SciFi',
      'Favorites',
    ]);
  });

  it('removeShelf() strips the shelf label without deleting any book and supports Undo', async () => {
    const service = TestBed.inject(BooksService);
    const uiState = TestBed.inject(UiStateService);

    await service.add(makeBook({ id: 'shelf-rem-1', shelves: ['Temporary', 'Signed'] }));
    await service.add(makeBook({ id: 'shelf-rem-2', shelves: ['Temporary'] }));

    const updatedCount = await service.removeShelf('temporary');
    expect(updatedCount).toBe(2);

    const b1 = service.books().find((b) => b.id === 'shelf-rem-1');
    const b2 = service.books().find((b) => b.id === 'shelf-rem-2');

    expect(b1).toBeTruthy();
    expect(b2).toBeTruthy();
    expect(b1?.shelves).toEqual(['Signed']);
    expect(b2?.shelves).toBeUndefined();
    expect(uiState.toastAction()).toBeTruthy();

    uiState.triggerToastAction();
    await new Promise((resolve) => setTimeout(resolve, 40));

    expect(service.books().find((b) => b.id === 'shelf-rem-1')?.shelves).toEqual([
      'Temporary',
      'Signed',
    ]);
    expect(service.books().find((b) => b.id === 'shelf-rem-2')?.shelves).toEqual(['Temporary']);
  });

  it('addMany() persists books in one putMany call and supports batch Undo and Redo', async () => {
    const service = TestBed.inject(BooksService);
    const undoHistory = TestBed.inject(UndoHistoryService);
    await service.getAll();

    const batch = [
      makeBook({ id: 'batch-1', title: 'El Camino de los Reyes' }),
      makeBook({ id: 'batch-2', title: 'Palabras Radiantes' }),
    ];

    const persisted = await service.addMany(batch, { undoLabel: 'Importar Archivo' });
    expect(persisted).toHaveLength(2);
    expect(storageMock.putMany).toHaveBeenCalledTimes(1);
    expect(storageMock.putMany).toHaveBeenCalledWith('books', batch);
    expect(service.books().some((b) => b.id === 'batch-1')).toBe(true);
    expect(service.books().some((b) => b.id === 'batch-2')).toBe(true);

    await undoHistory.undo();
    expect(service.books().some((b) => b.id === 'batch-1')).toBe(false);
    expect(service.books().some((b) => b.id === 'batch-2')).toBe(false);

    await undoHistory.redo();
    expect(service.books().some((b) => b.id === 'batch-1')).toBe(true);
    expect(service.books().some((b) => b.id === 'batch-2')).toBe(true);
  });

  it('addMany() returns empty array without calling putMany when input is empty', async () => {
    const service = TestBed.inject(BooksService);
    await service.getAll();
    const persisted = await service.addMany([]);
    expect(persisted).toEqual([]);
    expect(storageMock.putMany).not.toHaveBeenCalled();
  });
});
