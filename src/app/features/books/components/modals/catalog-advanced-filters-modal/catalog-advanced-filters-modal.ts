import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  LucideChevronDown,
  LucideChevronUp,
  LucideFilter,
  LucideRotateCcw,
  LucideSearch,
  LucideStar,
  LucideX,
} from '../../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import { createSheetCloseController } from '../../../../../core/utils/sheet-close.utils';
import { BookFormat } from '@domain/books/models/book.model';
import {
  CatalogCoverFilter,
  CatalogFilterCriteria,
  CatalogMetadataFilter,
  CatalogSagaScope,
} from '../../../models/catalog-filter.model';
import { countActiveSecondaryFilters } from '../../../services/catalog-filter.service';
import { normalizeGenreKey, normalizeShelfKey } from '@domain/books/utils/tag-normalization.utils';
import {
  parseRootGenreToken,
  resolveRootGenreId,
  toRootGenreToken,
  type RootGenreGroup,
  type RootGenreSubgenre,
} from '@domain/books/utils/genre-taxonomy.utils';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';

export interface GenreFrequencyItem {
  tag: string;
  count: number;
}

export interface NamedCountOption {
  name: string;
  count: number;
}

export interface SeriesFilterOption {
  id: string;
  name: string;
  count: number;
}

export interface PublicationYearBounds {
  min?: number;
  max?: number;
}

interface PagePreset {
  key: 'under200' | '200to400' | '400to600' | 'over600';
  min?: number;
  max?: number;
}

const DEFAULT_GENRE_LIMIT = 8;

@Component({
  selector: 'app-catalog-advanced-filters-modal',
  standalone: true,
  imports: [CommonModule, UiSelectComponent],
  templateUrl: './catalog-advanced-filters-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'close()',
  },
})
export class CatalogAdvancedFiltersModalComponent implements OnDestroy {
  private readonly uiState = inject(UiStateService);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;
  protected readonly i18n = inject(I18nService);

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  // Inputs
  readonly criteria = input.required<CatalogFilterCriteria>();
  readonly filteredBooksCount = input.required<number>();
  readonly availableFormats = input<string[]>(['Físico', 'Ebook', 'Audiolibro']);
  readonly genreFrequencyList = input<GenreFrequencyItem[]>([]);
  readonly rootGenreGroups = input<RootGenreGroup[]>([]);
  readonly shelfFrequencyList = input<GenreFrequencyItem[]>([]);
  readonly availablePublishers = input<NamedCountOption[]>([]);
  readonly availableReadingYears = input<number[]>([]);
  readonly availableSeriesOptions = input<SeriesFilterOption[]>([]);
  readonly publicationYearBounds = input<PublicationYearBounds>({});

  // Outputs
  readonly criteriaChange = output<Partial<CatalogFilterCriteria>>();
  readonly resetFilters = output<void>();
  readonly closed = output<void>();

  // Internal UI state
  protected readonly genreSearchQuery = signal<string>('');
  protected readonly showAllGenres = signal<boolean>(false);
  protected readonly genreViewMode = signal<'grouped' | 'raw'>('grouped');

  // Icons
  protected readonly Filter = LucideFilter;
  protected readonly X = LucideX;
  protected readonly Star = LucideStar;
  protected readonly Search = LucideSearch;
  protected readonly ChevronDown = LucideChevronDown;
  protected readonly ChevronUp = LucideChevronUp;
  protected readonly RotateCcw = LucideRotateCcw;

  protected readonly ratingOptions: readonly { value: number; label: string }[] = [
    { value: 0, label: '' },
    { value: 3, label: '3+' },
    { value: 4, label: '4+' },
    { value: 4.5, label: '4.5+' },
    { value: 5, label: '5' },
  ];

  protected readonly pagePresets: readonly PagePreset[] = [
    { key: 'under200', min: undefined, max: 199 },
    { key: '200to400', min: 200, max: 400 },
    { key: '400to600', min: 400, max: 600 },
    { key: 'over600', min: 600, max: undefined },
  ];

  protected readonly activeSecondaryCount = computed(() =>
    countActiveSecondaryFilters(this.criteria())
  );

  protected readonly hasRootGenreGroups = computed(() => this.rootGenreGroups().length > 0);

