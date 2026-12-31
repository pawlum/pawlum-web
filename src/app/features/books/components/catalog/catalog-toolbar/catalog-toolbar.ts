import { buildSortOptions, buildStatusOptions } from './catalog-toolbar-options.utils';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  LucideCheckCircle2,
  LucideDynamicIcon,
  LucideLayoutGrid,
  LucideLayoutList,
  LucideRotateCcw,
  LucideRows,
  LucideSearch,
  LucideSlidersHorizontal,
  LucideX,
} from '../../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { BookStatus } from '@domain/books/models/book.model';
import {
  CATALOG_SORT_OPTIONS,
  CatalogFilterCriteria,
  CatalogSortOption,
  CatalogViewMode,
} from '../../../models/catalog-filter.model';
import {
  countActiveFilters,
  countActiveSecondaryFilters,
} from '../../../services/catalog-filter.service';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';
import { SeriesFilterOption } from '../../modals/catalog-advanced-filters-modal/catalog-advanced-filters-modal';

export const SEARCH_DEBOUNCE_MS = 120;

export type { ActiveFilterChip } from './catalog-toolbar.utils';
import { ActiveFilterChip, buildActiveFilterChips } from './catalog-toolbar.utils';

@Component({
  selector: 'app-catalog-toolbar',
  standalone: true,
  imports: [LucideDynamicIcon, UiSelectComponent],
  templateUrl: './catalog-toolbar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
})
export class CatalogToolbarComponent {
  protected readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  private searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  protected readonly searchDraft = signal<string>('');

  constructor() {
    effect(() => {
      const externalQuery = this.criteria().searchQuery;
      untracked(() => {
        if (this.searchDraft() !== externalQuery && this.searchDebounceTimer === null) {
          this.searchDraft.set(externalQuery);
        }
      });
    });

    this.destroyRef.onDestroy(() => {
      this.cancelSearchDebounce();
    });
  }

  // Inputs
  readonly criteria = input.required<CatalogFilterCriteria>();
  readonly viewMode = input.required<CatalogViewMode>();
  readonly sortOption = input.required<CatalogSortOption>();
  readonly statusCounts = input.required<Record<BookStatus | 'all', number>>();
  readonly totalBooks = input<number>(0);
  readonly filteredBooksCount = input<number>(0);
  readonly availableFormats = input<string[]>(['Físico', 'Ebook', 'Audiolibro']);
  readonly availableGenres = input<string[]>([]);
  readonly availableSeriesOptions = input<SeriesFilterOption[]>([]);
  readonly isSelectionMode = input<boolean>(false);
  readonly selectedCount = input<number>(0);

  // Outputs
  readonly criteriaChange = output<Partial<CatalogFilterCriteria>>();
  readonly viewModeChange = output<CatalogViewMode>();
  readonly sortChange = output<CatalogSortOption>();
  readonly resetFilters = output<void>();
  readonly openAdvancedFilters = output<void>();
  readonly toggleSelectionMode = output<void>();

  // Icons
  protected readonly CheckCircle2 = LucideCheckCircle2;
  protected readonly Search = LucideSearch;
  protected readonly X = LucideX;
  protected readonly Grid = LucideLayoutGrid;
  protected readonly Detailed = LucideLayoutList;
  protected readonly Compact = LucideRows;
  protected readonly SlidersHorizontal = LucideSlidersHorizontal;
  protected readonly RotateCcw = LucideRotateCcw;

  // Constants
  protected readonly sortOptions = CATALOG_SORT_OPTIONS;
  protected readonly statusKeys: readonly (BookStatus | 'all')[] = [
    'all',
    'reading',
    'pending',
    'completed',
    'abandoned',
    'discarded',
  ];

  protected readonly activeSecondaryCount = computed(() =>
    countActiveSecondaryFilters(this.criteria())
  );

  protected readonly hasActiveFilters = computed(() => countActiveFilters(this.criteria()) > 0);

  protected readonly activeFilterChips = computed(() =>
    buildActiveFilterChips(this.criteria(), this.i18n.t().catalog, this.availableSeriesOptions())
  );

  protected onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchDraft.set(value);
    this.cancelSearchDebounce();
    this.searchDebounceTimer = setTimeout(() => {
      this.searchDebounceTimer = null;
      this.criteriaChange.emit({ searchQuery: value });
    }, SEARCH_DEBOUNCE_MS);
  }

  protected flushSearch(): void {
    this.cancelSearchDebounce();
    const draft = this.searchDraft();
    if (draft !== this.criteria().searchQuery) {
      this.criteriaChange.emit({ searchQuery: draft });
    }
  }

  protected clearSearch(): void {
    this.cancelSearchDebounce();
    this.searchDraft.set('');
    this.criteriaChange.emit({ searchQuery: '' });
  }

  protected readonly sortSelectOptions = computed<readonly UiSelectOption[]>(() =>
    buildSortOptions(this.sortOptions, (option) => this.getSortLabel(option))
  );

  protected readonly statusSelectOptions = computed<readonly UiSelectOption[]>(() =>
    buildStatusOptions(this.statusKeys, this.statusCounts(), (status) =>
      this.getStatusLabel(status)
    )
  );

  protected onStatusSelect(status: BookStatus | 'all'): void {
    this.criteriaChange.emit({ status });
  }

  protected onStatusSelectChange(value: string): void {
    this.onStatusSelect(value as BookStatus | 'all');
  }

  protected onSortChange(value: string): void {
    this.sortChange.emit(value as CatalogSortOption);
  }

  protected onOpenAdvancedFilters(): void {
    this.openAdvancedFilters.emit();
  }

  protected removeChip(chip: ActiveFilterChip): void {
    this.criteriaChange.emit(chip.patch);
  }

  protected getRemoveChipAria(label: string): string {
    return this.i18n.t().catalog.activeChips.removeAria.replace('{label}', label);
  }

  protected onResetFilters(): void {
    this.cancelSearchDebounce();
    this.searchDraft.set('');
    this.resetFilters.emit();
  }

  private cancelSearchDebounce(): void {
    if (this.searchDebounceTimer !== null) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
  }

  protected getStatusLabel(status: BookStatus | 'all'): string {
    switch (status) {
      case 'all':
        return this.i18n.t().catalog.statusChips.all;
      case 'reading':
        return this.i18n.t().catalog.statusChips.reading;
      case 'pending':
        return this.i18n.t().catalog.statusChips.pending;
      case 'completed':
        return this.i18n.t().catalog.statusChips.completed;
      case 'abandoned':
        return this.i18n.t().catalog.statusChips.abandoned;
      case 'discarded':
        return this.i18n.t().catalog.statusChips.discarded;
    }
  }

  protected getSortLabel(option: CatalogSortOption): string {
    const labels = this.i18n.t().catalog.sortOptions;
    switch (option) {
      case 'recent':
        return labels.recent;
      case 'title-asc':
        return labels.titleAsc;
      case 'title-desc':
        return labels.titleDesc;
      case 'author-asc':
        return labels.authorAsc;
      case 'rating-desc':
        return labels.ratingDesc;
      case 'progress-desc':
        return labels.progressDesc;
      case 'pages-desc':
        return labels.pagesDesc;
    }
  }

  protected getResultsCountText(): string {
    const count = this.filteredBooksCount();
    const total = this.totalBooks();
    if (count === 1 && total === 1) {
      return this.i18n.t().catalog.resultsCountSingle;
    }
    return this.i18n
      .t()
      .catalog.resultsCount.replace('{count}', count.toString())
      .replace('{total}', total.toString());
  }
}
