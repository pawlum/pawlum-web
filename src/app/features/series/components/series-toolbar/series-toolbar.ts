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
  LucideDynamicIcon,
  LucideLayoutGrid,
  LucideList,
  LucideRotateCcw,
  LucideSearch,
  LucideSlidersHorizontal,
  LucideX,
} from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { normalizeGenreKey } from '@domain/books/utils/tag-normalization.utils';
import {
  DEFAULT_SAGA_FILTER_STATE,
  SAGA_SORT_OPTIONS as DOMAIN_SAGA_SORT_OPTIONS,
  SagaFilterState,
  SagaFilterStatus,
  SagaSortOption,
  SagaStatusCounts,
  SagaViewMode,
} from '@domain/series/models/series.model';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';

export interface SeriesActiveFilterChip {
  id: string;
  label: string;
  patch: Partial<SagaFilterState>;
}

export const SERIES_SEARCH_DEBOUNCE_MS = 120;

export const SAGA_FILTER_STATUSES: readonly SagaFilterStatus[] = [
  'all',
  'reading',
  'completed',
  'pending',
  'has-gaps',
  'dropped',
];

export const SAGA_SORT_OPTIONS: readonly SagaSortOption[] = DOMAIN_SAGA_SORT_OPTIONS;

@Component({
  selector: 'app-series-toolbar',
  standalone: true,
  imports: [LucideDynamicIcon, UiSelectComponent],
  templateUrl: './series-toolbar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
})
export class SeriesToolbarComponent {
  protected readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  private searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  protected readonly searchDraft = signal<string>('');

