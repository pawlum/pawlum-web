import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { ConfirmDialogService } from '../../../../../core/services/confirm-dialog.service';
import { SheetPresentationService } from '../../../../../core/services/sheet-presentation.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import { SeriesService } from '@domain/series/services/series.service';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import { Book, BookStatus } from '@domain/books/models/book.model';
import { BookMetadataApplyMode, BookMetadataCandidate } from '../../../models/book-metadata.model';
import { BooksService } from '@domain/books/services/books.service';
import { RatingReminderService } from '@domain/books/services/rating-reminder.service';
import { LucideDynamicIcon, LucideHeadphones } from '@core/icons/lucide-icons';
import {
  applyMetadataCandidateToForm,
  applyStatusAutofillToForm,
  buildBookPayloadFromForm,
  checkAntiqueYearForForm,
  createBookFormGroup,
  getCompletedAutofillValues,
  normalizeTranslatorList,
  patchBookToForm,
} from '../../../utils/book-form.utils';
import {
  normalizeGenreList,
  normalizeShelfList,
} from '@domain/books/utils/tag-normalization.utils';
import { formatLocalIsoDate } from '@core/utils/date-formatter';
import { shouldAutofocusTextInput } from '@core/utils/device-input.utils';
import { getMaxAllowedIsoDate, getMaxAllowedYear } from '../../../utils/temporal-bounds.utils';
import { BookFormFieldsComponent } from '../../form/book-form-fields/book-form-fields';
import { AudiobookAttachModalComponent } from '../audiobook-attach-modal/audiobook-attach-modal';
import { EbookAttachModalComponent } from '../ebook-attach-modal/ebook-attach-modal';
import { BookEditMediaController } from './book-edit-media.controller';
import { IsbnScannerComponent } from '../../form/isbn-scanner/isbn-scanner';

