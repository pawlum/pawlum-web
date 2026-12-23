import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { ExistingSeriesOption, SeriesService } from '@domain/series/services/series.service';
import { BooksService } from '@domain/books/services/books.service';
import { normalizeShelfList } from '@domain/books/utils/tag-normalization.utils';
import { BookMetadataApplyMode, BookMetadataCandidate } from '../../../models/book-metadata.model';
import {
  BookOwnershipStatus,
  BookStatus,
  LiteraryCategory,
  SUPPORTED_PURCHASE_CURRENCIES,
} from '@domain/books/models/book.model';
import {
  canonicalizeBookFormat,
  deduplicateBookFormats,
} from '@domain/books/utils/book-format.utils';
import {
  BOOK_OWNERSHIP_STATUS_VALUES,
  BOOK_STATUS_VALUES,
  BookFormControls,
  BookFormGroup,
  MAX_BOOK_TRANSLATORS_COUNT,
  applySeriesInputToForm,
  applySeriesOptionToForm,
  applyStatusAutofillToForm,
  extractFormFormats,
  normalizeTranslatorList,
} from '../../../utils/book-form.utils';
import {
  extractYearFromIsoPrefix,
  getMaxAllowedIsoDate,
  getMaxAllowedYear,
} from '../../../utils/temporal-bounds.utils';
import { BookMetadataLookupComponent } from '../book-metadata-lookup/book-metadata-lookup';
import { CoverPickerComponent } from '../cover-picker/cover-picker';
import { TagChipsInputComponent } from '../tag-chips-input/tag-chips-input';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';

export type BookFormTab = 'about' | 'publishing' | 'advanced';

const TAB_CONTROL_MAP: Readonly<Record<BookFormTab, readonly (keyof BookFormControls)[]>> = {
  about: [
    'coverUrl',
    'title',
    'author',
    'status',
    'discardReason',
    'format',
    'formats',
    'totalPages',
    'currentPage',
    'totalChapters',
    'currentChapter',
    'totalCharacters',
    'rating',
    'startDate',
    'endDate',
    'synopsis',
    'notes',
  ],
  publishing: [
    'publisher',
    'publicationYear',
    'seriesEnabled',
    'seriesName',
    'seriesVolumeNumber',
    'language',
    'isbn',
    'asin',
  ],
  advanced: [
    'literaryCategory',
    'ownershipStatus',
    'purchasePrice',
    'purchaseCurrency',
    'purchaseDate',
    'loanEnabled',
    'loanBorrower',
    'loanLentDate',
    'loanNotes',
  ],
};

const TAB_GROUP_ERRORS: Readonly<Record<BookFormTab, readonly string[]>> = {
  about: ['currentPageExceedsTotal', 'startDateExceedsMaxYear', 'endDateExceedsMaxYear'],
  publishing: [],
  advanced: ['purchaseDateExceedsMaxYear'],
};

@Component({
  selector: 'app-book-form-fields',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    CoverPickerComponent,
    BookMetadataLookupComponent,
    TagChipsInputComponent,
    UiSelectComponent,
  ],
  templateUrl: './book-form-fields.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
})
export class BookFormFieldsComponent {
  protected readonly i18n = inject(I18nService);
  private readonly seriesService = inject(SeriesService);
  private readonly booksService = inject(BooksService);

  readonly form = input.required<BookFormGroup>();
  readonly mode = input.required<'create' | 'edit'>();
  readonly idPrefix = input.required<'create' | 'edit'>();
  readonly currentBookId = input<string | undefined>(undefined);
  readonly selectedGenres = model<string[]>([]);
  readonly selectedShelves = model<string[]>([]);
  readonly selectedTranslators = model<string[]>([]);
  readonly maxAllowedYear = input<number>(getMaxAllowedYear());
  readonly maxAllowedIsoDate = input<string>(getMaxAllowedIsoDate());

  readonly scanRequested = output<void>();
  readonly candidateApplied = output<{
    candidate: BookMetadataCandidate;
    applyMode: BookMetadataApplyMode;
  }>();
  readonly reconsiderDuplicateRequested = output<string>();

  readonly activeTab = signal<BookFormTab>('about');
  protected readonly tabs: readonly BookFormTab[] = ['about', 'publishing', 'advanced'];
  protected readonly maxTranslatorsCount = MAX_BOOK_TRANSLATORS_COUNT;
  private readonly formStateVersion = signal<number>(0);
  private readonly submitAttempted = signal<boolean>(false);

