import {
  ChangeDetectionStrategy,
  Component,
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
import { I18nService } from '@core/i18n/i18n.service';
import { BookMetadataApplyMode, BookMetadataCandidate } from '../../../models/book-metadata.model';
import { BookFormControls, BookFormGroup } from '../../../utils/book-form.utils';
import {
  extractYearFromIsoPrefix,
  getMaxAllowedIsoDate,
  getMaxAllowedYear,
} from '../../../utils/temporal-bounds.utils';
import { BookMetadataLookupComponent } from '../book-metadata-lookup/book-metadata-lookup';
import { BookFormAboutTabComponent } from './tabs/book-form-about-tab';
import { BookFormPublishingTabComponent } from './tabs/book-form-publishing-tab';
import { BookFormAdvancedTabComponent } from './tabs/book-form-advanced-tab';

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
    BookMetadataLookupComponent,
    BookFormAboutTabComponent,
    BookFormPublishingTabComponent,
    BookFormAdvancedTabComponent,
  ],
  templateUrl: './book-form-fields.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class BookFormFieldsComponent {
  protected readonly i18n = inject(I18nService);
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
  private readonly formStateVersion = signal<number>(0);
  private readonly submitAttempted = signal<boolean>(false);
  private readonly aboutTab = viewChild(BookFormAboutTabComponent);
  private readonly publishingTab = viewChild(BookFormPublishingTabComponent);
  private readonly metadataLookup = viewChild(BookMetadataLookupComponent);

  protected readonly tabErrors = computed<Record<BookFormTab, number>>(() => {
    this.formStateVersion();
    const forceShow = this.submitAttempted();
    return {
      about: this.countTabErrors('about', forceShow),
      publishing: this.countTabErrors('publishing', forceShow),
      advanced: this.countTabErrors('advanced', forceShow),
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
    this.aboutTab()?.titleInput()?.nativeElement.focus({ preventScroll: true });
  }

  focusAntiqueYearInput(startDate?: string | null, endDate?: string | null): void {
    const startYear = extractYearFromIsoPrefix(startDate);
    if (startYear !== null && startYear < 1900) {
      this.activeTab.set('about');
      this.aboutTab()?.startDateInput()?.nativeElement.focus({ preventScroll: true });
      return;
    }
    const endYear = extractYearFromIsoPrefix(endDate);
    if (endYear !== null && endYear < 1900) {
      this.activeTab.set('about');
      this.aboutTab()?.endDateInput()?.nativeElement.focus({ preventScroll: true });
      return;
    }
    this.activeTab.set('publishing');
    this.publishingTab()?.publicationYearInput()?.nativeElement.focus({ preventScroll: true });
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
      if (this.countTabErrors(tab, true)) {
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
  protected triggerInlineIsbnLookup(): void {
    void this.metadataLookup()?.triggerIsbnLookup(this.form().controls.isbn.value || '');
  }

  private countTabErrors(tab: BookFormTab, includeUntouched: boolean): number {
    const group = this.form();
    const controls = TAB_CONTROL_MAP[tab];
    const visibleControls = controls.filter((key) => {
      const control = group.controls[key];
      return control.invalid && (includeUntouched || control.touched || control.dirty);
    }).length;
    const showGroupErrors =
      includeUntouched ||
      controls.some((key) => group.controls[key].touched || group.controls[key].dirty);
    const groupErrors = showGroupErrors
      ? TAB_GROUP_ERRORS[tab].filter((key) => group.hasError(key)).length
      : 0;
    return visibleControls + groupErrors;
  }
}