@Component({
  selector: 'app-book-edit-modal',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    AudiobookAttachModalComponent,
    BookFormFieldsComponent,
    EbookAttachModalComponent,
    IsbnScannerComponent,
    LucideDynamicIcon,
  ],
  templateUrl: './book-edit-modal.html',
  styleUrl: './book-edit-modal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape()',
    '(window:beforeunload)': 'handleBeforeUnload($event)',
  },
})
export class BookEditModalComponent implements AfterViewInit, OnDestroy {
  private readonly uiState = inject(UiStateService);
  protected readonly sheetPresentation = inject(SheetPresentationService);
  protected readonly i18n = inject(I18nService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly booksService = inject(BooksService);
  private readonly ratingReminder = inject(RatingReminderService);
  private readonly seriesService = inject(SeriesService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private closeTimerId: ReturnType<typeof setTimeout> | null = null;

  readonly bookId = input.required<string>();
  readonly closed = output<void>();
  readonly saved = output<Book>();

  private readonly formFields = viewChild(BookFormFieldsComponent);

  protected readonly maxAllowedYear = getMaxAllowedYear();
  protected readonly maxAllowedIsoDate = getMaxAllowedIsoDate();
  private readonly providerApprovedYear = signal<number | null>(null);

  protected readonly isSaving = signal<boolean>(false);
  protected readonly isClosing = signal<boolean>(false);
  protected readonly isScannerOpen = signal<boolean>(false);
  protected readonly Headphones = LucideHeadphones;
  protected readonly selectedGenres = signal<string[]>([]);
  protected readonly selectedShelves = signal<string[]>([]);
  protected readonly selectedTranslators = signal<string[]>([]);

  protected readonly book = computed<Book | undefined>(() => {
    return this.booksService.books().find((b) => b.id === this.bookId());
  });

  protected readonly editForm = createBookFormGroup(this.fb, {
    defaultPurchaseCurrency: this.appPreferences.defaultPurchaseCurrency(),
    initialTotalPages: 0,
    requireCurrentPage: true,
    maxAllowedYear: this.maxAllowedYear,
  });

  protected readonly media = new BookEditMediaController(
    this.book,
    this.editForm,
    this.selectedGenres,
    this.providerApprovedYear
  );

  constructor() {
    this.uiState.acquireScrollLock();
    this.destroyRef.onDestroy(() => {
      if (this.closeTimerId !== null) {
        clearTimeout(this.closeTimerId);
        this.closeTimerId = null;
      }
    });

    effect(() => {
      const currentBook = this.book();
      if (currentBook) {
        this.providerApprovedYear.set(currentBook.publicationYear ?? null);
        const completedValues = getCompletedAutofillValues({
          status: currentBook.status,
          totalPages: currentBook.totalPages,
          currentPage: currentBook.currentPage,
          totalChapters: currentBook.totalChapters ?? 0,
          currentChapter: currentBook.currentChapter ?? 0,
          endDate: currentBook.endDate || '',
        });

        patchBookToForm(
          this.editForm,
          currentBook,
          completedValues,
          this.appPreferences.defaultPurchaseCurrency()
        );
        this.selectedGenres.set(normalizeGenreList(currentBook.genre));
        this.selectedShelves.set(normalizeShelfList(currentBook.shelves));
        this.selectedTranslators.set(normalizeTranslatorList(currentBook.translators));
        this.editForm.markAsPristine();
      }
    });
  }

  ngAfterViewInit(): void {
    if (shouldAutofocusTextInput()) {
      queueMicrotask(() => this.formFields()?.focusTitle());
    }
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected openScanner(): void {
    this.isScannerOpen.set(true);
  }

  protected closeScanner(): void {
    this.isScannerOpen.set(false);
  }

  protected onScannerIsbnDetected(isbn: string): void {
    this.isScannerOpen.set(false);
    void this.formFields()?.onIsbnScanned(isbn);
  }

  protected onMetadataCandidateApplied(event: {
    candidate: BookMetadataCandidate;
    applyMode: BookMetadataApplyMode;
  }): void {
    const result = applyMetadataCandidateToForm({
      form: this.editForm,
      currentGenres: this.selectedGenres(),
      candidate: event.candidate,
      applyMode: event.applyMode,
    });
    if (result.nextGenres !== undefined) {
      this.selectedGenres.set(result.nextGenres);
    }
    if (result.approvedYear !== undefined) {
      this.providerApprovedYear.set(result.approvedYear);
    }
  }

  protected async save(): Promise<void> {
    const currentBook = this.book();
    if (!currentBook || this.isSaving()) return;
    if (this.editForm.invalid) {
      this.formFields()?.focusFirstInvalidTab();
      return;
    }

    const status = this.editForm.get('status')?.value as BookStatus | null;
    applyStatusAutofillToForm(this.editForm, status);

    const antiqueCheck = checkAntiqueYearForForm(this.editForm, this.providerApprovedYear());
    if (antiqueCheck.required) {
      const t = this.i18n.t();
      const confirmed = await this.confirmDialogService.confirm({
        title: t.bookForm.antiqueYearConfirmTitle,
        message: t.bookForm.antiqueYearConfirmMessage.replace(
          '{years}',
          antiqueCheck.anomalousYears.join(', ')
        ),
        confirmLabel: t.bookForm.antiqueYearConfirmAction,
        cancelLabel: t.bookForm.antiqueYearCancelAction,
        severity: 'warning',
        suppressibleKey: 'manualAntiqueYear',
        suppressCheckboxLabel: t.confirmDialog.dontAskAgainMinor,
      });
      if (!confirmed) {
        this.formFields()?.focusAntiqueYearInput(antiqueCheck.startDate, antiqueCheck.endDate);
        return;
      }
    }

    this.isSaving.set(true);
    const val = this.editForm.getRawValue();

    const normalizedSeriesKey = normalizeSeriesKey(val.seriesName ?? '');
    const matchedSeries = normalizedSeriesKey
      ? this.seriesService
          .existingSeriesOptions()
          .find((opt) => opt.normalizedKey === normalizedSeriesKey)
      : undefined;
    const sameExistingSeries =
      normalizedSeriesKey &&
      normalizeSeriesKey(currentBook.series?.name ?? '') === normalizedSeriesKey;

    const payload = buildBookPayloadFromForm(this.editForm, {
      genres: this.selectedGenres(),
      shelves: this.selectedShelves(),
      translators: this.selectedTranslators(),
      fallbackLentDate: formatLocalIsoDate(),
      existingSeriesId:
        matchedSeries?.id ?? (sameExistingSeries ? currentBook.series?.id : undefined),
    });

    const updatedBook: Book = {
      ...currentBook,
      ...payload,
      updatedAt: new Date().toISOString(),
    };

    const previousStatus = currentBook.status;
    try {
      await this.booksService.update(currentBook.id, updatedBook);
      this.editForm.markAsPristine();
      this.ratingReminder.notifyBookCompleted(updatedBook, previousStatus);
      this.saved.emit(updatedBook);
      this.closed.emit();
    } catch (error) {
      console.error('[BookEditModal] Failed to update book:', error);
    } finally {
      this.isSaving.set(false);
    }
  }

  protected cancel(): void {
    if (this.isClosing()) {
      return;
    }

    this.isClosing.set(true);
    if (this.closeTimerId !== null) {
      clearTimeout(this.closeTimerId);
    }
    this.closeTimerId = window.setTimeout(() => {
      this.closeTimerId = null;
      this.closed.emit();
    }, 180);
  }

  protected onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) {
      this.cancel();
    }
  }

  protected handleBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.editForm.dirty && !this.isClosing() && !this.isSaving()) {
      event.preventDefault();
    }
  }

  protected handleEscape(): void {
    if (
      this.confirmDialogService.activeDialog() !== null ||
      this.isScannerOpen() ||
      this.media.isEbookAttachOpen() ||
      this.media.isAudiobookAttachOpen()
    ) {
      return;
    }
    this.cancel();
  }
}
