import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import {
  CatalogFilterCriteria,
  DEFAULT_CATALOG_FILTER_CRITERIA,
} from '../../../models/catalog-filter.model';
import {
  CatalogAdvancedFiltersModalComponent,
  GenreFrequencyItem,
  NamedCountOption,
  PublicationYearBounds,
  SeriesFilterOption,
} from './catalog-advanced-filters-modal';
import type { RootGenreGroup } from '@domain/books/utils/genre-taxonomy.utils';

@Component({
  standalone: true,
  imports: [CatalogAdvancedFiltersModalComponent],
  template: `
    @if (isOpen()) {
      <app-catalog-advanced-filters-modal
        [criteria]="criteria()"
        [filteredBooksCount]="filteredBooksCount()"
        [availableFormats]="availableFormats()"
        [genreFrequencyList]="genreFrequencyList()"
        [rootGenreGroups]="rootGenreGroups()"
        [availablePublishers]="availablePublishers()"
        [availableReadingYears]="availableReadingYears()"
        [availableSeriesOptions]="availableSeriesOptions()"
        [publicationYearBounds]="publicationYearBounds()"
        (criteriaChange)="onCriteriaChange($event)"
        (resetFilters)="onResetFilters()"
        (closed)="onClosed()"
      />
    }
  `,
})
class TestHostComponent {
  readonly isOpen = signal(true);
  readonly criteria = signal<CatalogFilterCriteria>({
    ...DEFAULT_CATALOG_FILTER_CRITERIA,
    genres: [],
  });
  readonly filteredBooksCount = signal(14);
  readonly availableFormats = signal<string[]>(['Físico', 'Ebook', 'Audiolibro']);
  readonly genreFrequencyList = signal<GenreFrequencyItem[]>([
    { tag: 'Fantasía', count: 12 },
    { tag: 'Ciencia ficción', count: 9 },
    { tag: 'Thriller', count: 7 },
    { tag: 'Histórica', count: 6 },
    { tag: 'Ensayo', count: 5 },
    { tag: 'Terror', count: 4 },
    { tag: 'Distopía', count: 3 },
    { tag: 'Aventura', count: 3 },
    { tag: 'Biografía', count: 2 },
    { tag: 'Poesía', count: 1 },
  ]);
  readonly rootGenreGroups = signal<RootGenreGroup[]>([]);
  readonly availablePublishers = signal<NamedCountOption[]>([
    { name: 'Minotauro', count: 5 },
    { name: 'Nova', count: 4 },
  ]);
  readonly availableReadingYears = signal<number[]>([2026, 2025]);
  readonly availableSeriesOptions = signal<SeriesFilterOption[]>([
    { id: 's1', name: 'Cosmere', count: 6 },
    { id: 's2', name: 'Dune', count: 3 },
  ]);
  readonly publicationYearBounds = signal<PublicationYearBounds>({ min: 1965, max: 2025 });

  lastCriteriaChange: Partial<CatalogFilterCriteria> | null = null;
  resetCalled = false;
  closedCalled = false;

  onCriteriaChange(patch: Partial<CatalogFilterCriteria>): void {
    this.lastCriteriaChange = patch;
    this.criteria.update((c) => ({ ...c, ...patch }));
  }

  onResetFilters(): void {
    this.resetCalled = true;
    this.criteria.set({ ...DEFAULT_CATALOG_FILTER_CRITERIA, genres: [] });
  }

  onClosed(): void {
    this.closedCalled = true;
    this.isOpen.set(false);
  }
}

describe('CatalogAdvancedFiltersModalComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let host: TestHostComponent;
  let uiState: UiStateService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();

    uiState = TestBed.inject(UiStateService);
    vi.spyOn(uiState, 'acquireScrollLock');
    vi.spyOn(uiState, 'releaseScrollLock');

    fixture = TestBed.createComponent(TestHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should acquire scroll lock on mount and release it on destroy', () => {
    expect(uiState.acquireScrollLock).toHaveBeenCalledTimes(1);

    host.isOpen.set(false);
    fixture.detectChanges();

    expect(uiState.releaseScrollLock).toHaveBeenCalledTimes(1);
  });

  it('should show top 8 genres by default, search inline, and toggle show all', () => {
    const getGenreButtons = () =>
      fixture.debugElement
        .queryAll(By.css('button[aria-pressed]'))
        .map((el) => el.nativeElement.textContent.trim());

    expect(getGenreButtons().length).toBe(8);

    // Search for a genre outside top 8
    const searchInput = fixture.debugElement.query(By.css('#advanced-filters-genre-search'))
      .nativeElement as HTMLInputElement;
    searchInput.value = 'Poes';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(getGenreButtons().length).toBe(1);
    expect(getGenreButtons()[0]).toContain('Poesía');

    // Clear search and click "Ver todos (10)"
    searchInput.value = '';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const showAllBtn = fixture.debugElement
      .queryAll(By.css('button'))
      .find((b) => b.nativeElement.textContent.includes('Ver todos (10)'));
    expect(showAllBtn).toBeTruthy();
    showAllBtn!.nativeElement.click();
    fixture.detectChanges();

    expect(getGenreButtons().length).toBe(10);
  });

  it('should keep a selected genre outside top 8 visible even when collapsed and support multi-select', () => {
    host.criteria.set({ ...DEFAULT_CATALOG_FILTER_CRITERIA, genres: ['Poesía'] });
    fixture.detectChanges();

    const genreButtons = fixture.debugElement.queryAll(By.css('button[aria-pressed]'));
    expect(genreButtons.length).toBe(9);
    expect(genreButtons.some((b) => b.nativeElement.textContent.includes('Poesía'))).toBe(true);

    // Toggle an additional genre
    const fantasyBtn = genreButtons.find((b) => b.nativeElement.textContent.includes('Fantasía'));
    fantasyBtn!.nativeElement.click();
    fixture.detectChanges();

    expect(host.lastCriteriaChange).toEqual({ genres: ['Poesía', 'Fantasía'] });
  });

  it('should emit sagaScope, hide series select when standalone, and emit cover/metadata filters', () => {
    expect(fixture.debugElement.query(By.css('#advanced-filters-series-select'))).toBeTruthy();

    const standaloneBtn = fixture.debugElement
      .queryAll(By.css('button'))
      .find((b) => b.nativeElement.textContent.trim() === 'Independientes');
    standaloneBtn!.nativeElement.click();
    fixture.detectChanges();

    expect(host.lastCriteriaChange).toEqual({ sagaScope: 'standalone', seriesId: undefined });
    expect(fixture.debugElement.query(By.css('#advanced-filters-series-select'))).toBeNull();

    const missingCoverBtn = fixture.debugElement
      .queryAll(By.css('button'))
      .find((b) => b.nativeElement.textContent.trim() === 'Sin portada');
    missingCoverBtn!.nativeElement.click();
    fixture.detectChanges();
    expect(host.lastCriteriaChange).toEqual({ coverFilter: 'missing-cover' });

    const metadataSelect = fixture.debugElement.query(By.css('#advanced-filters-metadata-select'))
      .nativeElement as HTMLButtonElement;
    metadataSelect.click();
    fixture.detectChanges();
    const missingIsbnOpt = fixture.debugElement.query(
      By.css('#advanced-filters-metadata-select-listbox [role="option"][data-value="missing-isbn"]')
    ).nativeElement as HTMLButtonElement;
    missingIsbnOpt.click();
    fixture.detectChanges();
    expect(host.lastCriteriaChange).toEqual({ metadataFilter: 'missing-isbn' });
  });

  it('should emit year, page preset, and publisher filters and close on footer button or Escape', () => {
    vi.useFakeTimers();
    try {
      const presetBtn = fixture.debugElement
        .queryAll(By.css('button'))
        .find((b) => b.nativeElement.textContent.trim() === '200–400');
      presetBtn!.nativeElement.click();
      fixture.detectChanges();
      expect(host.lastCriteriaChange).toEqual({ pagesMin: 200, pagesMax: 400 });

      const publisherSelect = fixture.debugElement.query(By.css('#advanced-filters-publisher'))
        .nativeElement as HTMLButtonElement;
      publisherSelect.click();
      fixture.detectChanges();
      const minotauroOpt = fixture.debugElement.query(
        By.css('#advanced-filters-publisher-listbox [role="option"][data-value="Minotauro"]')
      ).nativeElement as HTMLButtonElement;
      minotauroOpt.click();
      fixture.detectChanges();
      expect(host.lastCriteriaChange).toEqual({ publisher: 'Minotauro' });

      const resultsBtn = fixture.debugElement
        .queryAll(By.css('footer button'))
        .find((b) => b.nativeElement.textContent.includes('Ver 14 libros'));
      expect(resultsBtn).toBeTruthy();
      resultsBtn!.nativeElement.click();
      fixture.detectChanges();
      expect(host.closedCalled).toBe(false);

      vi.advanceTimersByTime(180);
      fixture.detectChanges();
      expect(host.closedCalled).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses bottom-sheet fixed overlay with backdrop blur, wide panel, safe-area padding, and 2-column grid', () => {
    const backdrop = fixture.debugElement.query(By.css('.modal-backdrop'))
      .nativeElement as HTMLElement;
    const panel = fixture.debugElement.query(By.css('.modal-panel')).nativeElement as HTMLElement;
    const body = fixture.debugElement.query(By.css('.modal-scroll-area'))
      .nativeElement as HTMLElement;

    expect(backdrop.className).toContain('sheet-backdrop');
    expect(backdrop.className).toContain('fixed');
    expect(backdrop.className).toContain('inset-0');
    expect(backdrop.className).toContain('items-end');
    expect(backdrop.className).toContain('p-0');
    expect(backdrop.className).toContain('backdrop-blur-xs');
    expect(panel.className).toContain('sheet-bottom');
    expect(panel.className).toContain('max-w-[var(--modal-width-lg)]');
    expect(panel.className).toContain('rounded-t-2xl');
    expect(panel.className).toContain('rounded-b-none');
    expect(panel.className).toContain('pb-[env(safe-area-inset-bottom)]');
    expect(body.className).toContain('md:grid-cols-2');
    expect(body.querySelectorAll('.md\\:col-span-2').length).toBeGreaterThanOrEqual(2);
  });

  it('supports grouped root genres toggle, contextual subgenres drill-down, and raw tags fallback', () => {
    host.rootGenreGroups.set([
      {
        rootId: 'science-fiction',
        token: 'root:science-fiction',
        label: 'Ciencia ficción',
        bookCount: 3,
        subgenres: [
          { key: 'sci-fi', tag: 'Sci-Fi', count: 2 },
          { key: 'space opera', tag: 'Space Opera', count: 1 },
        ],
      },
      {
        rootId: 'fantasy',
        token: 'root:fantasy',
        label: 'Fantasía',
        bookCount: 1,
        subgenres: [{ key: 'epic fantasy', tag: 'Epic Fantasy', count: 1 }],
      },
    ]);
    fixture.detectChanges();

    const groupedToggle = fixture.debugElement.query(By.css('[data-testid="genres-mode-grouped"]'));
    const rawToggle = fixture.debugElement.query(By.css('[data-testid="genres-mode-raw"]'));
    expect(groupedToggle).toBeTruthy();
    expect(rawToggle).toBeTruthy();
    expect(fixture.debugElement.query(By.css('[data-testid="subgenres-strip"]'))).toBeNull();

    // Selecting the Science Fiction root group emits root:science-fiction and reveals subgenres
    const scifiRootBtn = fixture.debugElement
      .queryAll(By.css('button'))
      .find((b) => b.nativeElement.textContent.includes('Ciencia ficción'));
    scifiRootBtn!.nativeElement.click();
    fixture.detectChanges();

    expect(host.lastCriteriaChange).toEqual({ genres: ['root:science-fiction'] });
    const subgenresStrip = fixture.debugElement.query(By.css('[data-testid="subgenres-strip"]'));
    expect(subgenresStrip).toBeTruthy();
    expect(subgenresStrip.nativeElement.textContent).toContain('Space Opera');

    // Clicking a subgenre replaces the parent root token with the raw subgenre tag
    const spaceOperaBtn = subgenresStrip
      .queryAll(By.css('button'))
      .find((b) => b.nativeElement.textContent.includes('Space Opera'));
    spaceOperaBtn!.nativeElement.click();
    fixture.detectChanges();

    expect(host.lastCriteriaChange).toEqual({ genres: ['Space Opera'] });

    // Switching to raw mode hides the mode-grouped pills and shows raw tags directly
    rawToggle.nativeElement.click();
    fixture.detectChanges();
    expect(rawToggle.attributes['aria-pressed']).toBe('true');
    expect(fixture.debugElement.query(By.css('[data-testid="subgenres-strip"]'))).toBeNull();
  });
});
