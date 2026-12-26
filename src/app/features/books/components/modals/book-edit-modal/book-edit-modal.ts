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
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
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
import { withAddedBookFormat } from '@domain/books/utils/book-format.utils';
import {
  applyEbookMetadataMergePlan,
  buildEbookAttachment,
  formatEbookFileSize,
} from '../../../utils/ebook-metadata-merge.utils';
import {
  normalizeGenreList,
  normalizeShelfList,
} from '@domain/books/utils/tag-normalization.utils';
import { formatLocalIsoDate } from '@core/utils/date-formatter';
import { shouldAutofocusTextInput } from '@core/utils/device-input.utils';
import { getMaxAllowedIsoDate, getMaxAllowedYear } from '../../../utils/temporal-bounds.utils';
import { BookFormFieldsComponent } from '../../form/book-form-fields/book-form-fields';
import {
  AudiobookAttachConfirmEvent,
  AudiobookAttachModalComponent,
} from '../audiobook-attach-modal/audiobook-attach-modal';
import {
  buildAudiobookAttachment,
  formatAudioDuration,
  formatAudioFileSize,
} from '../../../utils/audiobook-attach.utils';
import {
  EbookAttachConfirmEvent,
  EbookAttachModalComponent,
} from '../ebook-attach-modal/ebook-attach-modal';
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
  private readonly audiobookStorage = inject(AudiobookStorageService);
  private readonly ebookStorage = inject(EbookStorageService);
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
  protected readonly isEbookAttachOpen = signal<boolean>(false);
  protected readonly ebookAttachMode = signal<'attach' | 'replace'>('attach');
  protected readonly isEbookBusy = signal<boolean>(false);
  protected readonly isAudiobookAttachOpen = signal<boolean>(false);
  protected readonly audiobookAttachMode = signal<'attach' | 'replace'>('attach');
  protected readonly isAudiobookBusy = signal<boolean>(false);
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
      this.isEbookAttachOpen() ||
      this.isAudiobookAttachOpen()
    ) {
      return;
    }
    this.cancel();
  }

  protected openEbookAttach(): void {
    this.ebookAttachMode.set('attach');
    this.isEbookAttachOpen.set(true);
  }

  protected async requestReplaceEbook(): Promise<void> {
    const t = this.i18n.t().ebookAttach;
    const confirmed = await this.confirmDialogService.confirm({
      title: t.confirmReplaceTitle,
      message: t.confirmReplaceMessage,
      confirmLabel: t.replaceAction,
      cancelLabel: this.i18n.t().confirmDialog.cancel,
      severity: 'warning',
    });
    if (!confirmed) {
      return;
    }
    this.ebookAttachMode.set('replace');
    this.isEbookAttachOpen.set(true);
  }

  protected async requestRemoveEbook(): Promise<void> {
    const currentBook = this.book();
    if (!currentBook?.ebook || this.isEbookBusy()) {
      return;
    }
    const t = this.i18n.t().ebookAttach;
    const confirmed = await this.confirmDialogService.confirm({
      title: t.confirmRemoveTitle,
      message: t.confirmRemoveMessage,
      confirmLabel: this.i18n.t().confirmDialog.delete,
      cancelLabel: this.i18n.t().confirmDialog.cancel,
      severity: 'danger',
    });
    if (!confirmed) {
      return;
    }
    this.isEbookBusy.set(true);
    try {
      await this.ebookStorage.detachFromBook(currentBook.id);
    } finally {
      this.isEbookBusy.set(false);
    }
  }

  protected closeEbookAttachModal(): void {
    this.isEbookAttachOpen.set(false);
  }

  protected formatEbookSize(bytes: number): string {
    return formatEbookFileSize(bytes);
  }

  protected formatAudioDuration(seconds: number): string {
    return formatAudioDuration(seconds);
  }

  protected formatAudioSize(bytes: number): string {
    return formatAudioFileSize(bytes);
  }

  protected openAudiobookAttach(): void {
    this.audiobookAttachMode.set('attach');
    this.isAudiobookAttachOpen.set(true);
  }

  protected async requestReplaceAudiobook(): Promise<void> {
    const t = this.i18n.t().audiobookAttach;
    const confirmed = await this.confirmDialogService.confirm({
      title: t.confirmReplaceTitle,
      message: t.confirmReplaceMessage,
      confirmLabel: t.replaceAction,
      cancelLabel: this.i18n.t().confirmDialog.cancel,
      severity: 'warning',
    });
    if (!confirmed) return;
    this.audiobookAttachMode.set('replace');
    this.isAudiobookAttachOpen.set(true);
  }

  protected async requestRemoveAudiobook(): Promise<void> {
    const currentBook = this.book();
    if (!currentBook?.audiobook || this.isAudiobookBusy()) return;
    const t = this.i18n.t().audiobookAttach;
    const confirmed = await this.confirmDialogService.confirm({
      title: t.confirmRemoveTitle,
      message: t.confirmRemoveMessage,
      confirmLabel: this.i18n.t().confirmDialog.delete,
      cancelLabel: this.i18n.t().confirmDialog.cancel,
      severity: 'danger',
    });
    if (!confirmed) return;
    this.isAudiobookBusy.set(true);
    try {
      await this.audiobookStorage.detachFromBook(currentBook.id);
    } finally {
      this.isAudiobookBusy.set(false);
    }
  }

  protected closeAudiobookAttachModal(): void {
    this.isAudiobookAttachOpen.set(false);
  }

  protected async onAudiobookAttachConfirmed(event: AudiobookAttachConfirmEvent): Promise<void> {
    const currentBook = this.book();
    this.isAudiobookAttachOpen.set(false);
    if (!currentBook || this.isAudiobookBusy()) return;

    this.isAudiobookBusy.set(true);
    try {
      const now = new Date().toISOString();
      const { trackRecords, metadata, summary } = buildAudiobookAttachment(
        currentBook.id,
        event.tracks,
        { narrator: event.narrator, uploadedAt: now }
      );
      await this.audiobookStorage.saveBundle(trackRecords, metadata);

      const mergedPatch: Partial<Book> = {};
      const formPatch: Record<string, unknown> = {};
      for (const key of event.selectedFields) {
        if (key === 'coverUrl' && event.extracted.coverDataUrl) {
          mergedPatch.coverUrl = event.extracted.coverDataUrl;
          formPatch['coverUrl'] = event.extracted.coverDataUrl;
        } else if (key === 'title' && event.extracted.title) {
          mergedPatch.title = event.extracted.title;
          formPatch['title'] = event.extracted.title;
        } else if (key === 'author' && event.extracted.author) {
          mergedPatch.author = event.extracted.author;
          formPatch['author'] = event.extracted.author;
        } else if (key === 'publicationYear' && event.extracted.publicationYear !== undefined) {
          mergedPatch.publicationYear = event.extracted.publicationYear;
          formPatch['publicationYear'] = String(event.extracted.publicationYear);
          this.providerApprovedYear.set(event.extracted.publicationYear);
        }
      }

      const updatedBook = withAddedBookFormat(
        {
          ...currentBook,
          ...mergedPatch,
          audiobook: summary,
          updatedAt: now,
        },
        'Audiolibro'
      );
      await this.booksService.update(currentBook.id, updatedBook);
      formPatch['format'] = updatedBook.format;
      formPatch['formats'] = updatedBook.formats;
      this.editForm.patchValue(formPatch);
    } finally {
      this.isAudiobookBusy.set(false);
    }
  }

  protected async onEbookAttachConfirmed(event: EbookAttachConfirmEvent): Promise<void> {
    const currentBook = this.book();
    this.isEbookAttachOpen.set(false);
    if (!currentBook || this.isEbookBusy()) {
      return;
    }

    this.isEbookBusy.set(true);
    try {
      const now = new Date().toISOString();
      const { record, summary } = buildEbookAttachment(
        currentBook.id,
        event.file,
        event.extracted,
        now
      );
      await this.ebookStorage.saveFile(record);

      const merged = applyEbookMetadataMergePlan(
        currentBook,
        event.plan,
        event.selectedFields,
        event.extracted
      );

      const updatedBook: Book = withAddedBookFormat(
        {
          ...currentBook,
          ...merged,
          ebook: summary,
          updatedAt: now,
        },
        'Ebook'
      );
      await this.booksService.update(currentBook.id, updatedBook);

      const formPatch: Record<string, unknown> = {
        format: updatedBook.format,
        formats: updatedBook.formats,
      };
      if (merged.title !== undefined && merged.title !== currentBook.title)
        formPatch['title'] = merged.title;
      if (merged.author !== undefined && merged.author !== currentBook.author)
        formPatch['author'] = merged.author;
      if (merged.isbn !== undefined) formPatch['isbn'] = merged.isbn;
      if (merged.publisher !== undefined) formPatch['publisher'] = merged.publisher;
      if (merged.publicationYear !== undefined) {
        formPatch['publicationYear'] = String(merged.publicationYear);
        this.providerApprovedYear.set(merged.publicationYear);
      }
      if (merged.totalPages !== undefined) formPatch['totalPages'] = String(merged.totalPages);
      if (merged.coverUrl !== undefined) formPatch['coverUrl'] = merged.coverUrl;
      if (merged.synopsis !== undefined) formPatch['synopsis'] = merged.synopsis;
      if (merged.notes !== undefined) formPatch['notes'] = merged.notes;
      if (merged.series) {
        formPatch['seriesEnabled'] = true;
        formPatch['seriesName'] = merged.series.name;
        if (merged.series.volumeNumber !== undefined) {
          formPatch['seriesVolumeNumber'] = String(merged.series.volumeNumber);
        }
      }
      if (merged.genre !== undefined) {
        this.selectedGenres.set(normalizeGenreList(merged.genre));
      }
      if (Object.keys(formPatch).length > 0) {
        this.editForm.patchValue(formPatch);
      }
    } finally {
      this.isEbookBusy.set(false);
    }
  }
}