  constructor() {
    effect(() => {
      const externalQuery = this.searchQuery();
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

  readonly searchQuery = input.required<string>();
  readonly statusFilter = input.required<SagaFilterStatus>();
  readonly sortOption = input.required<SagaSortOption>();
  readonly statusCounts = input.required<SagaStatusCounts>();
  readonly hasActiveFilters = input<boolean>(false);
  readonly filterState = input<SagaFilterState>(DEFAULT_SAGA_FILTER_STATE);
  readonly activeAdvancedFilterCount = input<number>(0);
  readonly viewMode = input<SagaViewMode>('showcase');

  readonly searchChange = output<string>();
  readonly statusChange = output<SagaFilterStatus>();
  readonly sortChange = output<SagaSortOption>();
  readonly viewModeChange = output<SagaViewMode>();
  readonly resetFilters = output<void>();
  readonly openAdvancedFilters = output<void>();
  readonly patchFilters = output<Partial<SagaFilterState>>();

  protected readonly Search = LucideSearch;
  protected readonly X = LucideX;
  protected readonly RotateCcw = LucideRotateCcw;
  protected readonly SlidersHorizontal = LucideSlidersHorizontal;
  protected readonly LayoutGrid = LucideLayoutGrid;
  protected readonly List = LucideList;

  protected readonly filterStatuses = SAGA_FILTER_STATUSES;
  protected readonly sortOptions = SAGA_SORT_OPTIONS;

  protected readonly activeFilterChips = computed<readonly SeriesActiveFilterChip[]>(() => {
    const state = this.filterState();
    const adv = this.i18n.t().series.advancedFilters;
    const pub = this.i18n.t().crossFeature.publicationStatus;
    const formats = this.i18n.t().bookForm.formats;
    const chips: SeriesActiveFilterChip[] = [];

    if (state.publicationStatus !== 'all') {
      const valueLabel =
        state.publicationStatus === 'unset'
          ? adv.publicationStatusUnset
          : pub[state.publicationStatus];
      chips.push({
        id: 'publicationStatus',
        label: `${adv.chipPublicationStatus}: ${valueLabel}`,
        patch: { publicationStatus: 'all' },
      });
    }

    if (state.volumeRange !== 'all') {
      const valueLabel =
        state.volumeRange === 'short'
          ? adv.volumeRangeShort
          : state.volumeRange === 'medium'
            ? adv.volumeRangeMedium
            : adv.volumeRangeEpic;
      chips.push({
        id: 'volumeRange',
        label: `${adv.chipVolumeRange}: ${valueLabel}`,
        patch: { volumeRange: 'all' },
      });
    }

    if (state.ratingFilter !== 'all') {
      const valueLabel =
        state.ratingFilter === 'unrated'
          ? adv.ratingUnrated
          : state.ratingFilter === '3'
            ? adv.rating3Plus
            : state.ratingFilter === '4'
              ? adv.rating4Plus
              : adv.rating45Plus;
      chips.push({
        id: 'ratingFilter',
        label: `${adv.chipRating}: ${valueLabel}`,
        patch: { ratingFilter: 'all' },
      });
    }

    if (state.format && state.format !== 'all') {
      const lower = state.format.trim().toLowerCase();
      const valueLabel =
        lower === 'physical'
          ? formats.physical
          : lower === 'ebook'
            ? formats.ebook
            : lower === 'audiobook'
              ? formats.audiobook
              : state.format;
      chips.push({
        id: 'format',
        label: `${adv.chipFormat}: ${valueLabel}`,
        patch: { format: 'all' },
      });
    }

    for (const genre of state.genres) {
      const targetKey = normalizeGenreKey(genre);
      chips.push({
        id: `genre:${targetKey}`,
        label: `${adv.chipGenre}: ${genre}`,
        patch: {
          genres: state.genres.filter((item) => normalizeGenreKey(item) !== targetKey),
        },
      });
    }

    if (state.author?.trim()) {
      chips.push({
        id: 'author',
        label: `${adv.chipAuthor}: ${state.author.trim()}`,
        patch: { author: undefined },
      });
    }

    if (state.readingYear !== undefined) {
      chips.push({
        id: 'readingYear',
        label: `${adv.chipReadingYear}: ${state.readingYear}`,
        patch: { readingYear: undefined },
      });
    }

    if (state.coverFilter !== 'all') {
      const valueLabel =
        state.coverFilter === 'complete-covers' ? adv.coverFilterComplete : adv.coverFilterMissing;
      chips.push({
        id: 'coverFilter',
        label: `${adv.chipCover}: ${valueLabel}`,
        patch: { coverFilter: 'all' },
      });
    }

    return chips;
  });

  protected onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchDraft.set(value);
    this.cancelSearchDebounce();
    this.searchDebounceTimer = setTimeout(() => {
      this.searchDebounceTimer = null;
      this.searchChange.emit(value);
    }, SERIES_SEARCH_DEBOUNCE_MS);
  }

  protected flushSearch(): void {
    this.cancelSearchDebounce();
    const draft = this.searchDraft();
    if (draft !== this.searchQuery()) {
      this.searchChange.emit(draft);
    }
  }

  protected clearSearch(): void {
    this.cancelSearchDebounce();
    this.searchDraft.set('');
    this.searchChange.emit('');
  }

  private cancelSearchDebounce(): void {
    if (this.searchDebounceTimer !== null) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
  }

  protected readonly sortSelectOptions = computed<readonly UiSelectOption[]>(() =>
    this.sortOptions.map((opt) => ({ value: opt, label: this.getSortLabel(opt) }))
  );

  protected readonly statusSelectOptions = computed<readonly UiSelectOption[]>(() =>
    this.filterStatuses.map((status) => ({
      value: status,
      label: `${this.getStatusLabel(status)} (${this.getStatusCount(status)})`,
    }))
  );

  protected onStatusSelect(status: SagaFilterStatus): void {
    this.statusChange.emit(status);
  }

  protected onStatusSelectChange(value: string): void {
    this.statusChange.emit(value as SagaFilterStatus);
  }

  protected onSortChange(value: string): void {
    this.sortChange.emit(value as SagaSortOption);
  }

  protected onViewModeSelect(mode: SagaViewMode): void {
    if (this.viewMode() !== mode) {
      this.viewModeChange.emit(mode);
    }
  }

  protected onResetFilters(): void {
    this.resetFilters.emit();
  }

  protected onOpenAdvancedFilters(): void {
    this.openAdvancedFilters.emit();
  }

  protected removeChip(chip: SeriesActiveFilterChip): void {
    this.patchFilters.emit(chip.patch);
  }

  protected clearAdvancedFilters(): void {
    this.patchFilters.emit({
      publicationStatus: DEFAULT_SAGA_FILTER_STATE.publicationStatus,
      volumeRange: DEFAULT_SAGA_FILTER_STATE.volumeRange,
      ratingFilter: DEFAULT_SAGA_FILTER_STATE.ratingFilter,
      format: DEFAULT_SAGA_FILTER_STATE.format,
      genres: [],
      author: undefined,
      readingYear: undefined,
      coverFilter: DEFAULT_SAGA_FILTER_STATE.coverFilter,
    });
  }

  protected getStatusLabel(status: SagaFilterStatus): string {
    const labels = this.i18n.t().series.filters;
    switch (status) {
      case 'all':
        return labels.all;
      case 'reading':
        return labels.reading;
      case 'completed':
        return labels.completed;
      case 'pending':
        return labels.pending;
      case 'has-gaps':
        return labels.hasGaps;
      case 'dropped':
        return labels.dropped;
    }
  }

  protected getStatusCount(status: SagaFilterStatus): number {
    const counts = this.statusCounts();
    switch (status) {
      case 'all':
        return counts.all;
      case 'reading':
        return counts.reading;
      case 'completed':
        return counts.completed;
      case 'pending':
        return counts.pending;
      case 'has-gaps':
        return counts.hasGaps;
      case 'dropped':
        return counts.dropped;
    }
  }

  protected getSortLabel(option: SagaSortOption): string {
    const labels = this.i18n.t().series.sortOptions;
    switch (option) {
      case 'recent':
        return labels.recent;
      case 'completed-first':
        return labels.completedFirst;
      case 'progress-desc':
        return labels.progressDesc;
      case 'volumes-desc':
        return labels.volumesDesc;
      case 'volumes-asc':
        return labels.volumesAsc;
      case 'missing-desc':
        return labels.missingDesc;
      case 'pages-desc':
        return labels.pagesDesc;
      case 'rating-desc':
        return labels.ratingDesc;
      case 'title-asc':
        return labels.titleAsc;
      case 'title-desc':
        return labels.titleDesc;
    }
  }
}
