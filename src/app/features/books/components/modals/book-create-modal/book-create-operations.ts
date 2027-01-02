import { inject, OutputEmitterRef, Signal, signal } from '@angular/core';
import { Router } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
import { UiStateService } from '@core/services/ui-state.service';
import { formatLocalIsoDate } from '@core/utils/date-formatter';
import { Book, BookStatus } from '@domain/books/models/book.model';
import { EbookExtractedMetadata } from '@domain/books/models/ebook.model';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { SeriesService } from '@domain/series/services/series.service';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import {
  BookFormGroup,
  applyStatusAutofillToForm,
  buildBookPayloadFromForm,
  checkAntiqueYearForForm,
} from '../../../utils/book-form.utils';
import { buildEbookAttachment } from '../../../utils/ebook-metadata-merge.utils';
import { BookFormFieldsComponent } from '../../form/book-form-fields/book-form-fields';

export class BookCreateOperations {
  private readonly i18n = inject(I18nService);
  private readonly uiState = inject(UiStateService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly booksService = inject(BooksService);
  private readonly ebookStorage = inject(EbookStorageService);
  private readonly seriesService = inject(SeriesService);
  private readonly router = inject(Router);
  readonly isSaving = signal(false);
  constructor(
    private readonly createForm: BookFormGroup,
    private readonly formFields: Signal<BookFormFieldsComponent | undefined>,
    private readonly providerApprovedYear: Signal<number | null>,
    private readonly selectedGenres: Signal<string[]>,
    private readonly selectedShelves: Signal<string[]>,
    private readonly selectedTranslators: Signal<string[]>,
    private readonly stagedEbook: Signal<{ file: File; extracted: EbookExtractedMetadata } | null>,
    private readonly saved: OutputEmitterRef<Book>,
    private readonly closed: OutputEmitterRef<void>
  ) {}
  async save(): Promise<void> {
    if (this.isSaving()) return;
    if (this.createForm.invalid) {
      this.formFields()?.focusFirstInvalidTab();
      return;
    }

    const status = this.createForm.get('status')?.value as BookStatus | null;
    applyStatusAutofillToForm(this.createForm, status);

    const antiqueCheck = checkAntiqueYearForForm(this.createForm, this.providerApprovedYear());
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
    const val = this.createForm.getRawValue();
    const now = new Date().toISOString();

    const normalizedSeriesKey = normalizeSeriesKey(val.seriesName ?? '');
    const matchedSeries = normalizedSeriesKey
      ? this.seriesService
          .existingSeriesOptions()
          .find((opt) => opt.normalizedKey === normalizedSeriesKey)
      : undefined;

    const bookId = crypto.randomUUID();
    const staged = this.stagedEbook();
    const ebookAttachment = staged
      ? buildEbookAttachment(bookId, staged.file, staged.extracted, now)
      : null;

    const payload = buildBookPayloadFromForm(this.createForm, {
      genres: this.selectedGenres(),
      shelves: this.selectedShelves(),
      translators: this.selectedTranslators(),
      fallbackLentDate: formatLocalIsoDate(),
      existingSeriesId: matchedSeries?.id,
    });

    const newBook: Book = {
      id: bookId,
      ...payload,
      ...(ebookAttachment ? { ebook: ebookAttachment.summary } : {}),
      createdAt: now,
      updatedAt: now,
    };

    try {
      await this.booksService.add(newBook);
      if (ebookAttachment) {
        await this.ebookStorage.saveFile(ebookAttachment.record);
      }
      this.createForm.markAsPristine();
      this.saved.emit(newBook);
      this.closed.emit();
    } catch (error) {
      console.error('[BookCreateModal] Failed to create book:', error);
    } finally {
      this.isSaving.set(false);
    }
  }

  async reconsiderAndOpenDuplicate(bookId: string): Promise<void> {
    const existing = this.booksService.books().find((book) => book.id === bookId);
    if (!existing) {
      return;
    }

    try {
      await this.booksService.update(bookId, {
        ...existing,
        status: 'pending',
        discardReason: undefined,
        updatedAt: new Date().toISOString(),
      });
      this.uiState.showToast(this.i18n.t().bookDetail.reconsiderToPendingAction);
      this.createForm.markAsPristine();
      this.closed.emit();
      void this.router.navigate(['/books'], { queryParams: { bookId } });
    } catch (error) {
      console.error('[BookCreateModal] Failed to reconsider discarded duplicate:', error);
    }
  }
}
