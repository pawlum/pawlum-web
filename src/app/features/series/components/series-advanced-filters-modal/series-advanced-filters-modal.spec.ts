import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UiStateService } from '../../../../core/services/ui-state.service';
import { Book } from '@domain/books/models/book.model';
import { DEFAULT_SAGA_FILTER_STATE, SagaAggregation } from '@domain/series/models/series.model';
import { SeriesAdvancedFiltersModalComponent } from './series-advanced-filters-modal';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: overrides.id ?? 'b1',
    title: overrides.title ?? 'Book 1',
    author: overrides.author ?? 'Author A',
    totalPages: 300,
    currentPage: 0,
    status: 'pending',
    format: overrides.format ?? 'physical',
    genre: overrides.genre ?? ['Fantasía'],
    coverUrl: overrides.coverUrl ?? 'https://example.com/1.jpg',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeSaga(overrides: Partial<SagaAggregation> = {}): SagaAggregation {
  const books = overrides.books ?? [makeBook()];
  return {
    id: overrides.id ?? 's1',
    normalizedKey: overrides.normalizedKey ?? 'saga-1',
    name: overrides.name ?? 'Saga 1',
    authors: overrides.authors ?? ['Author A'],
    books,
    timelineSlots: [],
    ownedCount: books.length,
    totalTargetVolumes: overrides.totalTargetVolumes ?? 3,
    completedCount: 0,
    readingCount: 0,
    pendingCount: books.length,
    abandonedCount: 0,
    discardedCount: 0,
    isDropped: false,
    missingVolumes: [],
    totalPages: 300,
    readPages: 0,
    progressPercent: 0,
    averageRating: overrides.averageRating,
    totalReadingMinutes: 0,
    nextBookToRead: books[0] ?? null,
    statusCategory: 'pending',
    bentoScale: 'compact',
    lastActivityAt: '2026-01-01T00:00:00.000Z',
    metadata: overrides.metadata,
  };
}

