import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { NetworkStatusService } from '@core/services/network-status.service';
import { UiStateService } from '@core/services/ui-state.service';
import { UndoHistoryService } from '@core/services/undo-history.service';
import type { Book, BookStatus } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { BookMetadataService } from '@features/books/services/book-metadata.service';
import { ExploreBackgroundEnrichmentService } from '../../services/explore-background-enrichment.service';
import type { ExploreBookItem } from '../../models/explore.model';
import { ExploreBookPreviewModal } from './explore-book-preview-modal';

const BASE_BOOK: ExploreBookItem = {
  id: 'ol:OL123W',
  title: 'Dune',
  author: 'Frank Herbert',
  authors: ['Frank Herbert'],
  isbn: '9780441172719',
  workKey: '/works/OL123W',
  publisher: 'Chilton Books',
  publicationYear: 1965,
  totalPages: 412,
  coverUrl: 'https://covers.openlibrary.org/b/id/12345-L.jpg',
  synopsis: 'A mythic desert planet epic about politics, ecology, and survival.',
  genres: ['science fiction', 'classic'],
  source: 'openlibrary',
};

describe('ExploreBookPreviewModal', () => {
  let fixture: ComponentFixture<ExploreBookPreviewModal>;
  let component: ExploreBookPreviewModal;

  let booksSignal: ReturnType<typeof signal<Book[]>>;
  let offlineModeSignal: ReturnType<typeof signal<boolean>>;
  let networkOfflineSignal: ReturnType<typeof signal<boolean>>;
  let undoStackSignal: ReturnType<typeof signal<{ id: string }[]>>;

  let addSpy: ReturnType<typeof vi.fn>;
  let updateSpy: ReturnType<typeof vi.fn>;
  let removeSpy: ReturnType<typeof vi.fn>;
  let openCreateModalSpy: ReturnType<typeof vi.fn>;
  let findDuplicateSpy: ReturnType<typeof vi.fn>;
  let enrichSpy: ReturnType<typeof vi.fn>;
  let enqueueHydrationSpy: ReturnType<typeof vi.fn>;
  let acquireScrollLockSpy: ReturnType<typeof vi.fn>;
  let releaseScrollLockSpy: ReturnType<typeof vi.fn>;
  let showToastSpy: ReturnType<typeof vi.fn>;
  let undoByIdSpy: ReturnType<typeof vi.fn>;
  let navigateSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    booksSignal = signal<Book[]>([]);
    offlineModeSignal = signal<boolean>(false);
    networkOfflineSignal = signal<boolean>(false);
    undoStackSignal = signal<{ id: string }[]>([{ id: 'undo-entry-1' }]);

    addSpy = vi.fn().mockResolvedValue(undefined);
    updateSpy = vi.fn().mockResolvedValue(undefined);
    removeSpy = vi.fn().mockResolvedValue(undefined);
    openCreateModalSpy = vi.fn();
    findDuplicateSpy = vi.fn().mockReturnValue(null);
    enrichSpy = vi.fn().mockImplementation(async (candidate) => ({
      ...candidate,
      synopsis: 'Enriched synopsis from Open Library.',
      totalPages: 500,
    }));
    enqueueHydrationSpy = vi.fn();
    acquireScrollLockSpy = vi.fn();
    releaseScrollLockSpy = vi.fn();
    showToastSpy = vi.fn();
    undoByIdSpy = vi.fn().mockResolvedValue(true);
    navigateSpy = vi.fn().mockResolvedValue(true);

    await TestBed.configureTestingModule({
      imports: [ExploreBookPreviewModal],
      providers: [
        I18nService,
        {
          provide: BooksService,
          useValue: {
            books: booksSignal,
            add: addSpy,
            update: updateSpy,
            remove: removeSpy,
            openCreateModal: openCreateModalSpy,
          },
        },
        {
          provide: BookMetadataService,
          useValue: {
            findDuplicateInLibrary: findDuplicateSpy,
            enrichCandidateOnApply: enrichSpy,
          },
        },
        {
          provide: ExploreBackgroundEnrichmentService,
          useValue: {
            enqueueBookHydration: enqueueHydrationSpy,
          },
        },
        {
          provide: AppPreferencesService,
          useValue: {
            offlineMode: offlineModeSignal,
          },
        },
        {
          provide: NetworkStatusService,
          useValue: {
            isOffline: networkOfflineSignal,
          },
        },
        {
          provide: UiStateService,
          useValue: {
            acquireScrollLock: acquireScrollLockSpy,
            releaseScrollLock: releaseScrollLockSpy,
            showToast: showToastSpy,
          },
        },
        {
          provide: UndoHistoryService,
          useValue: {
            undoStack: undoStackSignal,
            undoById: undoByIdSpy,
          },
        },
        {
          provide: Router,
          useValue: {
            navigate: navigateSpy,
          },
        },
      ],
    }).compileComponents();
  });

  function createModal(book: ExploreBookItem = BASE_BOOK): void {
    fixture = TestBed.createComponent(ExploreBookPreviewModal);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('book', book);
    fixture.detectChanges();
  }

  it('acquires scroll lock on init, releases on destroy, and closes on Escape', () => {
    vi.useFakeTimers();
    try {
      createModal();
      const closedSpy = vi.fn();
      component.closed.subscribe(closedSpy);

      expect(acquireScrollLockSpy).toHaveBeenCalledTimes(1);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(closedSpy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(1);

      fixture.destroy();
      expect(releaseScrollLockSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('emits selectAuthor and closes modal when clicking the author link', () => {
    createModal();
    const closedSpy = vi.fn();
    const authorSpy = vi.fn();
    component.closed.subscribe(closedSpy);
    component.selectAuthor.subscribe(authorSpy);

    const authorBtn = Array.from(
      fixture.nativeElement.querySelectorAll('button') as HTMLButtonElement[]
    ).find((btn) => btn.textContent?.trim() === 'Frank Herbert');

    authorBtn?.click();

    expect(closedSpy).toHaveBeenCalledTimes(1);
    expect(authorSpy).toHaveBeenCalledWith('Frank Herbert');
  });

  it('enriches missing synopsis/pages when online and skips enrichment when offline', async () => {
    const sparseBook: ExploreBookItem = {
      ...BASE_BOOK,
      synopsis: undefined,
      totalPages: undefined,
    };

    createModal(sparseBook);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(enrichSpy).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('Enriched synopsis from Open Library.');

    enrichSpy.mockClear();
    offlineModeSignal.set(true);
    fixture.destroy();

    createModal(sparseBook);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(enrichSpy).not.toHaveBeenCalled();
  });

  it.each<BookStatus>(['pending', 'reading', 'completed', 'discarded'])(
    'quick-adds book instantaneously with status "%s", enqueues background hydration, and wires Undo toast',
    async (status) => {
      createModal();
      const btn = fixture.nativeElement.querySelector(
        `[data-testid="explore-quick-add-${status}"]`
      ) as HTMLButtonElement;
      expect(btn).not.toBeNull();

      btn.click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(addSpy).toHaveBeenCalledTimes(1);
      const added = addSpy.mock.calls[0][0] as Book;
      expect(added.title).toBe('Dune');
      expect(added.author).toBe('Frank Herbert');
      expect(added.status).toBe(status);
      expect(added.coverUrl).toBe(BASE_BOOK.coverUrl);
      expect(added.currentPage).toBe(status === 'completed' ? 412 : 0);
      if (status === 'reading' || status === 'completed') {
        expect(added.startDate).toBeDefined();
      }
      if (status === 'completed') {
        expect(added.endDate).toBeDefined();
      }

      expect(enqueueHydrationSpy).toHaveBeenCalledWith(
        added.id,
        expect.objectContaining({ id: BASE_BOOK.id, coverUrl: BASE_BOOK.coverUrl })
      );

      expect(showToastSpy).toHaveBeenCalledTimes(1);
      const toastOptions = showToastSpy.mock.calls[0][1] as {
        onAction: () => Promise<void>;
      };
      await toastOptions.onAction();
      expect(undoByIdSpy).toHaveBeenCalledWith('undo-entry-1');
    }
  );

  it('clamps missing totalPages to at least 1 and preserves safe https cover when quick-adding from Explore (regression)', async () => {
    createModal({ ...BASE_BOOK, totalPages: undefined });
    const btn = fixture.nativeElement.querySelector(
      '[data-testid="explore-quick-add-pending"]'
    ) as HTMLButtonElement;

    btn.click();
    await fixture.whenStable();

    const added = addSpy.mock.calls[0][0] as Book;
    expect(added.totalPages).toBe(1);
    expect(added.currentPage).toBe(0);
    expect(added.coverUrl).toBe(BASE_BOOK.coverUrl);
  });

  it('adds book without remote coverUrl when offline and lets background hydrator gate network', async () => {
    offlineModeSignal.set(true);
    createModal();

    const btn = fixture.nativeElement.querySelector(
      '[data-testid="explore-quick-add-primary-btn"]'
    ) as HTMLButtonElement;
    btn.click();
    await fixture.whenStable();

    expect(addSpy).toHaveBeenCalledTimes(1);
    const added = addSpy.mock.calls[0][0] as Book;
    expect(added.coverUrl).toBeUndefined();
    expect(enqueueHydrationSpy).toHaveBeenCalledTimes(1);
  });

  it('opens BookCreateModal with prefilled metadata when clicking "Edit details before adding"', () => {
    createModal();
    const closedSpy = vi.fn();
    component.closed.subscribe(closedSpy);

    const editBtn = fixture.nativeElement.querySelector(
      '[data-testid="explore-edit-details-btn"]'
    ) as HTMLButtonElement;
    editBtn.click();

    expect(openCreateModalSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Dune',
        author: 'Frank Herbert',
        isbn: '9780441172719',
        publisher: 'Chilton Books',
        publicationYear: 1965,
        totalPages: 412,
        status: 'pending',
      })
    );
    expect(closedSpy).toHaveBeenCalledTimes(1);
  });

  it('shows "Open in my library" instead of Add CTA when book already exists', () => {
    const existing: Book = {
      id: 'existing-1',
      title: 'Dune',
      author: 'Frank Herbert',
      isbn: '9780441172719',
      totalPages: 412,
      currentPage: 100,
      status: 'reading',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    booksSignal.set([existing]);
    findDuplicateSpy.mockReturnValue({
      bookId: existing.id,
      title: existing.title,
      author: existing.author,
      status: existing.status,
      reason: 'isbn',
    });

    createModal();
    const closedSpy = vi.fn();
    component.closed.subscribe(closedSpy);

    expect(
      fixture.nativeElement.querySelector('[data-testid="explore-quick-add-primary-btn"]')
    ).toBeNull();

    const openBtn = fixture.nativeElement.querySelector(
      '[data-testid="explore-open-library-btn"]'
    ) as HTMLButtonElement;
    expect(openBtn).not.toBeNull();
    openBtn.click();

    expect(closedSpy).toHaveBeenCalledTimes(1);
    expect(navigateSpy).toHaveBeenCalledWith(['/books'], { queryParams: { bookId: 'existing-1' } });
  });

  it('shows discard reason and "Reconsider & open" for discarded duplicates', async () => {
    const discarded: Book = {
      id: 'discarded-1',
      title: 'Dune',
      author: 'Frank Herbert',
      isbn: '9780441172719',
      totalPages: 412,
      currentPage: 0,
      status: 'discarded',
      discardReason: 'Not in the mood',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    booksSignal.set([discarded]);
    findDuplicateSpy.mockReturnValue({
      bookId: discarded.id,
      title: discarded.title,
      author: discarded.author,
      status: discarded.status,
      reason: 'isbn',
      discardReason: discarded.discardReason,
    });

    createModal();
    const closedSpy = vi.fn();
    component.closed.subscribe(closedSpy);

    expect(fixture.nativeElement.textContent).toContain('Not in the mood');

    const reconsiderBtn = fixture.nativeElement.querySelector(
      '[data-testid="explore-reconsider-open-btn"]'
    ) as HTMLButtonElement;
    expect(reconsiderBtn).not.toBeNull();
    reconsiderBtn.click();
    await fixture.whenStable();

    expect(updateSpy).toHaveBeenCalledWith(
      'discarded-1',
      expect.objectContaining({
        status: 'pending',
        discardReason: undefined,
      })
    );
    expect(closedSpy).toHaveBeenCalledTimes(1);
    expect(navigateSpy).toHaveBeenCalledWith(['/books'], {
      queryParams: { bookId: 'discarded-1' },
    });
  });

  it('renders symmetric 2x2 mobile / 4x1 desktop quick-add status buttons with min-h-11', () => {
    createModal();
    const pendingBtn = fixture.nativeElement.querySelector(
      '[data-testid="explore-quick-add-pending"]'
    ) as HTMLButtonElement;
    const grid = pendingBtn.parentElement as HTMLElement;
    expect(grid.className).toContain('grid-cols-2');
    expect(grid.className).toContain('sm:grid-cols-4');
    expect(grid.querySelectorAll('button').length).toBe(4);
    for (const btn of Array.from(grid.querySelectorAll('button'))) {
      expect(btn.classList.contains('min-h-11')).toBe(true);
      expect(btn.classList.contains('w-full')).toBe(true);
    }
  });
});