  protected readonly isGroupedGenreMode = computed(
    () => this.hasRootGenreGroups() && this.genreViewMode() === 'grouped'
  );

  protected readonly activeGenreDisplayList = computed<
    Array<{ token: string; label: string; count: number }>
  >(() => {
    if (this.isGroupedGenreMode()) {
      return this.rootGenreGroups().map((group) => ({
        token: group.token,
        label: group.label,
        count: group.bookCount,
      }));
    }
    return this.genreFrequencyList().map((item) => ({
      token: item.tag,
      label: item.tag,
      count: item.count,
    }));
  });

  protected readonly showGenreSearch = computed(
    () => this.activeGenreDisplayList().length > DEFAULT_GENRE_LIMIT
  );

  protected readonly visibleGenreItems = computed<
    Array<{ token: string; label: string; count: number }>
  >(() => {
    const all = this.activeGenreDisplayList();
    const query = normalizeGenreKey(this.genreSearchQuery());
    if (query) {
      return all.filter(
        (item) =>
          normalizeGenreKey(item.label).includes(query) ||
          normalizeGenreKey(item.token).includes(query)
      );
    }

    if (this.showAllGenres() || all.length <= DEFAULT_GENRE_LIMIT) {
      return all;
    }

    const top = all.slice(0, DEFAULT_GENRE_LIMIT);
    const topKeys = new Set(top.map((item) => normalizeGenreKey(item.token)));
    const selectedKeys = new Set(this.criteria().genres.map((g) => normalizeGenreKey(g)));
    const extraSelected = all.filter((item) => {
      const key = normalizeGenreKey(item.token);
      return selectedKeys.has(key) && !topKeys.has(key);
    });

    return [...top, ...extraSelected];
  });

  protected readonly visibleGenres = computed<GenreFrequencyItem[]>(() =>
    this.visibleGenreItems().map((item) => ({ tag: item.token, count: item.count }))
  );

  protected readonly activeSubgenreGroups = computed<RootGenreGroup[]>(() => {
    if (!this.isGroupedGenreMode()) return [];
    const selected = this.criteria().genres;
    if (selected.length === 0) return [];

    const activeRootIds = new Set<string>();
    for (const token of selected) {
      const rootId = parseRootGenreToken(token) ?? resolveRootGenreId(token);
      if (rootId) {
        activeRootIds.add(toRootGenreToken(rootId));
      }
    }
    if (activeRootIds.size === 0) return [];

    return this.rootGenreGroups().filter(
      (group) =>
        group.rootId !== null &&
        activeRootIds.has(toRootGenreToken(group.rootId)) &&
        group.subgenres.length > 1
    );
  });

  protected readonly showAllGenresToggle = computed(
    () =>
      this.activeGenreDisplayList().length > DEFAULT_GENRE_LIMIT && !this.genreSearchQuery().trim()
  );

  protected readonly showSeriesDropdown = computed(
    () => this.criteria().sagaScope !== 'standalone' && this.availableSeriesOptions().length > 0
  );