  private readonly titleInput = viewChild<ElementRef<HTMLInputElement>>('titleInput');
  private readonly publicationYearInput =
    viewChild<ElementRef<HTMLInputElement>>('publicationYearInput');
  private readonly startDateInput = viewChild<ElementRef<HTMLInputElement>>('startDateInput');
  private readonly endDateInput = viewChild<ElementRef<HTMLInputElement>>('endDateInput');
  private readonly metadataLookup = viewChild(BookMetadataLookupComponent);

  protected readonly statusValues = BOOK_STATUS_VALUES;
  protected readonly ownershipValues = BOOK_OWNERSHIP_STATUS_VALUES;
  protected readonly formatOptions = ['Físico', 'Ebook', 'Audiolibro'] as const;
  protected readonly currencyOptions: readonly UiSelectOption[] = SUPPORTED_PURCHASE_CURRENCIES.map(
    (code) => ({ value: code, label: code })
  );
  protected readonly existingSeriesOptions = this.seriesService.existingSeriesOptions;

  protected readonly existingShelfSuggestions = computed(() => {
    const raw: string[] = [];
    for (const book of this.booksService.books()) {
      if (book.shelves?.length) {
        raw.push(...book.shelves);
      }
    }
    return normalizeShelfList(raw);
  });

  protected readonly existingTranslatorSuggestions = computed(() => {
    const raw: string[] = [];
    for (const book of this.booksService.books()) {
      if (book.translators?.length) {
        raw.push(...book.translators);
      }
    }
    return normalizeTranslatorList(raw);
  });

  protected readonly quickPickSeriesOptions = computed(() =>
    this.existingSeriesOptions().slice(0, 5)
  );

  protected readonly tabErrors = computed<Record<BookFormTab, boolean>>(() => {
    this.formStateVersion();
    const forceShow = this.submitAttempted();
    return {
      about: this.isTabInvalid('about', forceShow),
      publishing: this.isTabInvalid('publishing', forceShow),
      advanced: this.isTabInvalid('advanced', forceShow),
    };
  });

  constructor() {
    effect((onCleanup) => {
      const group = this.form();
      const bump = () => this.formStateVersion.update((v) => v + 1);
      bump();
      const statusSub = group.statusChanges.subscribe(bump);
      const valueSub = group.valueChanges.subscribe(bump);
      onCleanup(() => {
        statusSub.unsubscribe();
        valueSub.unsubscribe();
      });
    });
  }

  selectTab(tab: BookFormTab): void {
    this.activeTab.set(tab);
  }

  focusTitle(): void {
    this.activeTab.set('about');
    this.titleInput()?.nativeElement.focus({ preventScroll: true });
  }

  focusAntiqueYearInput(startDate?: string | null, endDate?: string | null): void {
    const startYear = extractYearFromIsoPrefix(startDate);
    if (startYear !== null && startYear < 1900) {
      this.activeTab.set('about');
      this.startDateInput()?.nativeElement.focus({ preventScroll: true });
      return;
    }
    const endYear = extractYearFromIsoPrefix(endDate);
    if (endYear !== null && endYear < 1900) {
      this.activeTab.set('about');
      this.endDateInput()?.nativeElement.focus({ preventScroll: true });
      return;
    }
    this.activeTab.set('publishing');
    this.publicationYearInput()?.nativeElement.focus({ preventScroll: true });
  }

  /**
   * Marks form controls touched and switches to the first tab containing validation errors.
   */
  focusFirstInvalidTab(): BookFormTab | null {
    const group = this.form();
    this.submitAttempted.set(true);
    group.markAllAsTouched();
    this.formStateVersion.update((v) => v + 1);

    for (const tab of this.tabs) {
      if (this.isTabInvalid(tab, true)) {
        this.activeTab.set(tab);
        return tab;
      }
    }
    return null;
  }

  triggerIsbnLookup(isbn: string): Promise<void> {
    return this.metadataLookup()?.triggerIsbnLookup(isbn) ?? Promise.resolve();
  }

  triggerQueryLookup(query: string): Promise<void> {
    return this.metadataLookup()?.triggerQueryLookup(query) ?? Promise.resolve();
  }

  onIsbnScanned(isbn: string): Promise<void> {
    return this.metadataLookup()?.onIsbnScanned(isbn) ?? Promise.resolve();
  }

  protected getTabLabel(tab: BookFormTab): string {
    return this.i18n.t().bookForm.tabs[tab];
  }

  protected readonly statusSelectOptions = computed<readonly UiSelectOption[]>(() =>
    this.statusValues.map((statusValue) => ({
      value: statusValue,
      label: this.i18n.t().status[statusValue],
    }))
  );

