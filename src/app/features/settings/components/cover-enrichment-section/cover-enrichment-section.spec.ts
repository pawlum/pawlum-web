import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { UiStateService } from '../../../../core/services/ui-state.service';
import { BookMetadataCandidate } from '../../../books/models/book-metadata.model';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { CoverEnrichmentState, MissingCoverSummary } from '../../models/cover-enrichment.model';
import { CoverEnrichmentService } from '../../services/cover-enrichment.service';
import { CoverEnrichmentSectionComponent } from './cover-enrichment-section';

function makeBook(id: string, title: string, author: string, isbn?: string): Book {
  return {
    id,
    title,
    author,
    isbn,
    publisher: 'Minotauro',
    publicationYear: 1954,
    status: 'pending',
    totalPages: 400,
    currentPage: 0,
    format: 'physical',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeCandidate(id: string, title: string): BookMetadataCandidate {
  return {
    id,
    source: 'openlibrary',
    title,
    author: 'J.R.R. Tolkien',
    coverUrl: `https://covers.openlibrary.org/b/id/${id}-M.jpg`,
  };
}

describe('CoverEnrichmentSectionComponent', () => {
  let fixture: ComponentFixture<CoverEnrichmentSectionComponent>;
  let i18n: I18nService;

  let booksSignal: ReturnType<typeof signal<Book[]>>;
  let summarySignal: ReturnType<typeof signal<MissingCoverSummary>>;
  let stateSignal: ReturnType<typeof signal<CoverEnrichmentState>>;
  let assistantActiveSignal: ReturnType<typeof signal<boolean>>;
  let assistantQueueSignal: ReturnType<typeof signal<Book[]>>;
  let assistantCurrentIndexSignal: ReturnType<typeof signal<number>>;
  let assistantCurrentBookSignal: ReturnType<typeof signal<Book | null>>;
  let assistantCandidatesSignal: ReturnType<typeof signal<BookMetadataCandidate[]>>;
  let assistantNotFoundBooksSignal: ReturnType<typeof signal<Book[]>>;
  let assistantLoadingSignal: ReturnType<typeof signal<boolean>>;

  let mockService: {
    missingCoverSummary: ReturnType<typeof signal<MissingCoverSummary>>;
    state: ReturnType<typeof signal<CoverEnrichmentState>>;
    assistantActive: ReturnType<typeof signal<boolean>>;
    assistantQueue: ReturnType<typeof signal<Book[]>>;
    assistantCurrentIndex: ReturnType<typeof signal<number>>;
    assistantCurrentBook: ReturnType<typeof signal<Book | null>>;
    assistantCandidates: ReturnType<typeof signal<BookMetadataCandidate[]>>;
    assistantNotFoundBooks: ReturnType<typeof signal<Book[]>>;
    assistantLoading: ReturnType<typeof signal<boolean>>;
    runIntegralEnrichment: ReturnType<typeof vi.fn>;
    runStrictIsbnEnrichment: ReturnType<typeof vi.fn>;
    runStrictTitleAuthorEnrichment: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
    resume: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
    startVisualAssistant: ReturnType<typeof vi.fn>;
    selectAssistantCover: ReturnType<typeof vi.fn>;
    skipAssistantBook: ReturnType<typeof vi.fn>;
    closeVisualAssistant: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    const isbnBook = makeBook('b-1', 'Dune', 'Frank Herbert', '9780441172719');
    const noIsbnBook = makeBook('b-2', 'El Hobbit', 'J.R.R. Tolkien');

    summarySignal = signal<MissingCoverSummary>({
      totalMissing: 2,
      withValidIsbnCount: 1,
      withoutValidIsbnCount: 1,
      booksWithIsbn: [isbnBook],
      booksWithoutIsbn: [noIsbnBook],
      totalIncomplete: 2,
      missingCoverCount: 2,
      missingPagesCount: 0,
      missingYearCount: 2,
      missingPublisherCount: 2,
      missingIsbnCount: 1,
      missingSynopsisCount: 2,
      missingGenreCount: 2,
      incompleteBooks: [isbnBook, noIsbnBook],
    });

    stateSignal = signal<CoverEnrichmentState>({
      status: 'idle',
      mode: null,
      processedCount: 0,
      totalCount: 0,
      downloadedCount: 0,
      metadataUpdatedCount: 0,
      updatedItems: [],
      skippedItems: [],
    });

    assistantActiveSignal = signal<boolean>(false);
    assistantQueueSignal = signal<Book[]>([]);
    assistantCurrentIndexSignal = signal<number>(0);
    assistantCurrentBookSignal = signal<Book | null>(null);
    assistantCandidatesSignal = signal<BookMetadataCandidate[]>([]);
    assistantNotFoundBooksSignal = signal<Book[]>([]);
    assistantLoadingSignal = signal<boolean>(false);

    mockService = {
      missingCoverSummary: summarySignal,
      state: stateSignal,
      assistantActive: assistantActiveSignal,
      assistantQueue: assistantQueueSignal,
      assistantCurrentIndex: assistantCurrentIndexSignal,
      assistantCurrentBook: assistantCurrentBookSignal,
      assistantCandidates: assistantCandidatesSignal,
      assistantNotFoundBooks: assistantNotFoundBooksSignal,
      assistantLoading: assistantLoadingSignal,
      runIntegralEnrichment: vi.fn().mockResolvedValue(undefined),
      runStrictIsbnEnrichment: vi.fn().mockResolvedValue(undefined),
      runStrictTitleAuthorEnrichment: vi.fn().mockResolvedValue(undefined),
      pause: vi.fn(),
      resume: vi.fn(),
      cancel: vi.fn(),
      startVisualAssistant: vi.fn().mockResolvedValue(undefined),
      selectAssistantCover: vi.fn().mockResolvedValue(true),
      skipAssistantBook: vi.fn().mockResolvedValue(undefined),
      closeVisualAssistant: vi.fn(),
    };

    booksSignal = signal<Book[]>([isbnBook, noIsbnBook]);

    await TestBed.configureTestingModule({
      imports: [CoverEnrichmentSectionComponent],
      providers: [
        provideRouter([]),
        { provide: CoverEnrichmentService, useValue: mockService },
        {
          provide: BooksService,
          useValue: {
            books: booksSignal,
            updateMany: vi.fn().mockResolvedValue(true),
          },
        },
      ],
    }).compileComponents();

    i18n = TestBed.inject(I18nService);
    i18n.setLocale('es');

    fixture = TestBed.createComponent(CoverEnrichmentSectionComponent);
    fixture.detectChanges();
  });

  it('renders all-complete banner when no books are missing covers', () => {
    summarySignal.set({
      totalMissing: 0,
      withValidIsbnCount: 0,
      withoutValidIsbnCount: 0,
      booksWithIsbn: [],
      booksWithoutIsbn: [],
      totalIncomplete: 0,
      missingCoverCount: 0,
      missingPagesCount: 0,
      missingYearCount: 0,
      missingPublisherCount: 0,
      missingIsbnCount: 0,
      missingSynopsisCount: 0,
      missingGenreCount: 0,
      incompleteBooks: [],
    });
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="cover-enrichment-all-complete"]')
        ?.textContent
    ).toContain(i18n.t().settings.coverEnrichment.allCoversComplete);
    expect(
      fixture.nativeElement.querySelector('[data-testid="start-isbn-enrichment-btn"]')
    ).toBeNull();
  });

  it('renders KPI + metadata badges and triggers integral enrichment on click', () => {
    const withIsbnBadge = fixture.nativeElement.querySelector(
      '[data-testid="missing-with-isbn-badge"]'
    ) as HTMLElement;
    const withoutIsbnBadge = fixture.nativeElement.querySelector(
      '[data-testid="missing-without-isbn-badge"]'
    ) as HTMLElement;
    const missingYearBadge = fixture.nativeElement.querySelector(
      '[data-testid="missing-year-badge"]'
    ) as HTMLElement;
    const missingPublisherBadge = fixture.nativeElement.querySelector(
      '[data-testid="missing-publisher-badge"]'
    ) as HTMLElement;
    const startBtn = fixture.nativeElement.querySelector(
      '[data-testid="start-isbn-enrichment-btn"]'
    ) as HTMLButtonElement;

    expect(withIsbnBadge.textContent).toContain('1');
    expect(withoutIsbnBadge.textContent).toContain('1');
    expect(missingYearBadge.textContent).toContain('2');
    expect(missingPublisherBadge.textContent).toContain('2');
    expect(startBtn.disabled).toBe(false);

    startBtn.click();
    expect(mockService.runIntegralEnrichment).toHaveBeenCalledTimes(1);
  });

  it('keeps integral enrichment button enabled when withValidIsbnCount is 0 but totalIncomplete > 0, and disables when busy', () => {
    const noIsbnBook = makeBook('b-2', 'El Hobbit', 'J.R.R. Tolkien');
    summarySignal.set({
      totalMissing: 1,
      withValidIsbnCount: 0,
      withoutValidIsbnCount: 1,
      booksWithIsbn: [],
      booksWithoutIsbn: [noIsbnBook],
      totalIncomplete: 1,
      missingCoverCount: 1,
      missingPagesCount: 1,
      missingYearCount: 1,
      missingPublisherCount: 1,
      missingIsbnCount: 1,
      missingSynopsisCount: 1,
      missingGenreCount: 1,
      incompleteBooks: [noIsbnBook],
    });
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="missing-pages-badge"]')?.textContent
    ).toContain('1');
    const startBtn = fixture.nativeElement.querySelector(
      '[data-testid="start-isbn-enrichment-btn"]'
    ) as HTMLButtonElement;
    expect(startBtn.disabled).toBe(false);

    stateSignal.set({
      ...stateSignal(),
      status: 'running',
    });
    fixture.detectChanges();
    expect(startBtn.disabled).toBe(true);
  });

  it('renders candidate metadata badges in the visual assistant cards', () => {
    assistantActiveSignal.set(true);
    assistantCurrentBookSignal.set(makeBook('b-2', 'El Hobbit', 'J.R.R. Tolkien'));
    assistantCandidatesSignal.set([
      {
        id: 'cand-rich',
        source: 'googlebooks',
        title: 'El Hobbit',
        author: 'J.R.R. Tolkien',
        totalPages: 310,
        publicationYear: 1937,
        publisher: 'Minotauro',
        isbn: '9788445071403',
        coverUrl: 'https://example.com/hobbit.jpg',
      },
    ]);
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector(
      '[data-testid="visual-assistant-card"]'
    ) as HTMLElement;
    expect(card.textContent).toContain('Google Books');
    expect(card.textContent).toContain('310');
    expect(card.textContent).toContain('1937');
    expect(card.textContent).toContain('Minotauro');
    expect(card.textContent).toContain('9788445071403');
  });

  it('renders live progress bar and handles pause, resume, and cancel controls', () => {
    stateSignal.set({
      status: 'running',
      mode: 'isbn-strict',
      processedCount: 2,
      totalCount: 5,
      downloadedCount: 1,
      metadataUpdatedCount: 0,
      updatedItems: [],
      skippedItems: [],
    });
    fixture.detectChanges();

    const progressPanel = fixture.nativeElement.querySelector(
      '[data-testid="enrichment-progress-panel"]'
    ) as HTMLElement;
    expect(progressPanel.textContent).toContain('2 / 5');

    const pauseResumeBtn = fixture.nativeElement.querySelector(
      '[data-testid="enrichment-pause-resume-btn"]'
    ) as HTMLButtonElement;
    pauseResumeBtn.click();
    expect(mockService.pause).toHaveBeenCalledTimes(1);

    stateSignal.update((prev) => ({ ...prev, status: 'paused' }));
    fixture.detectChanges();
    pauseResumeBtn.click();
    expect(mockService.resume).toHaveBeenCalledTimes(1);

    const cancelBtn = fixture.nativeElement.querySelector(
      '[data-testid="enrichment-cancel-btn"]'
    ) as HTMLButtonElement;
    cancelBtn.click();
    expect(mockService.cancel).toHaveBeenCalledTimes(1);
  });

  it('gates strict title+author search behind warning confirmation', () => {
    expect(
      fixture.nativeElement.querySelector('[data-testid="strict-title-search-warning"]')
    ).toBeNull();

    const openWarningBtn = fixture.nativeElement.querySelector(
      '[data-testid="open-strict-title-search-btn"]'
    ) as HTMLButtonElement;
    openWarningBtn.click();
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="strict-title-search-warning"]')
    ).not.toBeNull();

    const confirmBtn = fixture.nativeElement.querySelector(
      '[data-testid="confirm-strict-title-search-btn"]'
    ) as HTMLButtonElement;
    confirmBtn.click();
    fixture.detectChanges();

    expect(mockService.runStrictTitleAuthorEnrichment).toHaveBeenCalledTimes(1);
    expect(
      fixture.nativeElement.querySelector('[data-testid="strict-title-search-warning"]')
    ).toBeNull();
  });

  it('renders visual assistant card with up to 3 lazy-loaded candidates and handles select/skip/close', () => {
    const startAssistantBtn = fixture.nativeElement.querySelector(
      '[data-testid="start-visual-assistant-btn"]'
    ) as HTMLButtonElement;
    startAssistantBtn.click();
    expect(mockService.startVisualAssistant).toHaveBeenCalledTimes(1);

    const book = makeBook('b-2', 'El Hobbit', 'J.R.R. Tolkien');
    const c1 = makeCandidate('101', 'El Hobbit');
    const c2 = makeCandidate('102', 'The Hobbit');
    const c3 = makeCandidate('103', 'Hobbit Illustrated');
    const c4 = makeCandidate('104', 'Extra Candidate');

    assistantActiveSignal.set(true);
    assistantQueueSignal.set([book]);
    assistantCurrentIndexSignal.set(0);
    assistantCurrentBookSignal.set(book);
    assistantCandidatesSignal.set([c1, c2, c3, c4]);
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector(
      '[data-testid="visual-assistant-card"]'
    ) as HTMLElement;
    expect(card.textContent).toContain('El Hobbit');
    expect(card.textContent).toContain('1 / 1');

    const images = card.querySelectorAll('img');
    expect(images.length).toBe(3);
    expect(images[0].getAttribute('loading')).toBe('lazy');
    expect(images[0].getAttribute('decoding')).toBe('async');

    const selectBtns = card.querySelectorAll('[data-testid="visual-assistant-select-btn"]');
    (selectBtns[0] as HTMLButtonElement).click();
    expect(mockService.selectAssistantCover).toHaveBeenCalledWith(c1);

    const skipBtn = card.querySelector(
      '[data-testid="visual-assistant-skip-btn"]'
    ) as HTMLButtonElement;
    skipBtn.click();
    expect(mockService.skipAssistantBook).toHaveBeenCalledTimes(1);

    const closeBtn = card.querySelector(
      '[data-testid="visual-assistant-close-btn"]'
    ) as HTMLButtonElement;
    closeBtn.click();
    expect(mockService.closeVisualAssistant).toHaveBeenCalledTimes(1);
  });

  it('renders empty state in visual assistant when no candidate covers are found', () => {
    const book = makeBook('b-2', 'Unknown Book', 'Unknown Author');
    assistantActiveSignal.set(true);
    assistantQueueSignal.set([book]);
    assistantCurrentIndexSignal.set(0);
    assistantCurrentBookSignal.set(book);
    assistantCandidatesSignal.set([]);
    assistantLoadingSignal.set(false);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="visual-assistant-empty"]')?.textContent
    ).toContain(i18n.t().settings.coverEnrichment.visualAssistantNoSuggestions);
  });

  it('renders compact not-found summary list when visual assistant finishes with zero-cover books', () => {
    const missingBook = makeBook('b-3', 'Libro Raro', 'Autor Desconocido');
    assistantActiveSignal.set(true);
    assistantCurrentBookSignal.set(null);
    assistantNotFoundBooksSignal.set([missingBook]);
    assistantLoadingSignal.set(false);
    fixture.detectChanges();

    const notFoundCard = fixture.nativeElement.querySelector(
      '[data-testid="visual-assistant-not-found-card"]'
    ) as HTMLElement;
    expect(notFoundCard).not.toBeNull();
    expect(notFoundCard.textContent).toContain(
      i18n.t().settings.coverEnrichment.visualAssistantNotFoundTitle
    );

    const notFoundList = fixture.nativeElement.querySelector(
      '[data-testid="visual-assistant-not-found-list"]'
    ) as HTMLElement;
    expect(notFoundList.textContent).toContain('Libro Raro');
    expect(notFoundList.textContent).toContain('Autor Desconocido');

    const notFoundLink = notFoundList.querySelector('a') as HTMLAnchorElement;
    expect(notFoundLink).not.toBeNull();
    expect(notFoundLink.getAttribute('href')).toBe('/books?bookId=b-3');

    const closeBtn = notFoundCard.querySelector(
      '[data-testid="visual-assistant-close-btn"]'
    ) as HTMLButtonElement;
    closeBtn.click();
    expect(mockService.closeVisualAssistant).toHaveBeenCalledTimes(1);
  });

  it('expands verification report showing skipped books, localized reason badges, and book links', () => {
    stateSignal.set({
      status: 'completed',
      mode: 'isbn-strict',
      processedCount: 2,
      totalCount: 2,
      downloadedCount: 1,
      metadataUpdatedCount: 0,
      updatedItems: [],
      skippedItems: [
        {
          bookId: 'b-9',
          title: 'Foundation',
          author: 'Isaac Asimov',
          isbn: '9780553293357',
          reason: 'no_cover_in_provider',
        },
      ],
    });
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="enrichment-skipped-report"]')
    ).toBeNull();

    const toggleBtn = fixture.nativeElement.querySelector(
      '[data-testid="toggle-enrichment-report-btn"]'
    ) as HTMLButtonElement;
    toggleBtn.click();
    fixture.detectChanges();

    const report = fixture.nativeElement.querySelector(
      '[data-testid="enrichment-skipped-report"]'
    ) as HTMLElement;
    expect(report).not.toBeNull();
    expect(report.textContent).toContain('Foundation');
    expect(report.textContent).toContain(i18n.t().settings.coverEnrichment.reasonNoCover);

    const skippedLink = report.querySelector('a') as HTMLAnchorElement;
    expect(skippedLink).not.toBeNull();
    expect(skippedLink.getAttribute('href')).toBe('/books?bookId=b-9');
    expect(skippedLink.getAttribute('aria-label')).toContain('Foundation');
  });

  it('expands verification report when updatedItems exist, showing field badges and /books?bookId links', () => {
    stateSignal.set({
      status: 'completed',
      mode: 'integral-auto',
      processedCount: 1,
      totalCount: 1,
      downloadedCount: 1,
      metadataUpdatedCount: 1,
      updatedItems: [
        {
          bookId: 'b-updated-1',
          title: 'Dune',
          author: 'Frank Herbert',
          isbn: '9780441172719',
          updatedFields: ['cover', 'totalPages', 'publisher'],
        },
      ],
      skippedItems: [],
    });
    fixture.detectChanges();

    const toggleBtn = fixture.nativeElement.querySelector(
      '[data-testid="toggle-enrichment-report-btn"]'
    ) as HTMLButtonElement;
    expect(toggleBtn).not.toBeNull();
    toggleBtn.click();
    fixture.detectChanges();

    const updatedReport = fixture.nativeElement.querySelector(
      '[data-testid="enrichment-updated-report"]'
    ) as HTMLElement;
    expect(updatedReport).not.toBeNull();
    expect(updatedReport.textContent).toContain('Dune');
    expect(updatedReport.textContent).toContain(
      i18n.t().settings.coverEnrichment.updatedFieldCover
    );
    expect(updatedReport.textContent).toContain(
      i18n.t().settings.coverEnrichment.updatedFieldPages
    );
    expect(updatedReport.textContent).toContain(
      i18n.t().settings.coverEnrichment.updatedFieldPublisher
    );

    const bookLink = updatedReport.querySelector('a') as HTMLAnchorElement;
    expect(bookLink).not.toBeNull();
    expect(bookLink.getAttribute('href')).toBe('/books?bookId=b-updated-1');
    expect(bookLink.getAttribute('aria-label')).toContain('Dune');
  });

  it('renders missing-fields audit chips and triggers targeted enrichment on click', async () => {
    const el = fixture.nativeElement as HTMLElement;
    const auditPanel = el.querySelector('[data-testid="missing-fields-audit-panel"]');
    expect(auditPanel).not.toBeNull();

    const synopsisBtn = el.querySelector(
      '[data-testid="audit-field-btn-synopsis"]'
    ) as HTMLButtonElement;
    expect(synopsisBtn).not.toBeNull();
    expect(synopsisBtn.textContent).toContain('2');
    expect(el.querySelector('[data-testid="audit-field-btn-totalPages"]')).toBeNull();

    synopsisBtn.click();
    await fixture.whenStable();

    expect(mockService.closeVisualAssistant).toHaveBeenCalledTimes(1);
    expect(mockService.runIntegralEnrichment).toHaveBeenCalledWith({
      targetFields: ['synopsis'],
    });
  });

  it('shows legacy notes helper banner only when candidates exist and opens the deferred modal', async () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="legacy-notes-helper-banner"]')).toBeNull();

    booksSignal.set([
      {
        ...makeBook('b-legacy', 'Legacy Book', 'Author'),
        notes: 'Old synopsis stored in notes.',
        synopsis: undefined,
      },
    ]);
    fixture.detectChanges();

    const banner = el.querySelector('[data-testid="legacy-notes-helper-banner"]');
    expect(banner).not.toBeNull();

    const openBtn = el.querySelector(
      '[data-testid="open-legacy-notes-modal-btn"]'
    ) as HTMLButtonElement;
    openBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="legacy-notes-migration-modal"]')).not.toBeNull();
  });

  it('renders metadata auto-sync selector and updates AppPreferencesService on change', () => {
    const el = fixture.nativeElement as HTMLElement;
    const select = el.querySelector(
      '[data-testid="metadata-auto-sync-frequency-select"]'
    ) as HTMLButtonElement;
    expect(select).not.toBeNull();
    expect(select.getAttribute('data-value')).toBe('off');

    const lastRunEl = el.querySelector('[data-testid="metadata-auto-sync-last-run"]');
    expect(lastRunEl?.textContent).toContain('Aún no se ha ejecutado');

    select.click();
    fixture.detectChanges();
    const weeklyOpt = el.querySelector(
      '#metadata-auto-sync-frequency-listbox [role="option"][data-value="weekly"]'
    ) as HTMLButtonElement;
    weeklyOpt.click();
    fixture.detectChanges();

    const prefs = TestBed.inject(AppPreferencesService);
    expect(prefs.metadataAutoSyncFrequency()).toBe('weekly');
  });

  it('shows a translated toast when selectAssistantCover fails to apply a cover', async () => {
    const uiState = TestBed.inject(UiStateService);
    const toastSpy = vi.spyOn(uiState, 'showToast');
    mockService.selectAssistantCover.mockResolvedValue(false);

    await fixture.componentInstance.selectAssistantCover(makeCandidate('c-fail', 'Dune'));

    expect(toastSpy).toHaveBeenCalledWith(
      i18n.t().settings.coverEnrichment.visualAssistantApplyError
    );
  });
});
