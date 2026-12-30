import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  LucideDynamicIcon,
  LucideRotateCcw,
  LucideSearch,
  LucideSlidersHorizontal,
  LucideX,
} from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { UiStateService } from '../../../../core/services/ui-state.service';
import {
  GenreFrequencyItem,
  NamedCountOption,
} from '@features/books/components/modals/catalog-advanced-filters-modal/catalog-advanced-filters-modal';
import { normalizeGenreKey } from '@domain/books/utils/tag-normalization.utils';
import {
  DEFAULT_SAGA_FILTER_STATE,
  SagaAggregation,
  SagaCoverFilter,
  SagaFilterState,
  SagaPublicationStatusFilter,
  SagaRatingFilter,
  SagaVolumeRangeFilter,
} from '@domain/series/models/series.model';
import {
  countActiveSagaAdvancedFilters,
  matchesNormalizedSagaSearch,
  matchesSagaAdvancedFilters,
  matchesSagaStatusFilter,
  normalizeSeriesKey,
} from '@domain/series/utils/series.utils';
import { createSheetCloseController } from '@core/utils/sheet-close.utils';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';

const TOP_GENRE_LIMIT = 8;

@Component({
  selector: 'app-series-advanced-filters-modal',
  standalone: true,
  imports: [LucideDynamicIcon, UiSelectComponent],
  templateUrl: './series-advanced-filters-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'contents',
  },
})
export class SeriesAdvancedFiltersModalComponent implements OnInit, OnDestroy {
  protected readonly i18n = inject(I18nService);
  private readonly uiState = inject(UiStateService);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;

  readonly initialState = input.required<SagaFilterState>();
  readonly sagas = input.required<readonly SagaAggregation[]>();
  readonly availableGenres = input<readonly GenreFrequencyItem[]>([]);
  readonly availableAuthors = input<readonly NamedCountOption[]>([]);
  readonly availableFormats = input<readonly NamedCountOption[]>([]);
  readonly availableReadingYears = input<readonly number[]>([]);

  readonly applyFilters = output<Partial<SagaFilterState>>();
  readonly closeModal = output<void>();

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  protected readonly X = LucideX;
  protected readonly SlidersHorizontal = LucideSlidersHorizontal;
  protected readonly Search = LucideSearch;
  protected readonly RotateCcw = LucideRotateCcw;

  protected readonly draft = signal<SagaFilterState>({ ...DEFAULT_SAGA_FILTER_STATE });
  protected readonly genreSearchQuery = signal<string>('');
  protected readonly showAllGenres = signal<boolean>(false);

  protected readonly publicationStatusOptions: readonly SagaPublicationStatusFilter[] = [
    'all',
    'ongoing',
    'completed',
    'hiatus',
    'unset',
  ];

  protected readonly volumeRangeOptions: readonly SagaVolumeRangeFilter[] = [
    'all',
    'short',
    'medium',
    'epic',
  ];

  protected readonly ratingOptions: readonly SagaRatingFilter[] = [
    'all',
    '3',
    '4',
    '4.5',
    'unrated',
  ];

  protected readonly coverOptions: readonly SagaCoverFilter[] = [
    'all',
    'complete-covers',
    'missing-covers',
  ];

  protected readonly draftActiveCount = computed<number>(() =>
    countActiveSagaAdvancedFilters(this.draft())
  );

  protected readonly previewCount = computed<number>(() => {
    const state = this.draft();
    const normalizedQuery = normalizeSeriesKey(state.searchQuery);
    return this.sagas().filter(
      (saga) =>
        matchesNormalizedSagaSearch(saga, normalizedQuery) &&
        matchesSagaStatusFilter(saga, state.status) &&
        matchesSagaAdvancedFilters(saga, state)
    ).length;
  });

  protected readonly filteredGenreItems = computed<readonly GenreFrequencyItem[]>(() => {
    const all = this.availableGenres();
    const query = normalizeGenreKey(this.genreSearchQuery());
    const matching = query
      ? all.filter((item) => normalizeGenreKey(item.tag).includes(query))
      : all;

    if (query || this.showAllGenres() || matching.length <= TOP_GENRE_LIMIT) {
      return matching;
    }

    const selectedKeys = new Set(this.draft().genres.map((g) => normalizeGenreKey(g)));
    const topSlice = matching.slice(0, TOP_GENRE_LIMIT);
    const topKeys = new Set(topSlice.map((item) => normalizeGenreKey(item.tag)));
    const extraSelected = matching.filter(
      (item) =>
        selectedKeys.has(normalizeGenreKey(item.tag)) && !topKeys.has(normalizeGenreKey(item.tag))
    );

    return [...topSlice, ...extraSelected];
  });

  protected readonly canExpandGenres = computed<boolean>(
    () =>
      !normalizeGenreKey(this.genreSearchQuery()) && this.availableGenres().length > TOP_GENRE_LIMIT
  );

  protected readonly applyButtonLabel = computed<string>(() => {
    const count = this.previewCount();
    const labels = this.i18n.t().series.advancedFilters;
    if (count === 1) {
      return labels.showSingleResult;
    }
    return labels.showResults.replace('{{count}}', String(count));
  });

  constructor() {
    effect(() => {
      const state = this.initialState();
      this.draft.set({ ...state, genres: [...state.genres] });
    });
  }