  protected readonly ownershipSelectOptions = computed<readonly UiSelectOption[]>(() => {
    const labels = this.i18n.t().bookForm.ownershipStatuses;
    return [
      { value: '', label: labels.unspecified },
      ...this.ownershipValues.map((status) => ({
        value: status,
        label: labels[status],
      })),
    ];
  });

  protected onStatusSelectChange(value: string): void {
    const status = value as BookStatus;
    this.form().controls.status.setValue(status);
    this.onStatusChange(status);
  }

  protected onStatusChange(status: BookStatus): void {
    applyStatusAutofillToForm(this.form(), status, this.mode() === 'edit');
  }

  protected onLiteraryCategoryChange(category: LiteraryCategory | ''): void {
    const control = this.form().controls.literaryCategory;
    control.setValue(category);
    control.markAsDirty();
    control.markAsTouched();
  }

  protected onOwnershipSelectChange(value: string): void {
    const control = this.form().controls.ownershipStatus;
    control.setValue(value as BookOwnershipStatus | '');
    control.markAsDirty();
    control.markAsTouched();
  }

  protected onCurrencySelectChange(value: string): void {
    const control = this.form().controls.purchaseCurrency;
    control.setValue(value.trim().toUpperCase());
    control.markAsDirty();
    control.markAsTouched();
  }

  protected get discardReasonPresets(): readonly string[] {
    const presets = this.i18n.t().bookForm.discardReasonPresets;
    return [presets.discontinuedSaga, presets.noLongerInterested, presets.notForMe];
  }

  protected applyDiscardReasonPreset(preset: string): void {
    const control = this.form().controls.discardReason;
    const current = (control.value ?? '').trim();
    if (!current || this.discardReasonPresets.includes(current)) {
      control.setValue(preset);
      control.markAsDirty();
      control.markAsTouched();
    }
  }

  protected onSeriesNameInput(rawName: string): void {
    applySeriesInputToForm(this.form(), rawName, this.existingSeriesOptions());
  }

  protected selectSeriesOption(option: ExistingSeriesOption): void {
    applySeriesOptionToForm(this.form(), option);
  }

  protected onCoverUrlChange(coverUrl: string): void {
    this.form().controls.coverUrl.setValue(coverUrl);
  }

  protected isFormatSelected(canonicalFormat: string): boolean {
    const { formats } = extractFormFormats(
      this.form().controls.formats.value,
      this.form().controls.format.value
    );
    return formats.some(
      (fmt) => canonicalizeBookFormat(fmt).toLowerCase() === canonicalFormat.toLowerCase()
    );
  }

  protected toggleFormat(canonicalFormat: string): void {
    const { formats } = extractFormFormats(
      this.form().controls.formats.value,
      this.form().controls.format.value
    );
    const key = canonicalFormat.toLowerCase();
    const exists = formats.some((fmt) => canonicalizeBookFormat(fmt).toLowerCase() === key);

    let nextFormats: string[];
    if (exists) {
      if (formats.length <= 1) {
        return;
      }
      nextFormats = formats.filter((fmt) => canonicalizeBookFormat(fmt).toLowerCase() !== key);
    } else {
      nextFormats = deduplicateBookFormats([...formats, canonicalFormat]);
    }

    const primary = nextFormats[0] ?? 'Físico';
    this.form().patchValue({
      formats: nextFormats,
      format: primary,
    });
    this.form().controls.formats.markAsDirty();
    this.form().controls.formats.markAsTouched();
    this.form().controls.format.markAsDirty();
  }

  protected getFormatOptionLabel(canonicalFormat: 'Físico' | 'Ebook' | 'Audiolibro'): string {
    const formats = this.i18n.t().bookForm.formats;
    switch (canonicalFormat) {
      case 'Físico':
        return formats.physical;
      case 'Ebook':
        return formats.ebook;
      case 'Audiolibro':
        return formats.audiobook;
    }
  }

  protected triggerInlineIsbnLookup(): void {
    void this.metadataLookup()?.triggerIsbnLookup(this.form().controls.isbn.value || '');
  }

  private isTabInvalid(tab: BookFormTab, includeUntouched: boolean): boolean {
    const group = this.form();
    const controls = TAB_CONTROL_MAP[tab];
    for (const key of controls) {
      const ctrl = group.controls[key];
      if (ctrl.invalid && (includeUntouched || ctrl.touched || ctrl.dirty)) {
        return true;
      }
    }

    const groupErrors = TAB_GROUP_ERRORS[tab];
    for (const errKey of groupErrors) {
      if (group.hasError(errKey)) {
        if (includeUntouched) {
          return true;
        }
        if (controls.some((key) => group.controls[key].touched || group.controls[key].dirty)) {
          return true;
        }
      }
    }

    return false;
  }
}
