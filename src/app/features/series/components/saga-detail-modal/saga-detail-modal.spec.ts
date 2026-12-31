import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialogService } from '../../../../core/services/confirm-dialog.service';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { CoverBlobService } from '../../../../core/services/cover-blob.service';
import { CoverColorService } from '../../../../core/services/cover-color.service';
import { ThemePackId, ThemeService } from '../../../../core/services/theme.service';
import { UiStateService } from '../../../../core/services/ui-state.service';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { SagaAggregation } from '@domain/series/models/series.model';
import { SeriesService } from '@domain/series/services/series.service';
import { SeriesMetadataLookupService } from '../../services/series-metadata-lookup.service';
import { SagaDetailModalComponent } from './saga-detail-modal';
import { filterLinkableBooks, getMetadataVolumeUpdates } from './saga-detail-modal.utils';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: overrides.id ?? 'b1',
    title: overrides.title ?? 'El imperio final',
    author: overrides.author ?? 'Brandon Sanderson',
    status: overrides.status ?? 'reading',
    totalPages: overrides.totalPages ?? 600,
    currentPage: overrides.currentPage ?? 150,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

function makeSaga(overrides: Partial<SagaAggregation> = {}): SagaAggregation {
  const book1 = makeBook({
    id: 'b1',
    title: 'El imperio final',
    rating: 9,
    series: { id: 's1', name: 'Nacidos de la bruma', volumeNumber: 1 },
  });
  const book3 = makeBook({
    id: 'b3',
    title: 'El héroe de las eras',
    status: 'pending',
    currentPage: 0,
    series: { id: 's1', name: 'Nacidos de la bruma', volumeNumber: 3 },
  });

  return {
    id: 's1',
    normalizedKey: 'nacidos de la bruma',
    name: 'Nacidos de la bruma',
    authors: ['Brandon Sanderson'],
    books: [book1, book3],
    timelineSlots: [
      { volumeNumber: 1, kind: 'owned', book: book1 },
      { volumeNumber: 2, kind: 'missing' },
      { volumeNumber: 3, kind: 'owned', book: book3 },
    ],
    metadata: {
      id: 's1',
      normalizedKey: 'nacidos de la bruma',
      name: 'Nacidos de la bruma',
      expectedVolumes: 3,
      publicationStatus: 'completed',
      notes: 'Trilogía original',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
    ownedCount: 2,
    expectedVolumes: 3,
    totalTargetVolumes: 3,
    completedCount: 0,
    readingCount: 1,
    pendingCount: 1,
    abandonedCount: 0,
    discardedCount: 0,
    isDropped: false,
    missingVolumes: [2],
    totalPages: 1200,
    readPages: 150,
    progressPercent: 13,
    averageRating: 4.5,
    totalReadingMinutes: 90,
    nextBookToRead: book1,
    statusCategory: 'reading',
    bentoScale: 'medium',
    lastActivityAt: '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

describe('SagaDetailModalComponent', () => {
  let fixture: ComponentFixture<SagaDetailModalComponent>;
  let component: SagaDetailModalComponent;

  const booksSig = signal<Book[]>([]);
  const offlineModeSig = signal<boolean>(false);
  const adaptiveCoverTintSig = signal<boolean>(true);
  const modalDrawerSideSig = signal<'auto' | 'left' | 'right'>('auto');
  const themePackSig = signal<ThemePackId>('feline');
  const isCreateModalOpenSig = signal<boolean>(false);

  const mockUiState = {
    acquireScrollLock: vi.fn(),
    releaseScrollLock: vi.fn(),
    showToast: vi.fn(),
    openAuthorModal: vi.fn(),
    isCreateModalOpen: isCreateModalOpenSig.asReadonly(),
  };

  const mockSeriesService = {
    upsertSeriesMetadata: vi.fn().mockResolvedValue(undefined),
    linkBooksToSeries: vi.fn().mockResolvedValue(undefined),
    unlinkBookFromSeries: vi.fn().mockResolvedValue(undefined),
    updateBookVolumeNumber: vi.fn().mockResolvedValue(undefined),
  };

  const mockBooksService = {
    books: booksSig.asReadonly(),
    updateMany: vi.fn().mockResolvedValue(true),
  };

  const mockCoverColorService = {
    getTint: vi.fn(() => 'rgb(120, 80, 60)'),
    getFallbackTint: vi.fn(() => 'rgb(90, 90, 120)'),
  };

  const mockCoverBlobService = {
    retainCover: vi.fn(),
    releaseCover: vi.fn(),
    getResolvedCover: vi.fn((url?: string) => url ?? ''),
  };

  const mockSeriesLookupService = {
    lookupSeries: vi.fn().mockResolvedValue({
      status: 'success',
      candidates: [
        {
          id: 'wikidata:Q1',
          source: 'wikidata',
          title: 'Nacidos de la bruma',
          authors: ['Brandon Sanderson'],
          description: 'Sinopsis editorial externa de la saga.',
          expectedVolumes: 7,
          publicationStatus: 'ongoing',
          volumes: [{ title: 'El imperio final', volumeNumber: 1 }],
          matchScore: 140,
        },
      ],
    }),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    offlineModeSig.set(false);
    adaptiveCoverTintSig.set(true);
    modalDrawerSideSig.set('auto');
    themePackSig.set('feline');
    booksSig.set([
      makeBook({
        id: 'b1',
        title: 'El imperio final',
        coverUrl: 'idb-cover://b1',
        series: { id: 's1', name: 'Nacidos de la bruma', volumeNumber: 1 },
      }),
      makeBook({
        id: 'standalone-1',
        title: 'Elantris',
        author: 'Brandon Sanderson',
      }),
      makeBook({
        id: 'other-series',
        title: 'El camino de los reyes',
        series: { id: 's2', name: 'El archivo de las tormentas', volumeNumber: 1 },
      }),
    ]);

    await TestBed.configureTestingModule({
      imports: [SagaDetailModalComponent],
      providers: [
        { provide: UiStateService, useValue: mockUiState },
        { provide: SeriesService, useValue: mockSeriesService },
        { provide: BooksService, useValue: mockBooksService },
        { provide: SeriesMetadataLookupService, useValue: mockSeriesLookupService },
        { provide: CoverColorService, useValue: mockCoverColorService },
        { provide: CoverBlobService, useValue: mockCoverBlobService },
        {
          provide: ThemeService,
          useValue: { themePack: themePackSig.asReadonly() },
        },
        {
          provide: AppPreferencesService,
          useValue: {
            offlineMode: offlineModeSig.asReadonly(),
            adaptiveCoverTint: adaptiveCoverTintSig.asReadonly(),
            modalDrawerSide: modalDrawerSideSig.asReadonly(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SagaDetailModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('saga', makeSaga());
    fixture.detectChanges();
  });

  it('acquires scroll lock on init and releases on destroy', () => {
    expect(mockUiState.acquireScrollLock).toHaveBeenCalledTimes(1);
    fixture.destroy();
    expect(mockUiState.releaseScrollLock).toHaveBeenCalledTimes(1);
  });

  it('emits closed on Escape key and backdrop click, but not on inner panel click', () => {
    vi.useFakeTimers();
    const closedSpy = vi.fn();
    component.closed.subscribe(closedSpy);

    const panel = fixture.nativeElement.querySelector('.modal-panel') as HTMLElement;
    panel.click();
    expect(closedSpy).not.toHaveBeenCalled();

    const backdrop = fixture.nativeElement.querySelector('.modal-backdrop') as HTMLElement;
    backdrop.click();
    fixture.detectChanges();
    expect(backdrop.classList.contains('sheet-backdrop--closing')).toBe(true);
    expect(closedSpy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(180);
    expect(closedSpy).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    vi.advanceTimersByTime(180);
    expect(closedSpy).toHaveBeenCalledTimes(2);
  });

  it('renders max-w-5xl editorial hero, fanned covers, KPI strip, segmented progress, and hero continue CTA', () => {
    const root = fixture.nativeElement as HTMLElement;
    const shell = root.querySelector('[class*="lg:max-w-5xl"]');
    expect(shell).toBeTruthy();

    const hero = root.querySelector('[data-testid="saga-detail-hero"]') as HTMLElement;
    expect(hero).toBeTruthy();
    expect(hero.getAttribute('data-book-tint-active')).toBe('true');

    const text = root.textContent as string;
    expect(text).toContain('Nacidos de la bruma');
    expect(text).toContain('Brandon Sanderson');
    expect(text).toContain('150');
    expect(text).toContain('1200');
    expect(text).toContain('1.5h');
    expect(text).toContain('4.5');
    expect(text).toContain('El imperio final');
    expect(text).toContain('El héroe de las eras');
    expect(text).toContain('+ Añadir Vol. 2');
    expect(text).toContain('9/10');
    expect(text).not.toContain('Ver ficha del libro');

    expect(root.querySelector('[data-testid="saga-segmented-progress"]')).toBeTruthy();

    const continueSpy = vi.fn();
    component.continueBook.subscribe(continueSpy);
    const heroCta = root.querySelector(
      '[data-testid="saga-hero-continue-cta"]'
    ) as HTMLButtonElement;
    expect(heroCta).toBeTruthy();
    expect(heroCta.textContent).toContain('Continuar saga · Vol. 1 · 25%');
    heroCta.click();
    expect(continueSpy).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1' }));
  });

  it('respects adaptiveCoverTint setting on the hero stage', () => {
    adaptiveCoverTintSig.set(false);
    fixture.detectChanges();

    const hero = fixture.nativeElement.querySelector(
      '[data-testid="saga-detail-hero"]'
    ) as HTMLElement;
    expect(hero.getAttribute('data-book-tint-active')).toBeNull();
  });

  it('renders feline motifs only under the feline theme pack', () => {
    const completedBook = makeBook({
      id: 'b-done',
      title: 'El pozo de la ascensión',
      status: 'completed',
      currentPage: 500,
      totalPages: 500,
      series: { id: 's1', name: 'Nacidos de la bruma', volumeNumber: 2 },
    });

    fixture.componentRef.setInput(
      'saga',
      makeSaga({
        books: [completedBook],
        timelineSlots: [{ volumeNumber: 2, kind: 'owned', book: completedBook }],
        ownedCount: 1,
        completedCount: 1,
        readingCount: 0,
        pendingCount: 0,
        missingVolumes: [],
        progressPercent: 100,
        nextBookToRead: null,
      })
    );
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="feline-hero-ears"]')).toBeTruthy();
    expect(
      root
        .querySelector('[data-testid="saga-detail-shelf-ledge"]')
        ?.getAttribute('data-shelf-style')
    ).toBe('feline');
    expect(root.querySelector('[data-testid="saga-yarn-ball-indicator"]')).toBeTruthy();
    expect(root.querySelector('[data-testid="saga-detail-feline-paw"]')).toBeTruthy();
    expect(root.querySelector('[data-testid="saga-volume-feline-paw"]')).toBeTruthy();

    themePackSig.set('editorial');
    fixture.detectChanges();

    expect(root.querySelector('[data-testid="feline-hero-ears"]')).toBeNull();
    expect(
      root
        .querySelector('[data-testid="saga-detail-shelf-ledge"]')
        ?.getAttribute('data-shelf-style')
    ).toBe('clean');
    expect(root.querySelector('[data-testid="saga-yarn-ball-indicator"]')).toBeNull();
    expect(root.querySelector('[data-testid="saga-detail-feline-paw"]')).toBeNull();
    expect(root.querySelector('[data-testid="saga-volume-feline-paw"]')).toBeNull();
  });

  it('saves updated saga metadata via SeriesService.upsertSeriesMetadata', async () => {
    const editToggle = fixture.nativeElement.querySelector(
      '[data-testid="saga-metadata-toggle-btn"]'
    ) as HTMLButtonElement;
    editToggle.click();
    fixture.detectChanges();

    const nameInput = fixture.nativeElement.querySelector('#saga-edit-name') as HTMLInputElement;
    nameInput.value = 'Mistborn Era 1';
    nameInput.dispatchEvent(new Event('input'));

    const expectedInput = fixture.nativeElement.querySelector(
      '#saga-edit-expected'
    ) as HTMLInputElement;
    expectedInput.value = '4';
    expectedInput.dispatchEvent(new Event('input'));

    const statusSelect = fixture.nativeElement.querySelector(
      '#saga-edit-status'
    ) as HTMLButtonElement;
    statusSelect.click();
    fixture.detectChanges();
    const ongoingOpt = fixture.nativeElement.querySelector(
      '#saga-edit-status-listbox [role="option"][data-value="ongoing"]'
    ) as HTMLButtonElement;
    ongoingOpt.click();
    fixture.detectChanges();

    const notesInput = fixture.nativeElement.querySelector(
      '#saga-edit-notes'
    ) as HTMLTextAreaElement;
    notesInput.value = 'Lectura recomendada';
    notesInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const saveBtn = Array.from(fixture.nativeElement.querySelectorAll('button')).find((b) =>
      (b as HTMLButtonElement).textContent?.includes('Guardar saga')
    ) as HTMLButtonElement;
    saveBtn.click();
    await fixture.whenStable();

    expect(mockSeriesService.upsertSeriesMetadata).toHaveBeenCalledWith({
      id: 's1',
      normalizedKey: 'nacidos de la bruma',
      name: 'Mistborn Era 1',
      expectedVolumes: 4,
      publicationStatus: 'ongoing',
      description: null,
      notes: 'Lectura recomendada',
    });
  });

  it('opens book detail from volume card click, hides organize controls by default, and toggles organize mode', async () => {
    const openBookSpy = vi.fn();
    const addMissingSpy = vi.fn();
    component.openBook.subscribe(openBookSpy);
    component.addMissingVolume.subscribe(addMissingSpy);

    const root = fixture.nativeElement as HTMLElement;

    // Organize controls hidden in default view mode
    expect(root.querySelector('#vol-input-b1')).toBeNull();
    expect(root.querySelector('[data-testid="saga-volume-organize-strip"]')).toBeNull();

    // Clicking the volume card opens book detail directly
    const volumeCardBtn = root.querySelector(
      '[data-testid="saga-volume-card"] > button'
    ) as HTMLButtonElement;
    expect(volumeCardBtn).toBeTruthy();
    volumeCardBtn.click();
    expect(openBookSpy).toHaveBeenCalledWith('b1');

    // Ghost missing-volume card emits addMissingVolume
    const missingCard = root.querySelector(
      '[data-testid="saga-missing-volume-card"]'
    ) as HTMLElement;
    expect(missingCard).toBeTruthy();
    const addMissingBtn = missingCard.querySelector('button') as HTMLButtonElement;
    addMissingBtn.click();
    expect(addMissingSpy).toHaveBeenCalledWith({
      seriesName: 'Nacidos de la bruma',
      volumeNumber: 2,
    });

    // Toggle Organize mode ON
    const organizeBtn = root.querySelector(
      '[data-testid="saga-organize-toggle-btn"]'
    ) as HTMLButtonElement;
    expect(organizeBtn.getAttribute('aria-pressed')).toBe('false');
    organizeBtn.click();
    fixture.detectChanges();

    expect(organizeBtn.getAttribute('aria-pressed')).toBe('true');
    expect(organizeBtn.textContent).toContain('Listo');

    const volInput = root.querySelector('#vol-input-b1') as HTMLInputElement;
    expect(volInput).toBeTruthy();
    volInput.value = '5';
    volInput.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(mockSeriesService.updateBookVolumeNumber).toHaveBeenCalledWith('b1', 5);

    const confirmDialogService = TestBed.inject(ConfirmDialogService);
    const unlinkBtn = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Desvincular')
    ) as HTMLButtonElement;
    expect(unlinkBtn).toBeTruthy();
    unlinkBtn.click();
    expect(confirmDialogService.activeDialog()?.suppressibleKey).toBe('unlinkSagaBook');
    expect(confirmDialogService.activeDialog()?.severity).toBe('warning');
    confirmDialogService.accept();
    await fixture.whenStable();
    expect(mockSeriesService.unlinkBookFromSeries).toHaveBeenCalledWith('b1');

    // Toggle Organize mode OFF
    organizeBtn.click();
    fixture.detectChanges();
    expect(root.querySelector('#vol-input-b1')).toBeNull();
  });

  it('collapses long editorial descriptions and toggles expand state', () => {
    const longDesc = 'A'.repeat(280);
    fixture.componentRef.setInput(
      'saga',
      makeSaga({
        metadata: {
          id: 's1',
          normalizedKey: 'nacidos de la bruma',
          name: 'Nacidos de la bruma',
          description: longDesc,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
        },
      })
    );
    fixture.detectChanges();

    const descSection = fixture.nativeElement.querySelector(
      '[data-testid="saga-editorial-description"]'
    ) as HTMLElement;
    expect(descSection).toBeTruthy();
    const expandBtn = descSection.querySelector('button') as HTMLButtonElement;
    expect(expandBtn).toBeTruthy();
    expect(expandBtn.textContent).toContain('Leer más');

    expandBtn.click();
    fixture.detectChanges();
    expect(expandBtn.textContent).toContain('Leer menos');
  });

  it('retains and releases CoverBlobService entries for idb-cover books', () => {
    const idbBook = makeBook({
      id: 'b-idb',
      title: 'Portada IDB',
      coverUrl: 'idb-cover://b-idb',
      series: { id: 's1', name: 'Nacidos de la bruma', volumeNumber: 1 },
    });
    fixture.componentRef.setInput(
      'saga',
      makeSaga({
        books: [idbBook],
        timelineSlots: [{ volumeNumber: 1, kind: 'owned', book: idbBook }],
        ownedCount: 1,
      })
    );
    fixture.detectChanges();

    expect(mockCoverBlobService.retainCover).toHaveBeenCalledWith('b-idb');
    fixture.destroy();
    expect(mockCoverBlobService.releaseCover).toHaveBeenCalledWith('b-idb');
  });

  it('filters standalone books in bulk linker with cover thumbnail slot and links selected book in 1 click', async () => {
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button')
    ) as HTMLButtonElement[];
    const linkerToggle = buttons.find((b) =>
      b.textContent?.includes('Vincular libros existentes')
    ) as HTMLButtonElement;
    linkerToggle.click();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Elantris');
    expect(text).not.toContain('El camino de los reyes');

    const linkBtn = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
      (b) => (b as HTMLButtonElement).textContent?.trim() === 'Vincular'
    ) as HTMLButtonElement;
    linkBtn.click();
    await fixture.whenStable();

    expect(mockSeriesService.linkBooksToSeries).toHaveBeenCalledWith('Nacidos de la bruma', [
      'standalone-1',
    ]);
  });

  it('triggers external saga lookup, applies candidate non-destructively, and preserves personal notes', async () => {
    const sagaWithoutEditorialDesc = makeSaga({
      expectedVolumes: undefined,
      metadata: {
        id: 's1',
        normalizedKey: 'nacidos de la bruma',
        name: 'Nacidos de la bruma',
        notes: 'Mis notas personales intactas',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    });
    fixture.componentRef.setInput('saga', sagaWithoutEditorialDesc);
    fixture.detectChanges();

    const lookupBtn = fixture.nativeElement.querySelector(
      '[data-testid="saga-lookup-btn"]'
    ) as HTMLButtonElement;
    lookupBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockSeriesLookupService.lookupSeries).toHaveBeenCalledWith(
      'Nacidos de la bruma',
      'Brandon Sanderson',
      expect.any(AbortSignal)
    );

    const applyBtn = fixture.nativeElement.querySelector(
      '[data-testid="saga-lookup-apply-btn"]'
    ) as HTMLButtonElement;
    expect(applyBtn).toBeTruthy();
    applyBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const descTextarea = fixture.nativeElement.querySelector(
      '#saga-edit-description'
    ) as HTMLTextAreaElement;
    const notesTextarea = fixture.nativeElement.querySelector(
      '#saga-edit-notes'
    ) as HTMLTextAreaElement;
    const expectedInput = fixture.nativeElement.querySelector(
      '#saga-edit-expected'
    ) as HTMLInputElement;

    expect(descTextarea.value).toBe('Sinopsis editorial externa de la saga.');
    expect(expectedInput.value).toBe('7');
    expect(notesTextarea.value).toBe('Mis notas personales intactas');
  });

  it('disables saga lookup button when offlineMode is active', () => {
    offlineModeSig.set(true);
    fixture.detectChanges();

    const lookupBtn = fixture.nativeElement.querySelector(
      '[data-testid="saga-lookup-btn"]'
    ) as HTMLButtonElement;
    expect(lookupBtn.disabled).toBe(true);
  });

  it('discontinues saga and cascades only pending books to discarded when checkbox is checked', async () => {
    const completedBook = makeBook({
      id: 'b-comp',
      status: 'completed',
      series: { id: 's1', name: 'Nacidos de la bruma', volumeNumber: 1 },
    });
    const readingBook = makeBook({
      id: 'b-read',
      status: 'reading',
      series: { id: 's1', name: 'Nacidos de la bruma', volumeNumber: 2 },
    });
    const abandonedBook = makeBook({
      id: 'b-aban',
      status: 'abandoned',
      series: { id: 's1', name: 'Nacidos de la bruma', volumeNumber: 3 },
    });
    const pendingBook = makeBook({
      id: 'b-pend',
      status: 'pending',
      currentPage: 0,
      series: { id: 's1', name: 'Nacidos de la bruma', volumeNumber: 4 },
    });

    fixture.componentRef.setInput(
      'saga',
      makeSaga({
        books: [completedBook, readingBook, abandonedBook, pendingBook],
        completedCount: 1,
        readingCount: 1,
        abandonedCount: 1,
        pendingCount: 1,
        ownedCount: 4,
      })
    );
    fixture.detectChanges();

    const discontinueBtn = fixture.nativeElement.querySelector(
      '[data-testid="discontinue-saga-btn"]'
    ) as HTMLButtonElement;
    discontinueBtn.click();
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector(
      '#saga-cascade-discard-pending'
    ) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);

    const confirmBtn = fixture.nativeElement.querySelector(
      '[data-testid="confirm-discontinue-saga-btn"]'
    ) as HTMLButtonElement;
    confirmBtn.click();
    await fixture.whenStable();

    expect(mockSeriesService.upsertSeriesMetadata).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 's1',
        userStatus: 'dropped',
      })
    );
    expect(mockBooksService.updateMany).toHaveBeenCalledTimes(1);
    const updatedBooks = mockBooksService.updateMany.mock.calls[0][0] as Book[];
    expect(updatedBooks.map((b) => b.id)).toEqual(['b-pend']);
    expect(updatedBooks[0].status).toBe('discarded');
    expect(updatedBooks[0].discardReason).toBeTruthy();
    expect(mockUiState.showToast).toHaveBeenCalledTimes(1);
  });

  it('discontinues saga without modifying books when cascade checkbox is unchecked', async () => {
    const pendingBook = makeBook({
      id: 'b-pend',
      status: 'pending',
      currentPage: 0,
      series: { id: 's1', name: 'Nacidos de la bruma', volumeNumber: 2 },
    });

    fixture.componentRef.setInput(
      'saga',
      makeSaga({
        books: [pendingBook],
        pendingCount: 1,
        ownedCount: 1,
      })
    );
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector(
        '[data-testid="discontinue-saga-btn"]'
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector(
      '#saga-cascade-discard-pending'
    ) as HTMLInputElement;
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector(
        '[data-testid="confirm-discontinue-saga-btn"]'
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    expect(mockSeriesService.upsertSeriesMetadata).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 's1',
        userStatus: 'dropped',
      })
    );
    expect(mockBooksService.updateMany).not.toHaveBeenCalled();
  });

  it('resumes a discontinued saga and optionally restores discarded books to pending', async () => {
    const discardedBook = makeBook({
      id: 'b-disc',
      status: 'discarded',
      discardReason: 'Saga no continuada',
      currentPage: 0,
      series: { id: 's1', name: 'Nacidos de la bruma', volumeNumber: 2 },
    });

    fixture.componentRef.setInput(
      'saga',
      makeSaga({
        books: [discardedBook],
        discardedCount: 1,
        pendingCount: 0,
        readingCount: 0,
        ownedCount: 1,
        isDropped: true,
        statusCategory: 'dropped',
        nextBookToRead: null,
      })
    );
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="discontinued-saga-banner"]')
    ).toBeTruthy();

    (
      fixture.nativeElement.querySelector('[data-testid="resume-saga-btn"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector(
      '#saga-cascade-restore-discarded'
    ) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);

    (
      fixture.nativeElement.querySelector(
        '[data-testid="confirm-resume-saga-btn"]'
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    expect(mockSeriesService.upsertSeriesMetadata).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 's1',
        userStatus: 'active',
      })
    );
    expect(mockBooksService.updateMany).toHaveBeenCalledTimes(1);
    const restoredBooks = mockBooksService.updateMany.mock.calls[0][0] as Book[];
    expect(restoredBooks[0].id).toBe('b-disc');
    expect(restoredBooks[0].status).toBe('pending');
    expect(restoredBooks[0].discardReason).toBeUndefined();
    expect(mockUiState.showToast).toHaveBeenCalledTimes(1);
  });

  it('fills missing volumeNumbers on matching linked books without overwriting existing ones', async () => {
    const bookWithVol = makeBook({
      id: 'b-keep',
      title: 'El imperio final',
      series: { id: 's1', name: 'Nacidos de la bruma', volumeNumber: 9 },
    });
    const bookWithoutVol = makeBook({
      id: 'b-fill',
      title: 'El pozo de la ascensión',
      series: { id: 's1', name: 'Nacidos de la bruma' },
    });

    mockSeriesLookupService.lookupSeries.mockResolvedValueOnce({
      status: 'success',
      candidates: [
        {
          id: 'wikidata:Q1',
          source: 'wikidata',
          title: 'Nacidos de la bruma',
          authors: ['Brandon Sanderson'],
          expectedVolumes: 3,
          volumes: [
            { title: 'El imperio final', volumeNumber: 1 },
            { title: 'El pozo de la ascensión', volumeNumber: 2 },
          ],
          matchScore: 140,
        },
      ],
    });

    fixture.componentRef.setInput(
      'saga',
      makeSaga({
        books: [bookWithVol, bookWithoutVol],
        ownedCount: 2,
      })
    );
    fixture.detectChanges();

    const lookupBtn = fixture.nativeElement.querySelector(
      '[data-testid="saga-lookup-btn"]'
    ) as HTMLButtonElement;
    lookupBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const applyBtn = fixture.nativeElement.querySelector(
      '[data-testid="saga-lookup-apply-btn"]'
    ) as HTMLButtonElement;
    applyBtn.click();
    await fixture.whenStable();

    expect(mockBooksService.updateMany).toHaveBeenCalledTimes(1);
    const updatedBooks = mockBooksService.updateMany.mock.calls[0][0] as Book[];
    expect(updatedBooks).toHaveLength(1);
    expect(updatedBooks[0].id).toBe('b-fill');
    expect(updatedBooks[0].series?.volumeNumber).toBe(2);
  });

  it('renders responsive side-drawer shell with data-drawer-side and respects modalDrawerSide override', () => {
    const root = fixture.nativeElement as HTMLElement;
    const backdrop = root.querySelector('.sheet-backdrop');
    expect(backdrop).not.toBeNull();
    expect(backdrop?.getAttribute('role')).toBe('dialog');
    expect(backdrop?.getAttribute('aria-modal')).toBe('true');

    const drawer = root.querySelector('[data-drawer-side]') as HTMLElement | null;
    expect(drawer).not.toBeNull();
    expect(drawer?.className).toContain('max-h-[94dvh]');
    expect(drawer?.className).toContain('md:h-dvh');
    expect(drawer?.className).toContain('md:max-w-4xl');
    expect(drawer?.className).toContain('lg:max-w-5xl');

    modalDrawerSideSig.set('left');
    fixture.detectChanges();
    expect(drawer?.getAttribute('data-drawer-side')).toBe('left');
    expect(drawer?.classList.contains('sheet-drawer-left')).toBe(true);

    modalDrawerSideSig.set('right');
    fixture.detectChanges();
    expect(drawer?.getAttribute('data-drawer-side')).toBe('right');
    expect(drawer?.classList.contains('sheet-drawer-right')).toBe(true);
  });

  it('ignores Escape when BookCreateModal is open on top of SagaDetailModal', () => {
    vi.useFakeTimers();
    const closedSpy = vi.fn();
    component.closed.subscribe(closedSpy);

    isCreateModalOpenSig.set(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    vi.advanceTimersByTime(180);
    expect(closedSpy).not.toHaveBeenCalled();

    isCreateModalOpenSig.set(false);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    vi.advanceTimersByTime(180);
    expect(closedSpy).toHaveBeenCalledTimes(1);
  });
});

