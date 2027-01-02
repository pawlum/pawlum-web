import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SERIES_SEARCH_DEBOUNCE_MS, SeriesToolbarComponent } from './series-toolbar';
import { DEFAULT_SAGA_FILTER_STATE, SagaStatusCounts } from '@domain/series/models/series.model';

describe('SeriesToolbarComponent', () => {
  let fixture: ComponentFixture<SeriesToolbarComponent>;
  let component: SeriesToolbarComponent;

  const mockCounts: SagaStatusCounts = {
    all: 5,
    reading: 2,
    completed: 1,
    pending: 2,
    hasGaps: 2,
    dropped: 0,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SeriesToolbarComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SeriesToolbarComponent);
    component = fixture.componentInstance;

    fixture.componentRef.setInput('searchQuery', '');
    fixture.componentRef.setInput('statusFilter', 'all');
    fixture.componentRef.setInput('sortOption', 'recent');
    fixture.componentRef.setInput('statusCounts', mockCounts);
    fixture.componentRef.setInput('hasActiveFilters', false);
    fixture.detectChanges();
  });

  it('should render search input, sort dropdown, and all 6 filter chips with counters', () => {
    const searchInput = fixture.nativeElement.querySelector(
      '#series-search-input'
    ) as HTMLInputElement;
    const sortSelect = fixture.nativeElement.querySelector(
      '#series-sort-select'
    ) as HTMLButtonElement;
    const tabs = fixture.nativeElement.querySelectorAll('[role="tab"]');

    expect(searchInput).toBeTruthy();
    expect(sortSelect).toBeTruthy();
    sortSelect.click();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelectorAll('#series-sort-select-listbox [role="option"]').length
    ).toBe(10);
    sortSelect.click();
    fixture.detectChanges();
    expect(tabs.length).toBe(6);
    expect(tabs[0].textContent).toContain('5');
    expect(tabs[1].textContent).toContain('2');
    expect(tabs[4].textContent).toContain('2');
    expect(tabs[5].textContent).toContain('0');
  });

  it('should debounce searchChange when typing, flush on Enter, and clear immediately when clicking clear button', () => {
    vi.useFakeTimers();
    try {
      const spy = vi.fn();
      component.searchChange.subscribe(spy);

      const searchInput = fixture.nativeElement.querySelector(
        '#series-search-input'
      ) as HTMLInputElement;
      searchInput.value = 'Mistborn';
      searchInput.dispatchEvent(new Event('input'));
      expect(spy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(SERIES_SEARCH_DEBOUNCE_MS);
      expect(spy).toHaveBeenCalledWith('Mistborn');

      // Flush on Enter before debounce elapses
      searchInput.value = 'Stormlight';
      searchInput.dispatchEvent(new Event('input'));
      searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      expect(spy).toHaveBeenCalledWith('Stormlight');

      fixture.componentRef.setInput('searchQuery', 'Stormlight');
      fixture.detectChanges();

      const clearBtn = fixture.nativeElement.querySelector(
        'button[aria-label="Limpiar búsqueda de sagas"]'
      ) as HTMLButtonElement;
      expect(clearBtn).toBeTruthy();
      clearBtn.click();
      expect(spy).toHaveBeenCalledWith('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('should cancel pending search debounce timer on destroy', () => {
    vi.useFakeTimers();
    try {
      const spy = vi.fn();
      component.searchChange.subscribe(spy);

      const searchInput = fixture.nativeElement.querySelector(
        '#series-search-input'
      ) as HTMLInputElement;
      searchInput.value = 'Pending';
      searchInput.dispatchEvent(new Event('input'));

      fixture.destroy();
      vi.advanceTimersByTime(SERIES_SEARCH_DEBOUNCE_MS);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('should emit statusChange when clicking filter chips', () => {
    const spy = vi.fn();
    component.statusChange.subscribe(spy);

    const tabs = fixture.nativeElement.querySelectorAll('[role="tab"]');
    (tabs[4] as HTMLButtonElement).click();

    expect(spy).toHaveBeenCalledWith('has-gaps');
  });

  it('should emit sortChange when changing sort dropdown', () => {
    const spy = vi.fn();
    component.sortChange.subscribe(spy);

    const sortSelect = fixture.nativeElement.querySelector(
      '#series-sort-select'
    ) as HTMLButtonElement;
    sortSelect.click();
    fixture.detectChanges();
    const progressOpt = fixture.nativeElement.querySelector(
      '#series-sort-select-listbox [role="option"][data-value="progress-desc"]'
    ) as HTMLButtonElement;
    progressOpt.click();
    fixture.detectChanges();

    expect(spy).toHaveBeenCalledWith('progress-desc');
  });

  it('should show reset button only when hasActiveFilters is true and emit resetFilters', () => {
    let resetBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Restablecer filtros"]'
    ) as HTMLButtonElement | null;
    expect(resetBtn).toBeNull();

    fixture.componentRef.setInput('hasActiveFilters', true);
    fixture.detectChanges();

    const spy = vi.fn();
    component.resetFilters.subscribe(spy);

    resetBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Restablecer filtros"]'
    ) as HTMLButtonElement;
    expect(resetBtn).toBeTruthy();
    resetBtn.click();
    expect(spy).toHaveBeenCalledOnce();
  });

  it('should emit statusChange from mobile/tablet status select and use @container-aware breakpoints', () => {
    const spy = vi.fn();
    component.statusChange.subscribe(spy);

    const section = fixture.nativeElement.querySelector('section') as HTMLElement;
    const statusSelect = fixture.nativeElement.querySelector(
      '#series-mobile-status-select'
    ) as HTMLButtonElement;
    const tablist = fixture.nativeElement.querySelector('[role="tablist"]') as HTMLElement;

    expect(section.classList.contains('@container')).toBe(true);
    expect(statusSelect).toBeTruthy();
    expect(statusSelect.closest('.\\@\\[680px\\]\\:hidden')).toBeTruthy();
    expect(tablist.classList.contains('@[680px]:flex')).toBe(true);

    statusSelect.click();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelectorAll('#series-mobile-status-select-listbox [role="option"]')
        .length
    ).toBe(6);
    const completedOpt = fixture.nativeElement.querySelector(
      '#series-mobile-status-select-listbox [role="option"][data-value="completed"]'
    ) as HTMLButtonElement;
    completedOpt.click();
    fixture.detectChanges();
    expect(spy).toHaveBeenCalledWith('completed');
  });

  it('should emit openAdvancedFilters and render active filter chips with 1-click dismissal', () => {
    const openSpy = vi.fn();
    const patchSpy = vi.fn();
    component.openAdvancedFilters.subscribe(openSpy);
    component.patchFilters.subscribe(patchSpy);

    const triggerBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Abrir filtros avanzados de sagas"]'
    ) as HTMLButtonElement;
    expect(triggerBtn).toBeTruthy();
    triggerBtn.click();
    expect(openSpy).toHaveBeenCalledOnce();

    fixture.componentRef.setInput('activeAdvancedFilterCount', 2);
    fixture.componentRef.setInput('filterState', {
      ...DEFAULT_SAGA_FILTER_STATE,
      publicationStatus: 'ongoing',
      genres: ['Fantasía'],
    });
    fixture.detectChanges();

    expect(triggerBtn.textContent).toContain('2');

    const chipsRegion = fixture.nativeElement.querySelector(
      '[role="region"][aria-label="Filtros activos de sagas"]'
    ) as HTMLElement;
    expect(chipsRegion).toBeTruthy();
    expect(chipsRegion.textContent).toContain('Publicación: En publicación');
    expect(chipsRegion.textContent).toContain('Género: Fantasía');

    const genreChip = chipsRegion.querySelector(
      'button[aria-label*="Género: Fantasía"]'
    ) as HTMLButtonElement;
    genreChip.click();
    expect(patchSpy).toHaveBeenCalledWith({ genres: [] });
  });

  it('should render all 10 saga sort options and emit sortChange when selected', () => {
    const sortSpy = vi.fn();
    component.sortChange.subscribe(sortSpy);

    const sortTrigger = fixture.nativeElement.querySelector(
      '#series-sort-select'
    ) as HTMLButtonElement;
    expect(sortTrigger).toBeTruthy();
    sortTrigger.click();
    fixture.detectChanges();

    const options = Array.from(
      fixture.nativeElement.querySelectorAll('#series-sort-select-listbox [role="option"]')
    ) as HTMLButtonElement[];
    expect(options).toHaveLength(10);
    expect(options.map((opt) => opt.dataset['value'])).toEqual([
      'recent',
      'completed-first',
      'progress-desc',
      'volumes-desc',
      'volumes-asc',
      'missing-desc',
      'pages-desc',
      'rating-desc',
      'title-asc',
      'title-desc',
    ]);

    const missingOpt = options.find((opt) => opt.dataset['value'] === 'missing-desc');
    expect(missingOpt).toBeTruthy();
    missingOpt!.click();
    expect(sortSpy).toHaveBeenCalledWith('missing-desc');
  });

  it('should render Showcase/Compact view mode switcher and emit viewModeChange', () => {
    const viewModeSpy = vi.fn();
    component.viewModeChange.subscribe(viewModeSpy);

    const showcaseBtn = fixture.nativeElement.querySelector(
      '[data-testid="series-view-mode-showcase"]'
    ) as HTMLButtonElement;
    const compactBtn = fixture.nativeElement.querySelector(
      '[data-testid="series-view-mode-compact"]'
    ) as HTMLButtonElement;

    expect(showcaseBtn).toBeTruthy();
    expect(compactBtn).toBeTruthy();
    expect(showcaseBtn.getAttribute('aria-pressed')).toBe('true');
    expect(compactBtn.getAttribute('aria-pressed')).toBe('false');

    // Clicking the already active mode does not re-emit
    showcaseBtn.click();
    expect(viewModeSpy).not.toHaveBeenCalled();

    compactBtn.click();
    expect(viewModeSpy).toHaveBeenCalledWith('compact');

    fixture.componentRef.setInput('viewMode', 'compact');
    fixture.detectChanges();
    expect(showcaseBtn.getAttribute('aria-pressed')).toBe('false');
    expect(compactBtn.getAttribute('aria-pressed')).toBe('true');
  });
});