  constructor() {
    this.uiState.acquireScrollLock();
    afterNextRender(() => {
      this.closeButton()?.nativeElement.focus();
    });
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected close(): void {
    this.closeController.close(() => {
      this.closed.emit();
    });
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  protected onFormatSelect(format: BookFormat['name'] | 'all'): void {
    this.criteriaChange.emit({ format });
  }

  protected onRatingSelect(minRating: number): void {
    this.criteriaChange.emit({ minRating });
  }

  protected onGenreSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.genreSearchQuery.set(target.value);
  }

  protected clearGenreSearch(): void {
    this.genreSearchQuery.set('');
  }

  protected toggleShowAllGenres(): void {
    this.showAllGenres.update((expanded) => !expanded);
  }

  protected clearAllGenres(): void {
    this.criteriaChange.emit({ genres: [] });
  }

  protected setGenreViewMode(mode: 'grouped' | 'raw'): void {
    this.genreViewMode.set(mode);
    this.genreSearchQuery.set('');
  }

  protected onGenreToggle(genre: string): void {
    const normalizedTarget = normalizeGenreKey(genre);
    const current = this.criteria().genres;
    const exists = current.some((g) => normalizeGenreKey(g) === normalizedTarget);
    const targetRootId = parseRootGenreToken(genre);

    if (targetRootId) {
      const rootToken = toRootGenreToken(targetRootId);
      const next = exists
        ? current.filter((g) => normalizeGenreKey(g) !== normalizeGenreKey(rootToken))
        : [
            ...current.filter((g) => {
              const gRoot = parseRootGenreToken(g) ?? resolveRootGenreId(g);
              return gRoot !== targetRootId;
            }),
            rootToken,
          ];
      this.criteriaChange.emit({ genres: next });
      return;
    }

    const updated = exists
      ? current.filter((g) => normalizeGenreKey(g) !== normalizedTarget)
      : [...current, genre];
    this.criteriaChange.emit({ genres: updated });
  }

  protected onSubgenreToggle(group: RootGenreGroup, sub: RootGenreSubgenre): void {
    const current = this.criteria().genres;
    const subKey = normalizeGenreKey(sub.tag);
    const rootTokenKey = group.rootId ? normalizeGenreKey(toRootGenreToken(group.rootId)) : '';
    const hasSub = current.some((g) => normalizeGenreKey(g) === subKey);

    if (hasSub) {
      const withoutSub = current.filter((g) => normalizeGenreKey(g) !== subKey);
      this.criteriaChange.emit({ genres: withoutSub });
      return;
    }

    // Replace parent root token with the narrowed raw subgenre so filter precision tightens immediately.
    const withoutParentRoot = rootTokenKey
      ? current.filter((g) => normalizeGenreKey(g) !== rootTokenKey)
      : current;
    this.criteriaChange.emit({ genres: [...withoutParentRoot, sub.tag] });
  }

  protected isGenreSelected(genre: string): boolean {
    const normalizedTarget = normalizeGenreKey(genre);
    if (this.criteria().genres.some((g) => normalizeGenreKey(g) === normalizedTarget)) {
      return true;
    }
    const targetRootId = parseRootGenreToken(genre);
    if (targetRootId && this.isGroupedGenreMode()) {
      return this.criteria().genres.some((g) => {
        if (parseRootGenreToken(g) !== null) return false;
        return resolveRootGenreId(g) === targetRootId;
      });
    }
    return false;
  }

  protected isSubgenreSelected(sub: RootGenreSubgenre): boolean {
    const subKey = normalizeGenreKey(sub.tag);
    return this.criteria().genres.some((g) => normalizeGenreKey(g) === subKey);
  }

  protected onSagaScopeSelect(sagaScope: CatalogSagaScope): void {
    if (sagaScope === 'standalone') {
      this.criteriaChange.emit({ sagaScope, seriesId: undefined });
      return;
    }
    this.criteriaChange.emit({ sagaScope });
  }

  protected readonly seriesSelectOptions = computed<readonly UiSelectOption[]>(() => [
    { value: '', label: this.i18n.t().catalog.advancedModal.seriesSelectAll },
    ...this.availableSeriesOptions().map((series) => ({
      value: series.id,
      label: `${series.name} (${series.count})`,
    })),
  ]);

  protected readonly metadataSelectOptions = computed<readonly UiSelectOption[]>(() => {
    const m = this.i18n.t().catalog.advancedModal;
    return [
      { value: 'all', label: m.metadataAll },
      { value: 'missing-isbn', label: m.metadataMissingIsbn },
      { value: 'missing-publisher', label: m.metadataMissingPublisher },
      { value: 'missing-year', label: m.metadataMissingYear },
      { value: 'missing-pages', label: m.metadataMissingPages },
      { value: 'unrated', label: m.metadataUnrated },
      { value: 'has-notes', label: m.metadataHasNotes },
    ];
  });

  protected readonly readingYearSelectOptions = computed<readonly UiSelectOption[]>(() => [
    { value: '', label: this.i18n.t().catalog.advancedModal.readingYearAll },
    ...this.availableReadingYears().map((year) => ({
      value: String(year),
      label: String(year),
    })),
  ]);

  protected readonly publisherSelectOptions = computed<readonly UiSelectOption[]>(() => [
    { value: '', label: this.i18n.t().catalog.advancedModal.publisherAll },
    ...this.availablePublishers().map((pub) => ({
      value: pub.name,
      label: `${pub.name} (${pub.count})`,
    })),
  ]);

  protected onSeriesChange(value: string): void {
    this.criteriaChange.emit({ seriesId: value || undefined });
  }

  protected onCoverFilterSelect(coverFilter: CatalogCoverFilter): void {
    this.criteriaChange.emit({ coverFilter });
  }

  protected onMetadataFilterChange(value: string): void {
    this.criteriaChange.emit({ metadataFilter: value as CatalogMetadataFilter });
  }

  protected onLentOnlyToggle(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.criteriaChange.emit({ lentOnly: target.checked });
  }

  protected clearShelvesFilter(): void {
    this.criteriaChange.emit({ shelves: [] });
  }

  protected onShelfToggle(shelf: string): void {
    const normalizedTarget = normalizeShelfKey(shelf);
    const current = this.criteria().shelves ?? [];
    const exists = current.some((s) => normalizeShelfKey(s) === normalizedTarget);
    const updated = exists
      ? current.filter((s) => normalizeShelfKey(s) !== normalizedTarget)
      : [...current, shelf];
    this.criteriaChange.emit({ shelves: updated });
  }

  protected isShelfSelected(shelf: string): boolean {
    const normalizedTarget = normalizeShelfKey(shelf);
    return (this.criteria().shelves ?? []).some((s) => normalizeShelfKey(s) === normalizedTarget);
  }

  protected onPubYearMinInput(event: Event): void {
    const value = this.parseOptionalInt((event.target as HTMLInputElement).value);
    this.criteriaChange.emit({ publicationYearMin: value });
  }

  protected onPubYearMaxInput(event: Event): void {
    const value = this.parseOptionalInt((event.target as HTMLInputElement).value);
    this.criteriaChange.emit({ publicationYearMax: value });
  }

  protected onReadingYearChange(value: string): void {
    const readingYear = this.parseOptionalInt(value);
    this.criteriaChange.emit({ readingYear });
  }

  protected onPagesMinInput(event: Event): void {
    const value = this.parseOptionalInt((event.target as HTMLInputElement).value);
    this.criteriaChange.emit({ pagesMin: value });
  }

  protected onPagesMaxInput(event: Event): void {
    const value = this.parseOptionalInt((event.target as HTMLInputElement).value);
    this.criteriaChange.emit({ pagesMax: value });
  }

  protected isPagePresetActive(preset: PagePreset): boolean {
    const c = this.criteria();
    return c.pagesMin === preset.min && c.pagesMax === preset.max;
  }

  protected onPagePresetSelect(preset: PagePreset): void {
    if (this.isPagePresetActive(preset)) {
      this.criteriaChange.emit({ pagesMin: undefined, pagesMax: undefined });
      return;
    }
    this.criteriaChange.emit({ pagesMin: preset.min, pagesMax: preset.max });
  }

  protected getPagePresetLabel(preset: PagePreset): string {
    const m = this.i18n.t().catalog.advancedModal;
    switch (preset.key) {
      case 'under200':
        return m.pagesUnder200;
      case '200to400':
        return m.pages200To400;
      case '400to600':
        return m.pages400To600;
      case 'over600':
        return m.pagesOver600;
    }
  }

  protected onPublisherChange(value: string): void {
    this.criteriaChange.emit({ publisher: value || undefined });
  }

  protected onClearAll(): void {
    this.resetFilters.emit();
  }

  protected getResultsLabel(): string {
    const count = this.filteredBooksCount();
    const m = this.i18n.t().catalog.advancedModal;
    if (count === 1) {
      return m.showResultsSingle;
    }
    return m.showResults.replace('{count}', String(count));
  }

  protected getShowAllGenresLabel(): string {
    return this.i18n
      .t()
      .catalog.advancedModal.genresShowAll.replace(
        '{count}',
        String(this.activeGenreDisplayList().length)
      );
  }

  private parseOptionalInt(raw: string): number | undefined {
    const trimmed = raw.trim();
    if (!trimmed) {
      return undefined;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return undefined;
    }
    return parsed;
  }
}