  ngOnInit(): void {
    this.uiState.acquireScrollLock();
    queueMicrotask(() => {
      this.closeButton()?.nativeElement.focus();
    });
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  protected close(): void {
    this.closeController.close(() => this.closeModal.emit());
  }

  protected apply(): void {
    const current = this.draft();
    this.applyFilters.emit({
      publicationStatus: current.publicationStatus,
      volumeRange: current.volumeRange,
      ratingFilter: current.ratingFilter,
      format: current.format,
      genres: [...current.genres],
      author: current.author,
      readingYear: current.readingYear,
      coverFilter: current.coverFilter,
    });
    this.close();
  }

  protected clearDraft(): void {
    const current = this.draft();
    this.draft.set({
      ...DEFAULT_SAGA_FILTER_STATE,
      searchQuery: current.searchQuery,
      status: current.status,
      sort: current.sort,
    });
    this.genreSearchQuery.set('');
  }

  protected setPublicationStatus(publicationStatus: SagaPublicationStatusFilter): void {
    this.draft.update((prev) => ({ ...prev, publicationStatus }));
  }

  protected setVolumeRange(volumeRange: SagaVolumeRangeFilter): void {
    this.draft.update((prev) => ({ ...prev, volumeRange }));
  }

  protected setRatingFilter(ratingFilter: SagaRatingFilter): void {
    this.draft.update((prev) => ({ ...prev, ratingFilter }));
  }

  protected setFormat(format: string): void {
    this.draft.update((prev) => ({ ...prev, format }));
  }

  protected setCoverFilter(coverFilter: SagaCoverFilter): void {
    this.draft.update((prev) => ({ ...prev, coverFilter }));
  }

  protected readonly authorSelectOptions = computed<readonly UiSelectOption[]>(() => [
    { value: '', label: this.i18n.t().series.advancedFilters.authorAll },
    ...this.availableAuthors().map((author) => ({
      value: author.name,
      label: `${author.name} (${author.count})`,
    })),
  ]);

  protected readonly readingYearSelectOptions = computed<readonly UiSelectOption[]>(() => [
    { value: '', label: this.i18n.t().series.advancedFilters.readingYearAll },
    ...this.availableReadingYears().map((year) => ({
      value: String(year),
      label: String(year),
    })),
  ]);

  protected onAuthorChange(value: string): void {
    this.draft.update((prev) => ({ ...prev, author: value || undefined }));
  }

  protected onReadingYearChange(raw: string): void {
    const parsed = raw ? Number(raw) : undefined;
    this.draft.update((prev) => ({
      ...prev,
      readingYear: parsed !== undefined && Number.isFinite(parsed) ? parsed : undefined,
    }));
  }

  protected onGenreSearchInput(event: Event): void {
    this.genreSearchQuery.set((event.target as HTMLInputElement).value);
  }

  protected toggleShowAllGenres(): void {
    this.showAllGenres.update((v) => !v);
  }

  protected isGenreSelected(tag: string): boolean {
    const targetKey = normalizeGenreKey(tag);
    return this.draft().genres.some((g) => normalizeGenreKey(g) === targetKey);
  }

  protected toggleGenre(tag: string): void {
    const targetKey = normalizeGenreKey(tag);
    this.draft.update((prev) => {
      const exists = prev.genres.some((g) => normalizeGenreKey(g) === targetKey);
      const nextGenres = exists
        ? prev.genres.filter((g) => normalizeGenreKey(g) !== targetKey)
        : [...prev.genres, tag];
      return { ...prev, genres: nextGenres };
    });
  }

  protected getPublicationStatusLabel(option: SagaPublicationStatusFilter): string {
    const adv = this.i18n.t().series.advancedFilters;
    const pub = this.i18n.t().crossFeature.publicationStatus;
    switch (option) {
      case 'all':
        return adv.publicationStatusAll;
      case 'ongoing':
        return pub.ongoing;
      case 'completed':
        return pub.completed;
      case 'hiatus':
        return pub.hiatus;
      case 'unset':
        return adv.publicationStatusUnset;
    }
  }

  protected getVolumeRangeLabel(option: SagaVolumeRangeFilter): string {
    const adv = this.i18n.t().series.advancedFilters;
    switch (option) {
      case 'all':
        return adv.volumeRangeAll;
      case 'short':
        return adv.volumeRangeShort;
      case 'medium':
        return adv.volumeRangeMedium;
      case 'epic':
        return adv.volumeRangeEpic;
    }
  }

  protected getRatingLabel(option: SagaRatingFilter): string {
    const adv = this.i18n.t().series.advancedFilters;
    switch (option) {
      case 'all':
        return adv.ratingAll;
      case '3':
        return adv.rating3Plus;
      case '4':
        return adv.rating4Plus;
      case '4.5':
        return adv.rating45Plus;
      case 'unrated':
        return adv.ratingUnrated;
    }
  }

  protected getCoverLabel(option: SagaCoverFilter): string {
    const adv = this.i18n.t().series.advancedFilters;
    switch (option) {
      case 'all':
        return adv.coverFilterAll;
      case 'complete-covers':
        return adv.coverFilterComplete;
      case 'missing-covers':
        return adv.coverFilterMissing;
    }
  }

  protected getFormatDisplayName(format: string): string {
    const formats = this.i18n.t().bookForm.formats;
    const normalized = format.trim().toLowerCase();
    if (normalized === 'physical') {
      return formats.physical;
    }
    if (normalized === 'ebook') {
      return formats.ebook;
    }
    if (normalized === 'audiobook') {
      return formats.audiobook;
    }
    return format;
  }
}
