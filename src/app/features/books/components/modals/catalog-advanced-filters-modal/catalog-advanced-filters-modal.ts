import { CatalogAdvancedFiltersRangesComponent } from './catalog-advanced-filters-ranges';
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
  viewChild,
} from '@angular/core';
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
import { normalizeShelfKey } from '@domain/books/utils/tag-normalization.utils';
import { RootGenreGroup } from '@domain/books/utils/genre-taxonomy.utils';
import { CatalogAdvancedFiltersTaxonomyComponent } from './catalog-advanced-filters-taxonomy';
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

@Component({
  selector: 'app-catalog-advanced-filters-modal',
  standalone: true,
  imports: [
    UiSelectComponent,
    CatalogAdvancedFiltersTaxonomyComponent,
    CatalogAdvancedFiltersRangesComponent,
  ],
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

  protected readonly activeSecondaryCount = computed(() =>
    countActiveSecondaryFilters(this.criteria())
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
}