describe('SeriesAdvancedFiltersModalComponent', () => {
  let fixture: ComponentFixture<SeriesAdvancedFiltersModalComponent>;
  let uiState: UiStateService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SeriesAdvancedFiltersModalComponent],
    }).compileComponents();

    uiState = TestBed.inject(UiStateService);
    fixture = TestBed.createComponent(SeriesAdvancedFiltersModalComponent);
    fixture.componentRef.setInput('initialState', { ...DEFAULT_SAGA_FILTER_STATE });
    fixture.componentRef.setInput('sagas', [
      makeSaga({
        id: 's1',
        name: 'Mistborn',
        totalTargetVolumes: 7,
        averageRating: 9,
        metadata: {
          id: 's1',
          normalizedKey: 'mistborn',
          name: 'Mistborn',
          publicationStatus: 'completed',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      }),
      makeSaga({
        id: 's2',
        name: 'Dune',
        authors: ['Frank Herbert'],
        totalTargetVolumes: 3,
        books: [makeBook({ id: 'b2', genre: ['Ciencia Ficción'], coverUrl: '' })],
      }),
    ]);
    fixture.componentRef.setInput('availableGenres', [
      { tag: 'Fantasía', count: 1 },
      { tag: 'Ciencia Ficción', count: 1 },
      { tag: 'Aventura', count: 1 },
      { tag: 'Épica', count: 1 },
      { tag: 'Magia', count: 1 },
      { tag: 'Distopía', count: 1 },
      { tag: 'Misterio', count: 1 },
      { tag: 'Drama', count: 1 },
      { tag: 'Histórica', count: 1 },
    ]);
    fixture.componentRef.setInput('availableAuthors', [
      { name: 'Author A', count: 1 },
      { name: 'Frank Herbert', count: 1 },
    ]);
    fixture.componentRef.setInput('availableFormats', [{ name: 'physical', count: 2 }]);
    fixture.componentRef.setInput('availableReadingYears', [2025, 2024]);
    fixture.detectChanges();
  });

  it('acquires scroll lock on init and releases it on destroy', () => {
    const acquireSpy = vi.spyOn(uiState, 'acquireScrollLock');
    const releaseSpy = vi.spyOn(uiState, 'releaseScrollLock');
    const localFixture = TestBed.createComponent(SeriesAdvancedFiltersModalComponent);
    localFixture.componentRef.setInput('initialState', { ...DEFAULT_SAGA_FILTER_STATE });
    localFixture.componentRef.setInput('sagas', []);
    localFixture.detectChanges();
    expect(acquireSpy).toHaveBeenCalledTimes(1);
    localFixture.destroy();
    expect(releaseSpy).toHaveBeenCalledTimes(1);
  });

  it('updates live preview count and emits selected advanced filter patch on apply', () => {
    vi.useFakeTimers();
    try {
      const applySpy = vi.fn();
      const closeSpy = vi.fn();
      fixture.componentInstance.applyFilters.subscribe(applySpy);
      fixture.componentInstance.closeModal.subscribe(closeSpy);

      const buttons = Array.from(
        fixture.nativeElement.querySelectorAll('button')
      ) as HTMLButtonElement[];
      const epicBtn = buttons.find((b) => b.textContent?.includes('Épica (7+'));
      expect(epicBtn).toBeTruthy();
      epicBtn?.click();
      fixture.detectChanges();

      const applyBtn = buttons.find((b) => b.textContent?.includes('Ver 1 saga'));
      expect(applyBtn).toBeTruthy();
      applyBtn?.click();

      expect(applySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          volumeRange: 'epic',
        })
      );
      vi.advanceTimersByTime(180);
      expect(closeSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows Top-8 genres by default and expands when clicking Show all', () => {
    const textBefore = fixture.nativeElement.textContent as string;
    expect(textBefore).not.toContain('Histórica');
    expect(textBefore).toContain('Ver todos (9)');

    const expandBtn = Array.from(fixture.nativeElement.querySelectorAll('button')).find((b) =>
      (b as HTMLButtonElement).textContent?.includes('Ver todos (9)')
    ) as HTMLButtonElement;
    expandBtn.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Histórica');
  });

  it('clears draft advanced filters without losing searchQuery/status/sort', () => {
    fixture.componentRef.setInput('initialState', {
      ...DEFAULT_SAGA_FILTER_STATE,
      publicationStatus: 'completed',
      genres: ['Fantasía'],
    });
    fixture.detectChanges();

    const clearBtn = Array.from(fixture.nativeElement.querySelectorAll('button')).find((b) =>
      (b as HTMLButtonElement).textContent?.includes('Limpiar todo')
    ) as HTMLButtonElement;
    clearBtn.click();
    fixture.detectChanges();

    const applySpy = vi.fn();
    fixture.componentInstance.applyFilters.subscribe(applySpy);
    const applyBtn = Array.from(fixture.nativeElement.querySelectorAll('button')).find((b) =>
      (b as HTMLButtonElement).textContent?.includes('Ver 2 sagas')
    ) as HTMLButtonElement;
    applyBtn.click();

    expect(applySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        publicationStatus: 'all',
        genres: [],
      })
    );
  });

  it('renders as a bottom-sheet fixed overlay with backdrop blur, wide surface panel, safe-area padding, and 2-column grid', () => {
    const backdrop = fixture.nativeElement.querySelector('.modal-backdrop') as HTMLElement;
    const panel = fixture.nativeElement.querySelector('.modal-panel') as HTMLElement;
    const body = fixture.nativeElement.querySelector('.modal-scroll-area') as HTMLElement;

    expect(backdrop.className).toContain('sheet-backdrop');
    expect(backdrop.className).toContain('fixed');
    expect(backdrop.className).toContain('inset-0');
    expect(backdrop.className).toContain('z-50');
    expect(backdrop.className).toContain('items-end');
    expect(backdrop.className).toContain('p-0');
    expect(backdrop.className).toContain('backdrop-blur-xs');
    expect(panel.className).toContain('sheet-bottom');
    expect(panel.className).toContain('max-w-[var(--modal-width-lg)]');
    expect(panel.className).toContain('rounded-t-2xl');
    expect(panel.className).toContain('rounded-b-none');
    expect(panel.className).toContain('bg-surface');
    expect(panel.className).toContain('max-h-[90dvh]');
    expect(panel.className).toContain('pb-[env(safe-area-inset-bottom)]');
    expect(body.className).toContain('md:grid-cols-2');
    expect(body.querySelectorAll('.md\\:col-span-2').length).toBeGreaterThanOrEqual(2);
  });
});