describe('saga detail helpers', () => {
  it('filters standalone books by title or author and leaves the input intact', () => {
    const books = [
      makeBook({ id: 'a', title: 'Dune', author: 'Frank Herbert' }),
      makeBook({ id: 'b', title: 'Other', series: { id: 's1', name: 'Saga' } }),
    ];
    expect(filterLinkableBooks(books, ' HERBERT ').map((book) => book.id)).toEqual(['a']);
    expect(filterLinkableBooks(books, '').map((book) => book.id)).toEqual(['a']);
    expect(books).toHaveLength(2);
  });

  it('matches lookup volumes without overwriting an existing volume number', () => {
    const saga = makeSaga({
      books: [
        makeBook({ id: 'a', title: 'El héroe', series: { id: 's1', name: 'Saga' } }),
        makeBook({
          id: 'b',
          title: 'Existing',
          series: { id: 's1', name: 'Saga', volumeNumber: 8 },
        }),
      ],
    });
    const updates = getMetadataVolumeUpdates(
      saga,
      {
        id: 'c',
        source: 'wikidata',
        title: 'Saga',
        authors: [],
        matchScore: 1,
        volumes: [
          { title: 'El heroe', volumeNumber: 2 },
          { title: 'El héroe', volumeNumber: 3 },
          { title: 'Existing', volumeNumber: 1 },
        ],
      },
      '2026-01-03T00:00:00.000Z'
    );
    expect(updates).toHaveLength(1);
    expect(updates[0].series?.volumeNumber).toBe(2);
    expect(updates[0].updatedAt).toBe('2026-01-03T00:00:00.000Z');
    expect(saga.books[0].series?.volumeNumber).toBeUndefined();
  });
});
