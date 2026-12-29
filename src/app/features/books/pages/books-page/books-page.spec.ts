import { signal } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { ConfirmDialogService } from '../../../../core/services/confirm-dialog.service';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { CatalogFilterService } from '../../services/catalog-filter.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { BooksPage, INITIAL_VISIBLE_BOOKS, VISIBLE_BOOKS_STEP } from './books-page';

describe('BooksPage', () => {
  const booksSignal = signal<Book[]>([]);
  const logsSignal = signal<ReadingLog[]>([]);
  const updateManySpy = vi.fn(async () => true);
  const removeManySpy = vi.fn(async () => undefined);

  beforeEach(async () => {
    booksSignal.set([]);
    logsSignal.set([]);
    updateManySpy.mockClear();
    removeManySpy.mockClear();

    await TestBed.configureTestingModule({
      imports: [BooksPage],
      providers: [
        provideRouter([]),
        {
          provide: BooksService,
          useValue: {
            books: booksSignal,
            remove: vi.fn(async () => undefined),
            removeMany: removeManySpy,
            update: vi.fn(async () => undefined),
            updateMany: updateManySpy,
          },
        },
        {
          provide: ReadingLogService,
          useValue: {
            readingLogs: logsSignal,
          },
        },
      ],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
    }).compileComponents();
  });

  afterEach(() => {
    document.body.classList.remove('overflow-hidden');
    vi.restoreAllMocks();
  });

  it('should render empty state without nested <main> or duplicate create modal', () => {
    const fixture = TestBed.createComponent(BooksPage);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('main')).toBeNull();
    expect(root.querySelector('app-book-create-modal')).toBeNull();
    expect(root.textContent).toContain('No hay libros todavía.');
    const seriesSwitcherLink = root.querySelector('header nav a[href="/series"]');
    expect(seriesSwitcherLink).toBeNull();
  });

  it('should render book cards and open detail/edit modals on interaction', async () => {
    booksSignal.set([
      {
        id: 'book-1',
        title: 'Elantris',
        author: 'Brandon Sanderson',
        totalPages: 600,
        currentPage: 150,
        status: 'reading',
        format: 'Físico',
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-02T10:00:00.000Z',
      },
    ]);

    const fixture = TestBed.createComponent(BooksPage);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Elantris');
    expect(root.textContent).toContain('Brandon Sanderson');
    expect(root.textContent).toContain('150 / 600');

    const detailsButton = root.querySelector(
      'button[aria-label="Ver detalles: Elantris"]'
    ) as HTMLButtonElement;
    detailsButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector('app-book-detail-modal')).not.toBeNull();
    expect(document.body.classList.contains('overflow-hidden')).toBe(true);

    const editButton = root.querySelector(
      'button[aria-label="Editar Elantris"]'
    ) as HTMLButtonElement;
    editButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector('app-book-edit-modal')).not.toBeNull();
  });

  it('should switch between view modes (grid, detailed, compact) correctly', () => {
    booksSignal.set([
      {
        id: 'book-1',
        title: 'Elantris',
        author: 'Brandon Sanderson',
        totalPages: 600,
        currentPage: 150,
        status: 'reading',
        format: 'Físico',
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-02T10:00:00.000Z',
      },
    ]);

    const fixture = TestBed.createComponent(BooksPage);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    // Default view mode: detailed
    expect(fixture.nativeElement.querySelector('app-book-detailed-card')).toBeTruthy();

    // Switch to grid view
    component['catalogFilterService'].setViewMode('grid');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-book-grid-card')).toBeTruthy();

    // Switch to compact view
    component['catalogFilterService'].setViewMode('compact');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-book-compact-row')).toBeTruthy();
  });

  it('should display zero-match empty state when search matches nothing and reset on button click', () => {
    booksSignal.set([
      {
        id: 'book-1',
        title: 'Elantris',
        author: 'Brandon Sanderson',
        totalPages: 600,
        currentPage: 150,
        status: 'reading',
        format: 'Físico',
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-02T10:00:00.000Z',
      },
    ]);

    const fixture = TestBed.createComponent(BooksPage);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    // Set search query that does not match
    component['catalogFilterService'].setSearchQuery('NonExistentTitle');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('No se encontraron libros');

    const allButtons = Array.from(root.querySelectorAll('button'));
    const clearBtn = allButtons.find((b) => b.textContent?.includes('Restablecer filtros'));
    expect(clearBtn).toBeTruthy();

    clearBtn?.click();
    fixture.detectChanges();

    expect(root.textContent).toContain('Elantris');
  });

  it('should confirm via ConfirmDialogService with entityPreview before deleting a book (unsuppressible)', async () => {
    booksSignal.set([
      {
        id: 'book-1',
        title: 'Elantris',
        author: 'Brandon Sanderson',
        totalPages: 600,
        currentPage: 150,
        status: 'reading',
        format: 'Físico',
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-02T10:00:00.000Z',
      },
    ]);

    const fixture = TestBed.createComponent(BooksPage);
    const confirmDialogService = TestBed.inject(ConfirmDialogService);
    const booksService = TestBed.inject(BooksService);
    fixture.detectChanges();

    const deletePromise = fixture.componentInstance['deleteBook']('book-1');
    const dialog = confirmDialogService.activeDialog();
    expect(dialog).not.toBeNull();
    expect(dialog?.severity).toBe('danger');
    expect(dialog?.suppressibleKey).toBeUndefined();
    expect(dialog?.entityPreview).toEqual({
      title: 'Elantris',
      subtitle: 'Brandon Sanderson',
      badge: '600 pp.',
      coverUrl: undefined,
    });

    confirmDialogService.cancel();
    await deletePromise;
    expect(booksService.remove).not.toHaveBeenCalled();

    const confirmPromise = fixture.componentInstance['deleteBook']('book-1');
    confirmDialogService.accept();
    await confirmPromise;
    expect(booksService.remove).toHaveBeenCalledWith('book-1');
  });

  it('should open BookDetailModal when navigated with ?bookId=<id> and filter catalog with ?q=<text>', async () => {
    booksSignal.set([
      {
        id: 'book-1',
        title: 'Elantris',
        author: 'Brandon Sanderson',
        totalPages: 600,
        currentPage: 150,
        status: 'reading',
        format: 'Físico',
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-02T10:00:00.000Z',
      },
      {
        id: 'book-2',
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: 500,
        currentPage: 500,
        status: 'completed',
        format: 'Ebook',
        createdAt: '2026-01-03T10:00:00.000Z',
        updatedAt: '2026-01-04T10:00:00.000Z',
      },
    ]);

    const router = TestBed.inject(Router);
    await router.navigate([], { queryParams: { q: 'Elantris' } });

    const fixture = TestBed.createComponent(BooksPage);
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Elantris');
    expect(root.textContent).not.toContain('Frank Herbert');

    await router.navigate([], { queryParams: { bookId: 'book-2' } });
    fixture.detectChanges();
    await fixture.whenStable();

    const detailModal = root.querySelector('app-book-detail-modal');
    expect(detailModal).not.toBeNull();
    expect(detailModal?.textContent).toContain('Dune');

    fixture.componentInstance['closeDetailModal']();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector('app-book-detail-modal')).toBeNull();
  });

  it('does not revert user filter changes when a sticky query param is present in the URL', async () => {
    const booksService = TestBed.inject(BooksService);
    booksService.books.set([
      {
        id: 'book-1',
        title: 'Elantris',
        author: 'Brandon Sanderson',
        totalPages: 600,
        currentPage: 100,
        status: 'reading',
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-02T10:00:00.000Z',
      },
      {
        id: 'book-2',
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: 500,
        currentPage: 50,
        status: 'pending',
        createdAt: '2026-01-03T10:00:00.000Z',
        updatedAt: '2026-01-04T10:00:00.000Z',
      },
    ]);

    const router = TestBed.inject(Router);
    await router.navigate([], { queryParams: { q: 'Elantris' } });

    const fixture = TestBed.createComponent(BooksPage);
    fixture.detectChanges();
    await fixture.whenStable();

    const filterService = TestBed.inject(CatalogFilterService);
    expect(filterService.criteria().searchQuery).toBe('Elantris');

    filterService.setSearchQuery('Dune');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(filterService.criteria().searchQuery).toBe('Dune');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Dune');
  });

  describe('Progressive catalog windowing', () => {
    function makeBooks(count: number): Book[] {
      return Array.from({ length: count }, (_, idx) => {
        const num = idx + 1;
        const day = String((idx % 28) + 1).padStart(2, '0');
        return {
          id: `book-${num}`,
          title: `Book Title ${num}`,
          author: `Author ${num}`,
          totalPages: 300,
          currentPage: 10,
          status: 'reading',
          format: 'Físico',
          createdAt: `2026-01-${day}T10:00:00.000Z`,
          updatedAt: `2026-01-${day}T10:00:00.000Z`,
        };
      });
    }

    it('renders only INITIAL_VISIBLE_BOOKS cards initially and expands when IntersectionObserver intersects', () => {
      const observers: Array<{
        callback: IntersectionObserverCallback;
        rootMargin: string;
        disconnect: ReturnType<typeof vi.fn>;
        observe: ReturnType<typeof vi.fn>;
      }> = [];

      const originalIO = globalThis.IntersectionObserver;
      class MockIntersectionObserver implements IntersectionObserver {
        readonly root = null;
        readonly rootMargin: string;
        readonly scrollMargin = '';
        readonly thresholds = [0];
        disconnect = vi.fn();
        observe = vi.fn();
        takeRecords = vi.fn(() => []);
        unobserve = vi.fn();

        constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
          this.rootMargin = options?.rootMargin ?? '';
          observers.push({
            callback,
            rootMargin: this.rootMargin,
            disconnect: this.disconnect,
            observe: this.observe,
          });
        }
      }
      globalThis.IntersectionObserver = MockIntersectionObserver;

      try {
        booksSignal.set(makeBooks(80));
        const fixture = TestBed.createComponent(BooksPage);
        fixture.detectChanges();

        const root = fixture.nativeElement as HTMLElement;
        expect(root.querySelectorAll('app-book-detailed-card').length).toBe(INITIAL_VISIBLE_BOOKS);
        const sentinel = root.querySelector('[data-testid="catalog-load-more-sentinel"]');
        expect(sentinel).not.toBeNull();
        expect(observers.length).toBe(1);
        expect(observers[0].rootMargin).toBe('800px 0px');
        expect(observers[0].observe).toHaveBeenCalledWith(sentinel);

        // Trigger the first intersection to mount the next batch.
        observers[0].callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          observers[0] as unknown as IntersectionObserver
        );
        fixture.detectChanges();
        expect(root.querySelectorAll('app-book-detailed-card').length).toBe(
          INITIAL_VISIBLE_BOOKS + VISIBLE_BOOKS_STEP
        );
        expect(root.querySelector('[data-testid="catalog-load-more-sentinel"]')).not.toBeNull();
        expect(observers[0].disconnect).toHaveBeenCalled();
        expect(observers).toHaveLength(2);
        expect(observers[1].observe).toHaveBeenCalledWith(sentinel);

        // Trigger second intersection -> 80 (all visible, sentinel removed)
        const latestObserver = observers[observers.length - 1];
        latestObserver.callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          latestObserver as unknown as IntersectionObserver
        );
        fixture.detectChanges();
        expect(root.querySelectorAll('app-book-detailed-card').length).toBe(80);
        expect(root.querySelector('[data-testid="catalog-load-more-sentinel"]')).toBeNull();

        fixture.destroy();
        expect(latestObserver.disconnect).toHaveBeenCalled();
      } finally {
        globalThis.IntersectionObserver = originalIO;
      }
    });

    it('resets visibleLimit to INITIAL_VISIBLE_BOOKS when criteria, sortOption, or viewMode changes', () => {
      const originalIO = globalThis.IntersectionObserver;
      globalThis.IntersectionObserver = class {
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
        takeRecords = vi.fn(() => []);
        root = null;
        rootMargin = '';
        thresholds = [];
      } as unknown as typeof IntersectionObserver;

      try {
        booksSignal.set(makeBooks(80));
        const fixture = TestBed.createComponent(BooksPage);
        const component = fixture.componentInstance;
        fixture.detectChanges();

        component['loadMoreBooks']();
        fixture.detectChanges();
        expect(component['visibleLimit']()).toBe(INITIAL_VISIBLE_BOOKS + VISIBLE_BOOKS_STEP);

        // Changing viewMode resets visibleLimit
        component['catalogFilterService'].setViewMode('grid');
        fixture.detectChanges();
        expect(component['visibleLimit']()).toBe(INITIAL_VISIBLE_BOOKS);

        // Expand again, then change sortOption
        component['loadMoreBooks']();
        fixture.detectChanges();
        expect(component['visibleLimit']()).toBe(INITIAL_VISIBLE_BOOKS + VISIBLE_BOOKS_STEP);

        component['catalogFilterService'].setSortOption('title-asc');
        fixture.detectChanges();
        expect(component['visibleLimit']()).toBe(INITIAL_VISIBLE_BOOKS);

        // Expand again, then change criteria
        component['loadMoreBooks']();
        fixture.detectChanges();
        expect(component['visibleLimit']()).toBe(INITIAL_VISIBLE_BOOKS + VISIBLE_BOOKS_STEP);

        component['catalogFilterService'].setSearchQuery('Book Title');
        fixture.detectChanges();
        expect(component['visibleLimit']()).toBe(INITIAL_VISIBLE_BOOKS);
      } finally {
        globalThis.IntersectionObserver = originalIO;
      }
    });

    it('opens BookDetailModal via ?bookId= even when the book is beyond index 36', async () => {
      const books = makeBooks(50);
      booksSignal.set(books);

      const router = TestBed.inject(Router);
      await router.navigate([], { queryParams: { bookId: 'book-45' } });

      const fixture = TestBed.createComponent(BooksPage);
      fixture.detectChanges();
      await fixture.whenStable();

      const root = fixture.nativeElement as HTMLElement;
      const detailModal = root.querySelector('app-book-detail-modal');
      expect(detailModal).not.toBeNull();
      expect(detailModal?.textContent).toContain('Book Title 45');
    });

    it('supports selection mode, Escape exit, and ACID bulk status/genre/saga/delete actions', async () => {
      booksSignal.set(makeBooks(3));
      const confirmService = TestBed.inject(ConfirmDialogService);
      const confirmSpy = vi.spyOn(confirmService, 'confirm').mockResolvedValue(true);

      const fixture = TestBed.createComponent(BooksPage);
      const component = fixture.componentInstance;
      fixture.detectChanges();

      // Toggle selection mode via toolbar button
      const toggleBtn = (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="catalog-selection-mode-toggle"]'
      ) as HTMLButtonElement;
      expect(toggleBtn).not.toBeNull();
      toggleBtn.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component['isSelectionMode']()).toBe(true);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '[data-testid="catalog-bulk-action-bar"]'
        )
      ).not.toBeNull();

      // Select all visible (3 books)
      component['selectAllVisible']();
      fixture.detectChanges();
      expect(component['selectedCount']()).toBe(3);

      // Apply bulk status
      await component['applyBulkStatus']('completed');
      expect(updateManySpy).toHaveBeenCalledTimes(1);
      const statusBatch = (updateManySpy.mock.calls[0] as unknown as [Book[]])[0];
      expect(statusBatch).toHaveLength(3);
      expect(
        statusBatch.every((b) => b.status === 'completed' && b.currentPage === b.totalPages)
      ).toBe(true);

      // Apply bulk genre
      await component['applyBulkGenre']('Ciencia Ficción');
      expect(updateManySpy).toHaveBeenCalledTimes(2);
      const genreBatch = (updateManySpy.mock.calls[1] as unknown as [Book[]])[0];
      expect(genreBatch.every((b) => b.genre?.includes('Ciencia Ficción'))).toBe(true);

      // Apply bulk saga
      await component['applyBulkSaga']('Archivo de las Tormentas');
      expect(updateManySpy).toHaveBeenCalledTimes(3);
      const sagaBatch = (updateManySpy.mock.calls[2] as unknown as [Book[]])[0];
      expect(sagaBatch.every((b) => b.series?.name === 'Archivo de las Tormentas')).toBe(true);

      // Escape exits selection mode
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(component['isSelectionMode']()).toBe(false);
      expect(component['selectedCount']()).toBe(0);

      // Re-enter, select 1 book, and bulk delete with confirmation
      component['toggleSelectionMode']();
      component['toggleBookSelection']('book-1');
      await component['deleteSelectedBooks']();
      expect(confirmSpy).toHaveBeenCalledOnce();
      expect(removeManySpy).toHaveBeenCalledWith(['book-1'], { enableUndo: true });
      expect(component['isSelectionMode']()).toBe(false);
    });

    it('renders quick shelves strip when shelves exist and syncs ?shelf= bidirectionally without clobbering multi-shelf', async () => {
      const books = makeBooks(3).map((b, i) => ({
        ...b,
        shelves: i === 0 ? ['Favoritos'] : i === 1 ? ['Firmados'] : ['Favoritos', 'Firmados'],
      }));
      booksSignal.set(books);

      const router = TestBed.inject(Router);
      await router.navigate([], { queryParams: { shelf: 'Favoritos' } });

      const fixture = TestBed.createComponent(BooksPage);
      const component = fixture.componentInstance;
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component['catalogFilterService'].criteria().shelves).toEqual(['Favoritos']);

      const root = fixture.nativeElement as HTMLElement;
      const strip = root.querySelector('app-catalog-shelves-strip');
      expect(strip).not.toBeNull();

      // Toggle a second shelf chip -> multi-shelf should NOT be wiped when ?shelf= is cleared from URL
      const chips = root.querySelectorAll(
        '[data-testid="shelves-strip-chip"]'
      ) as NodeListOf<HTMLButtonElement>;
      const firmadosChip = Array.from(chips).find((c) => c.textContent?.includes('Firmados'));
      expect(firmadosChip).toBeDefined();
      firmadosChip!.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component['catalogFilterService'].criteria().shelves).toEqual([
        'Favoritos',
        'Firmados',
      ]);
      expect(router.url).not.toContain('shelf=');

      // Clear all shelves via the strip's clear pill
      const clearBtn = root.querySelector(
        '[data-testid="shelves-strip-clear"]'
      ) as HTMLButtonElement | null;
      expect(clearBtn).not.toBeNull();
      clearBtn!.click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(component['catalogFilterService'].criteria().shelves).toEqual([]);
    });

    it('opens @defer shelves manager modal and syncs filter criteria on select, rename, and remove', async () => {
      booksSignal.set(makeBooks(2).map((b) => ({ ...b, shelves: ['Firmados', 'Favoritos'] })));
      const fixture = TestBed.createComponent(BooksPage);
      const component = fixture.componentInstance;
      const router = TestBed.inject(Router);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const manageBtn = fixture.nativeElement.querySelector(
        '[data-testid="shelves-strip-manage"]'
      ) as HTMLButtonElement | null;
      expect(manageBtn).not.toBeNull();
      manageBtn!.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component['isShelvesModalOpen']()).toBe(true);

      component['handleShelfSelectedFromModal']('Firmados');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(component['isShelvesModalOpen']()).toBe(false);
      expect(component['catalogFilterService'].criteria().shelves).toEqual(['Firmados']);
      expect(router.url).toContain('shelf=Firmados');

      component['handleShelfRenamedFromModal']({ oldName: 'Firmados', newName: 'Dedicados' });
      fixture.detectChanges();
      await fixture.whenStable();
      expect(component['catalogFilterService'].criteria().shelves).toEqual(['Dedicados']);
      expect(router.url).toContain('shelf=Dedicados');

      component['handleShelfRemovedFromModal']('Dedicados');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(component['catalogFilterService'].criteria().shelves).toEqual([]);
      expect(router.url).not.toContain('shelf=');
    });
  });
});
