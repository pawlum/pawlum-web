import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { vi } from 'vitest';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { ConfirmDialogService } from '../../../../../core/services/confirm-dialog.service';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { BookDetailModalComponent } from './book-detail-modal';

describe('BookDetailModalComponent', () => {
  const sampleBook: Book = {
    id: 'detail-1',
    title: 'Solaris',
    author: 'Stanisław Lem',
    totalPages: 250,
    currentPage: 100,
    status: 'reading',
    format: 'Digital',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-05T10:00:00.000Z',
  };

  const sampleLogs: ReadingLog[] = [
    {
      id: 'log-a',
      bookId: 'detail-1',
      date: '2026-01-02',
      pagesRead: 40,
      timeSpentMinutes: 35,
      createdAt: '2026-01-02T10:00:00.000Z',
    },
    {
      id: 'log-b',
      bookId: 'detail-1',
      date: '2026-01-04',
      pagesRead: 60,
      timeSpentMinutes: 50,
      createdAt: '2026-01-04T10:00:00.000Z',
    },
  ];

  beforeEach(async () => {
    document.body.classList.remove('overflow-hidden');

    await TestBed.configureTestingModule({
      imports: [BookDetailModalComponent],
      providers: [
        {
          provide: BooksService,
          useValue: {
            books: signal<Book[]>([sampleBook]),
            update: vi.fn(async () => undefined),
            startReread: vi.fn(async () => null),
            updateReadHistoryEntry: vi.fn(async () => null),
            removeReadHistoryEntry: vi.fn(async () => null),
            lendBook: vi.fn(async () => null),
            markBookReturned: vi.fn(async () => null),
          },
        },
        {
          provide: ReadingLogService,
          useValue: {
            readingLogs: signal<ReadingLog[]>(sampleLogs),
            remove: vi.fn(async () => undefined),
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.classList.remove('overflow-hidden');
    vi.restoreAllMocks();
  });

  it('should display book details, progress, and release body scroll lock on destroy', () => {
    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);
    fixture.detectChanges();

    expect(document.body.classList.contains('overflow-hidden')).toBe(true);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Solaris');
    expect(root.textContent).toContain('Stanisław Lem');
    expect(root.textContent).toContain('40%');

    fixture.destroy();
    expect(document.body.classList.contains('overflow-hidden')).toBe(false);
  });

  it('should emit editRequested and dismiss on Escape', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);

    const editSpy = vi.fn<(id: string) => void>();
    const closedSpy = vi.fn();
    fixture.componentInstance.editRequested.subscribe(editSpy);
    fixture.componentInstance.closed.subscribe(closedSpy);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const editBtn = Array.from(root.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Editar')
    );
    expect(editBtn).toBeDefined();
    editBtn?.click();
    expect(editSpy).toHaveBeenCalledWith('detail-1');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    vi.advanceTimersByTime(180);
    expect(closedSpy).toHaveBeenCalledTimes(1);
  });

  it('should confirm via ConfirmDialogService before deleting a log and ignore Escape while confirm dialog is open', async () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);
    const confirmDialogService = TestBed.inject(ConfirmDialogService);
    const readingLogService = TestBed.inject(ReadingLogService);

    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);
    fixture.detectChanges();

    const deletePromise = fixture.componentInstance['deleteLog']('log-a');
    const dialog = confirmDialogService.activeDialog();
    expect(dialog).not.toBeNull();
    expect(dialog?.suppressibleKey).toBe('deleteReadingLog');
    expect(dialog?.entityPreview?.title).toBe('Solaris');
    expect(dialog?.entityPreview?.badge).toBe('+40 pp.');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    vi.advanceTimersByTime(180);
    expect(closedSpy).not.toHaveBeenCalled();

    confirmDialogService.accept();
    await deletePromise;
    expect(readingLogService.remove).toHaveBeenCalledWith('log-a');
  });

  it('should render attach eBook button when no eBook is attached', () => {
    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="detail-attach-ebook-btn"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="detail-read-ebook-cta"]')).toBeNull();
  });

  it('should render dual eBook sync indicator alongside physical progress when eBook progressFraction is set', () => {
    const booksService = TestBed.inject(BooksService) as unknown as {
      books: { set: (val: Book[]) => void };
    };
    booksService.books.set([
      {
        ...sampleBook,
        totalPages: 320,
        currentPage: 160,
        ebook: {
          format: 'epub',
          fileName: 'solaris.epub',
          sizeBytes: 2048,
          uploadedAt: '2026-04-01T00:00:00.000Z',
          estimatedPages: 680,
          progressFraction: 0.5,
        },
      },
    ]);

    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const syncIndicator = root.querySelector('[data-testid="detail-ebook-sync-indicator"]');
    expect(syncIndicator).not.toBeNull();
    expect(syncIndicator?.textContent).toContain('50%');
    expect(syncIndicator?.textContent).toContain('~160 / 320');
  });

  it('should render collapsible synopsis section above personal notes when both are present', () => {
    const booksService = TestBed.inject(BooksService) as unknown as {
      books: { set: (val: Book[]) => void };
    };
    const longSynopsis = 'A'.repeat(260);
    booksService.books.set([
      {
        ...sampleBook,
        synopsis: longSynopsis,
        notes: 'Personal reflection note',
      },
    ]);

    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const synopsisSection = root.querySelector('[data-testid="detail-synopsis-section"]');
    const notesSection = root.querySelector('[data-testid="detail-notes-section"]');
    const toggleBtn = root.querySelector<HTMLButtonElement>(
      '[data-testid="detail-synopsis-toggle"]'
    );
    const synopsisText = synopsisSection?.querySelector('.detail-synopsis-text');

    expect(synopsisSection).not.toBeNull();
    expect(notesSection).not.toBeNull();
    expect(synopsisText?.textContent?.trim()).toBe(longSynopsis);
    expect(synopsisText?.classList.contains('line-clamp-4')).toBe(true);
    expect(notesSection?.textContent).toContain('Personal reflection note');
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');

    toggleBtn?.click();
    fixture.detectChanges();

    expect(synopsisText?.classList.contains('line-clamp-4')).toBe(false);
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('true');
  });

  it('should render GPU-light backdrop scrim, mobile-stacked eBook actions, and deferred annotations placeholder', () => {
    const booksService = TestBed.inject(BooksService) as unknown as {
      books: { set: (val: Book[]) => void };
    };
    booksService.books.set([
      {
        ...sampleBook,
        ebook: {
          format: 'epub',
          fileName: 'very-long-ebook-filename-for-mobile-truncation-check.epub',
          sizeBytes: 4096,
          uploadedAt: '2026-04-01T00:00:00.000Z',
        },
      },
    ]);

    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const backdrop = root.querySelector('.modal-backdrop');
    expect(backdrop?.classList.contains('backdrop-blur-sm')).toBe(false);

    const ebookCard = root.querySelector('[data-testid="detail-ebook-card"]');
    const ebookActions = root.querySelector('[data-testid="detail-ebook-actions"]');
    const replaceBtn = root.querySelector('[data-testid="detail-replace-ebook-btn"]');
    const removeBtn = root.querySelector('[data-testid="detail-remove-ebook-btn"]');

    expect(ebookCard?.classList.contains('flex-col')).toBe(true);
    expect(ebookActions?.classList.contains('grid-cols-2')).toBe(true);
    expect(replaceBtn?.classList.contains('min-h-[44px]')).toBe(true);
    expect(removeBtn?.classList.contains('min-h-[44px]')).toBe(true);

    expect(root.querySelector('[data-testid="detail-annotations-placeholder"]')).not.toBeNull();
  });

  it('should sort reading logs descending by ISO date and createdAt tie-breaker', () => {
    const readingLogService = TestBed.inject(ReadingLogService) as unknown as {
      readingLogs: { set: (val: ReadingLog[]) => void };
    };
    readingLogService.readingLogs.set([
      {
        id: 'log-older-same-day',
        bookId: 'detail-1',
        date: '2026-01-10',
        pagesRead: 15,
        timeSpentMinutes: 20,
        createdAt: '2026-01-10T08:00:00.000Z',
      },
      {
        id: 'log-newer-same-day',
        bookId: 'detail-1',
        date: '2026-01-10',
        pagesRead: 25,
        timeSpentMinutes: 30,
        createdAt: '2026-01-10T21:00:00.000Z',
      },
    ]);

    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const sessionItems = Array.from(root.querySelectorAll('#reading-sessions-list > div'));
    expect(sessionItems.length).toBe(2);
    expect(sessionItems[0]?.textContent).toContain('25');
    expect(sessionItems[1]?.textContent).toContain('15');
  });

  it('should render discarded banner with reason and reconsider book to pending on click', async () => {
    const booksService = TestBed.inject(BooksService) as unknown as {
      books: { set: (val: Book[]) => void };
      update: ReturnType<typeof vi.fn>;
    };
    const discardedBook: Book = {
      ...sampleBook,
      id: 'discarded-1',
      status: 'discarded',
      discardReason: 'No me interesa continuar la saga',
    };
    booksService.books.set([discardedBook]);

    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', discardedBook.id);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const banner = root.querySelector('[data-testid="detail-discarded-banner"]');
    expect(banner).not.toBeNull();
    expect(banner?.textContent).toContain('No me interesa continuar la saga');

    const reconsiderBtn = root.querySelector(
      '[data-testid="detail-reconsider-btn"]'
    ) as HTMLButtonElement | null;
    expect(reconsiderBtn).not.toBeNull();
    reconsiderBtn?.click();
    await fixture.whenStable();

    expect(booksService.update).toHaveBeenCalledWith(
      'discarded-1',
      expect.objectContaining({
        status: 'pending',
        discardReason: undefined,
      })
    );
  });

  it('shows Start Reread button for completed books and renders read-count pill and history section', async () => {
    const booksService = TestBed.inject(BooksService) as unknown as {
      books: ReturnType<typeof signal<Book[]>>;
      startReread: ReturnType<typeof vi.fn>;
    };
    const completedWithHistory: Book = {
      ...sampleBook,
      id: 'completed-reread-1',
      status: 'completed',
      currentPage: 250,
      endDate: '2026-02-10',
      readHistory: [
        {
          id: 'rh-prev',
          startDate: '2024-01-01',
          finishDate: '2024-01-15',
          rating: 9,
          notes: 'Great first read',
        },
      ],
    };
    booksService.books.set([completedWithHistory]);

    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', completedWithHistory.id);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const readCountPill = root.querySelector('[data-testid="detail-read-count-pill"]');
    expect(readCountPill?.textContent).toContain('2×');

    const rereadBtn = root.querySelector(
      '[data-testid="detail-start-reread-btn"]'
    ) as HTMLButtonElement | null;
    expect(rereadBtn).not.toBeNull();
    rereadBtn?.click();
    await fixture.whenStable();
    expect(booksService.startReread).toHaveBeenCalledWith('completed-reread-1');

    const historyToggle = root.querySelector(
      '[data-testid="detail-read-history-toggle"]'
    ) as HTMLButtonElement | null;
    expect(historyToggle).not.toBeNull();
    historyToggle?.click();
    fixture.detectChanges();

    expect(root.querySelector('[data-testid="detail-read-history-list"]')).not.toBeNull();
    expect(
      root.querySelector('[data-testid="detail-read-history-item-rh-prev"]')?.textContent
    ).toContain('Great first read');
  });

  it('should render custom shelves pills, active loan banner, and 1-click mark as returned', async () => {
    const booksService = TestBed.inject(BooksService) as unknown as {
      books: ReturnType<typeof signal<Book[]>>;
      markBookReturned: ReturnType<typeof vi.fn>;
    };
    const lentBook: Book = {
      ...sampleBook,
      id: 'lent-book-1',
      shelves: ['Favoritos', 'Firmados'],
      loan: {
        borrower: 'Alex',
        lentDate: '2026-11-10',
        notes: 'Hardcover',
      },
    };
    booksService.books.set([lentBook]);

    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', lentBook.id);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const shelvesList = root.querySelector('[data-testid="detail-shelves-list"]');
    expect(shelvesList?.textContent).toContain('Favoritos');
    expect(shelvesList?.textContent).toContain('Firmados');

    const loanBanner = root.querySelector('[data-testid="detail-loan-banner"]');
    expect(loanBanner?.textContent).toContain('Alex');
    expect(loanBanner?.textContent).toContain('Hardcover');

    const returnBtn = root.querySelector(
      '[data-testid="detail-mark-returned-btn"]'
    ) as HTMLButtonElement | null;
    expect(returnBtn).not.toBeNull();
    expect(root.querySelector('[data-testid="detail-lend-book-btn"]')).toBeNull();
    returnBtn?.click();
    await fixture.whenStable();
    expect(booksService.markBookReturned).toHaveBeenCalledWith('lent-book-1');
  });

  it('should render lend trigger inside secondary CTA row when unlent and open lend form on click', () => {
    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const secondaryRow = root.querySelector('[data-testid="detail-secondary-actions"]');
    const lendBtn = secondaryRow?.querySelector(
      '[data-testid="detail-lend-book-btn"]'
    ) as HTMLButtonElement | null;

    expect(lendBtn).not.toBeNull();
    expect(root.querySelector('[data-testid="detail-lend-form"]')).toBeNull();

    lendBtn?.click();
    fixture.detectChanges();

    expect(root.querySelector('[data-testid="detail-lend-form"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="detail-lend-book-btn"]')).toBeNull();
  });

  it('should render wide 2-column desktop side-drawer layout and mobile cover-side identity hero', () => {
    const appPreferences = TestBed.inject(AppPreferencesService);
    appPreferences.updatePreferences({ modalDrawerSide: 'right' });

    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const backdrop = root.querySelector('.sheet-backdrop');
    expect(backdrop).not.toBeNull();
    expect(backdrop?.getAttribute('role')).toBe('dialog');
    expect(backdrop?.getAttribute('aria-modal')).toBe('true');

    const panel = root.querySelector('.modal-panel');
    expect(panel?.getAttribute('data-drawer-side')).toBe('right');
    expect(panel?.classList.contains('sheet-drawer-right')).toBe(true);
    expect(panel?.classList.contains('max-h-[94dvh]')).toBe(true);
    expect(panel?.classList.contains('md:h-dvh')).toBe(true);
    expect(panel?.classList.contains('md:max-w-4xl')).toBe(true);
    expect(panel?.classList.contains('lg:max-w-5xl')).toBe(true);
    expect(panel?.classList.contains('xl:max-w-6xl')).toBe(true);

    appPreferences.updatePreferences({ modalDrawerSide: 'left' });
    fixture.detectChanges();
    expect(panel?.getAttribute('data-drawer-side')).toBe('left');
    expect(panel?.classList.contains('sheet-drawer-left')).toBe(true);

    const scrollArea = root.querySelector('.modal-scroll-area');
    expect(scrollArea?.classList.contains('lg:grid')).toBe(true);
    expect(scrollArea?.classList.contains('lg:grid-cols-[350px_minmax(0,1fr)]')).toBe(true);
    expect(scrollArea?.classList.contains('xl:grid-cols-[390px_minmax(0,1fr)]')).toBe(true);

    const rail = root.querySelector('aside.book-tint-hero');
    expect(rail).not.toBeNull();
    expect(rail?.classList.contains('lg:border-r')).toBe(true);

    const mobileTitle = root.querySelector('#detail-modal-title-mobile');
    const desktopTitle = root.querySelector('#detail-modal-title');
    expect(mobileTitle?.textContent?.trim()).toBe('Solaris');
    expect(desktopTitle?.textContent?.trim()).toBe('Solaris');
  });

  it('should render extended metadata fields when populated and hide them cleanly when absent', () => {
    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="detail-asin"]')).toBeNull();
    expect(root.querySelector('[data-testid="detail-language"]')).toBeNull();
    expect(root.querySelector('[data-testid="detail-translators"]')).toBeNull();
    expect(root.querySelector('[data-testid="detail-literary-category"]')).toBeNull();
    expect(root.querySelector('[data-testid="detail-ownership-status"]')).toBeNull();
    expect(root.querySelector('[data-testid="detail-purchase-info"]')).toBeNull();

    const booksService = TestBed.inject(BooksService) as unknown as {
      books: ReturnType<typeof signal<Book[]>>;
    };
    booksService.books.set([
      {
        ...sampleBook,
        asin: 'B00YBA7PGW',
        language: 'English',
        translators: ['Ana Pérez', 'Luis Gómez'],
        literaryCategory: 'fiction',
        ownershipStatus: 'owned',
        purchasePrice: 18.5,
        purchaseCurrency: 'EUR',
        purchaseDate: '2026-03-10',
      },
    ]);
    fixture.detectChanges();

    expect(root.querySelector('[data-testid="detail-asin"]')?.textContent).toContain('B00YBA7PGW');
    expect(root.querySelector('[data-testid="detail-language"]')?.textContent).toContain('English');
    expect(root.querySelector('[data-testid="detail-translators"]')?.textContent).toContain(
      'Ana Pérez, Luis Gómez'
    );
    expect(root.querySelector('[data-testid="detail-literary-category"]')?.textContent).toContain(
      'Ficción'
    );
    expect(root.querySelector('[data-testid="detail-ownership-status"]')?.textContent).toContain(
      'Propio'
    );
    const purchaseInfo = root.querySelector('[data-testid="detail-purchase-info"]')?.textContent;
    expect(purchaseInfo).toContain('18,50');
    expect(purchaseInfo).toContain('€');
  });

  it('should render direct saga shortcuts when book belongs to a series and navigate to /series', () => {
    const booksService = TestBed.inject(BooksService) as unknown as {
      books: ReturnType<typeof signal<Book[]>>;
    };
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);
    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="detail-series-link"]')).toBeNull();
    expect(root.querySelector('[data-testid="detail-series-link-mobile"]')).toBeNull();

    booksService.books.set([
      {
        ...sampleBook,
        series: {
          id: 'dune-chronicles',
          name: 'Dune Chronicles',
          volumeNumber: 1,
        },
      },
    ]);
    fixture.detectChanges();

    const desktopLink = root.querySelector<HTMLButtonElement>('[data-testid="detail-series-link"]');
    const mobileLink = root.querySelector<HTMLButtonElement>(
      '[data-testid="detail-series-link-mobile"]'
    );
    expect(desktopLink).not.toBeNull();
    expect(mobileLink).not.toBeNull();
    expect(desktopLink?.textContent).toContain('Dune Chronicles');
    expect(desktopLink?.textContent).toContain('1');
    expect(desktopLink?.getAttribute('aria-label')).toContain('Dune Chronicles');

    desktopLink?.click();
    expect(closedSpy).toHaveBeenCalledTimes(1);
    expect(navigateSpy).toHaveBeenCalledWith(['/series'], {
      queryParams: { saga: 'Dune Chronicles' },
    });

    mobileLink?.click();
    expect(closedSpy).toHaveBeenCalledTimes(2);
    expect(navigateSpy).toHaveBeenLastCalledWith(['/series'], {
      queryParams: { saga: 'Dune Chronicles' },
    });
  });

  it('should hide saga shortcuts when series name is whitespace only', () => {
    const booksService = TestBed.inject(BooksService) as unknown as {
      books: ReturnType<typeof signal<Book[]>>;
    };
    booksService.books.set([
      {
        ...sampleBook,
        series: {
          id: 'blank-series',
          name: '   ',
          volumeNumber: 2,
        },
      },
    ]);

    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="detail-series-link"]')).toBeNull();
    expect(root.querySelector('[data-testid="detail-series-link-mobile"]')).toBeNull();
  });

  it('should render audiobook attachment section with summary and actions when attached', () => {
    const booksService = TestBed.inject(BooksService) as unknown as {
      books: ReturnType<typeof signal<Book[]>>;
    };
    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="detail-audiobook-section"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="detail-attach-audiobook-btn"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="detail-audiobook-card"]')).toBeNull();

    booksService.books.set([
      {
        ...sampleBook,
        audiobook: {
          format: 'm4b',
          totalDurationSeconds: 7320,
          totalSizeBytes: 120 * 1024 * 1024,
          trackCount: 1,
          narrator: 'Scott Brick',
          uploadedAt: '2026-12-01T00:00:00.000Z',
        },
      },
    ]);
    fixture.detectChanges();

    const card = root.querySelector('[data-testid="detail-audiobook-card"]');
    expect(card?.textContent).toContain('m4b');
    expect(card?.textContent).toContain('Scott Brick');
    expect(card?.textContent).toContain('2:02:00');
    expect(root.querySelector('[data-testid="detail-listen-audiobook-cta"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="detail-replace-audiobook-btn"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="detail-remove-audiobook-btn"]')).not.toBeNull();

    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);

    (
      root.querySelector('[data-testid="detail-listen-audiobook-cta"]') as HTMLButtonElement
    ).click();
    expect(closedSpy).toHaveBeenCalledTimes(1);
    expect(navSpy).toHaveBeenCalledWith(['/listen', sampleBook.id]);
  });

  it('offers non-destructive audiobook-to-book sync without creating reading logs', async () => {
    const booksService = TestBed.inject(BooksService) as unknown as {
      books: ReturnType<typeof signal<Book[]>>;
      update: ReturnType<typeof vi.fn>;
    };
    const logService = TestBed.inject(ReadingLogService);
    const logsBefore = logService.readingLogs().length;
    booksService.update.mockClear();

    booksService.books.set([
      {
        ...sampleBook,
        totalPages: 400,
        currentPage: 40,
        audiobook: {
          format: 'm4b',
          totalDurationSeconds: 1000,
          totalSizeBytes: 50 * 1024 * 1024,
          trackCount: 1,
          uploadedAt: '2026-12-01T00:00:00.000Z',
          positionSeconds: 500,
          progressFraction: 0.5,
        },
        ebook: {
          format: 'epub',
          fileName: 'dune.epub',
          sizeBytes: 2048,
          uploadedAt: '2026-12-01T00:00:00.000Z',
          progressFraction: 0.1,
          lastCfi: 'epubcfi(/6/2)',
        },
      },
    ]);

    const fixture = TestBed.createComponent(BookDetailModalComponent);
    fixture.componentRef.setInput('bookId', sampleBook.id);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const banner = root.querySelector('[data-testid="detail-hybrid-sync-banner"]');
    expect(banner).not.toBeNull();
    expect(banner?.textContent).toContain('50%');
    expect(banner?.textContent).toContain('200');

    (
      root.querySelector('[data-testid="detail-hybrid-sync-apply-btn"]') as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    expect(booksService.update).toHaveBeenCalledWith(
      sampleBook.id,
      expect.objectContaining({
        currentPage: 200,
        ebook: expect.objectContaining({
          progressFraction: 0.5,
        }),
      }),
      { skipUndo: false }
    );
    expect(logService.readingLogs().length).toBe(logsBefore);

    (
      root.querySelector('[data-testid="detail-hybrid-sync-dismiss-btn"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="detail-hybrid-sync-banner"]')).toBeNull();
  });
});
