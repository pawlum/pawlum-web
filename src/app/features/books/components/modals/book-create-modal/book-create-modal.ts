import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  effect,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { ConfirmDialogService } from '../../../../../core/services/confirm-dialog.service';
import { PwaLifecycleService } from '../../../../../core/services/pwa-lifecycle.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import { SeriesService } from '@domain/series/services/series.service';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import { Book, BookStatus } from '@domain/books/models/book.model';
import { BookMetadataApplyMode, BookMetadataCandidate } from '../../../models/book-metadata.model';
import { EbookExtractedMetadata } from '@domain/books/models/ebook.model';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import {
  applyMetadataCandidateToForm,
  applyStatusAutofillToForm,
  buildBookLoanFromForm,
  buildBookSeriesPayload,
  checkAntiqueYearForForm,
  createBookFormGroup,
  extractFormFormats,
  mapDefaultBookFormat,
  normalizeBookRating,
} from '../../../utils/book-form.utils';
import { deduplicateBookFormats } from '@domain/books/utils/book-format.utils';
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
import { getMaxAllowedIsoDate, getMaxAllowedYear } from '../../../utils/temporal-bounds.utils';
import { BookFormFieldsComponent } from '../../form/book-form-fields/book-form-fields';
import {
  EbookAttachConfirmEvent,
  EbookAttachModalComponent,
} from '../ebook-attach-modal/ebook-attach-modal';
import { IsbnScannerComponent } from '../../form/isbn-scanner/isbn-scanner';

@Component({
  selector: 'app-book-create-modal',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    BookFormFieldsComponent,
    EbookAttachModalComponent,
    IsbnScannerComponent,
  ],
  templateUrl: './book-create-modal.html',
  styleUrl: './book-create-modal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape()',
    '(window:beforeunload)': 'handleBeforeUnload($event)',
  },
})
export class BookCreateModalComponent implements AfterViewInit, OnDestroy {
  private readonly uiState = inject(UiStateService);
  private readonly pwaLifecycle = inject(PwaLifecycleService);
  protected readonly i18n = inject(I18nService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly booksService = inject(BooksService);
  private readonly ebookStorage = inject(EbookStorageService);
  private readonly seriesService = inject(SeriesService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private closeTimerId: ReturnType<typeof setTimeout> | null = null;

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
  protected readonly launchedEbookFile = signal<File | null>(null);
  protected readonly stagedEbook = signal<{
    file: File;
    extracted: EbookExtractedMetadata;
  } | null>(null);
  protected readonly selectedGenres = signal<string[]>([]);
  protected readonly selectedShelves = signal<string[]>([]);

  protected readonly createForm = createBookFormGroup(this.fb, {
    defaultFormat: mapDefaultBookFormat(this.appPreferences.defaultBookFormat()),
    defaultStatus: this.appPreferences.defaultBookStatus() as BookStatus,
    initialTotalPages: null,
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
      const launchedFile = this.pwaLifecycle.pendingLaunchEbookFile();
      if (launchedFile) {
        this.launchedEbookFile.set(this.pwaLifecycle.consumePendingLaunchEbookFile());
        this.isEbookAttachOpen.set(true);
      }
    });

    effect(() => {
      const prefill = this.booksService.createModalPrefill();
      if (!prefill) {
        return;
      }

      if (prefill.seriesName !== undefined || prefill.seriesVolumeNumber !== undefined) {
        this.createForm.patchValue({
          seriesEnabled: true,
          seriesName: prefill.seriesName ?? '',
          seriesVolumeNumber: prefill.seriesVolumeNumber ?? null,
        });
      }

      const metadataPatch: Record<string, unknown> = {};
      if (prefill.title !== undefined) metadataPatch['title'] = prefill.title;
      if (prefill.author !== undefined) metadataPatch['author'] = prefill.author;
      if (prefill.isbn !== undefined) metadataPatch['isbn'] = prefill.isbn;
      if (prefill.publisher !== undefined) metadataPatch['publisher'] = prefill.publisher;
      if (prefill.publicationYear !== undefined) {
        metadataPatch['publicationYear'] = prefill.publicationYear;
        this.providerApprovedYear.set(prefill.publicationYear);
      }
      if (prefill.totalPages !== undefined && prefill.totalPages > 0) {
        metadataPatch['totalPages'] = String(prefill.totalPages);
      }
      if (prefill.synopsis !== undefined) metadataPatch['synopsis'] = prefill.synopsis;
      if (prefill.coverUrl !== undefined) metadataPatch['coverUrl'] = prefill.coverUrl;
      if (prefill.status !== undefined) metadataPatch['status'] = prefill.status;
      if (Object.keys(metadataPatch).length > 0) {
        this.createForm.patchValue(metadataPatch);
      }
      if (prefill.genres?.length) {
        this.selectedGenres.set([...prefill.genres]);
      }

      if (prefill.openEbookImport) {
        const launchedFile = this.pwaLifecycle.consumePendingLaunchEbookFile();
        if (launchedFile) {
          this.launchedEbookFile.set(launchedFile);
        }
        this.isEbookAttachOpen.set(true);
      }
    });
  }

  ngAfterViewInit(): void {
    queueMicrotask(() => this.formFields()?.focusTitle());
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected handleBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.createForm.dirty && !this.isClosing() && !this.isSaving()) {
      event.preventDefault();
    }
  }

  protected handleEscape(): void {
    if (
      this.confirmDialogService.activeDialog() !== null ||
      this.isScannerOpen() ||
      this.isEbookAttachOpen()
    ) {
      return;
    }
    this.cancel();
  }

  protected openScanner(): void {
    this.isScannerOpen.set(true);
  }

  protected openEbookAttachModal(): void {
    this.isEbookAttachOpen.set(true);
  }

  protected closeEbookAttachModal(): void {
    this.isEbookAttachOpen.set(false);
    this.launchedEbookFile.set(null);
  }

  protected clearStagedEbook(): void {
    this.stagedEbook.set(null);
  }

  protected formatEbookSize(bytes: number): string {
    return formatEbookFileSize(bytes);
  }

  protected onEbookAttachConfirmed(event: EbookAttachConfirmEvent): void {
    this.isEbookAttachOpen.set(false);
    this.launchedEbookFile.set(null);
    this.stagedEbook.set({ file: event.file, extracted: event.extracted });

    const merged = applyEbookMetadataMergePlan(
      {},
      event.plan,
      event.selectedFields,
      event.extracted
    );

    const formPatch: Record<string, unknown> = {};
    if (merged.title !== undefined) formPatch['title'] = merged.title;
    if (merged.author !== undefined) formPatch['author'] = merged.author;
    if (merged.isbn !== undefined) formPatch['isbn'] = merged.isbn;
    if (merged.publisher !== undefined) formPatch['publisher'] = merged.publisher;
    if (merged.publicationYear !== undefined) {
      formPatch['publicationYear'] = String(merged.publicationYear);
      this.providerApprovedYear.set(merged.publicationYear);
    }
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

    if (event.pageStrategy === 'manual-physical' && event.manualTotalPages) {
      formPatch['totalPages'] = String(event.manualTotalPages);
    } else if (merged.totalPages !== undefined) {
      formPatch['totalPages'] = String(merged.totalPages);
    }

    const currentFormats = extractFormFormats(
      this.createForm.controls.formats.value,
      this.createForm.controls.format.value
    ).formats;
    const isFormatsDirty = this.createForm.controls.formats.dirty;
    const nextFormats =
      isFormatsDirty || event.pageStrategy === 'manual-physical'
        ? deduplicateBookFormats([...currentFormats, 'Ebook'])
        : ['Ebook'];
    formPatch['formats'] = nextFormats;
    formPatch['format'] = nextFormats[0];

    this.createForm.patchValue(formPatch);
    for (const key of Object.keys(formPatch)) {
      const control = this.createForm.get(key);
      control?.markAsDirty();
      control?.markAsTouched();
    }

    if (event.pageStrategy === 'metadata-lookup') {
      const isbn = event.extracted.isbn?.trim();
      if (isbn) {
        void this.formFields()?.triggerIsbnLookup(isbn);
      } else {
        const query = [event.extracted.title, event.extracted.author]
          .filter(Boolean)
          .join(' ')
          .trim();
        if (query) {
          void this.formFields()?.triggerQueryLookup(query);
        }
      }
    }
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
      form: this.createForm,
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
    if (this.createForm.invalid || this.isSaving()) return;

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

    const series = buildBookSeriesPayload({
      enabled: val.seriesEnabled,
      name: val.seriesName,
      volumeNumber: val.seriesVolumeNumber,
      existingSeriesId: matchedSeries?.id,
    });
    const normalizedRating = normalizeBookRating(val.rating);
    const normalizedGenres = normalizeGenreList(this.selectedGenres());
    const normalizedShelves = normalizeShelfList(this.selectedShelves());
    const loan = buildBookLoanFromForm(this.createForm, formatLocalIsoDate());
    const bookId = crypto.randomUUID();
    const staged = this.stagedEbook();
    const ebookAttachment = staged
      ? buildEbookAttachment(bookId, staged.file, staged.extracted, now)
      : null;

    const { format: primaryFormat, formats: normalizedFormats } = extractFormFormats(
      val.formats,
      val.format
    );

    const newBook: Book = {
      id: bookId,
      title: val.title!.trim(),
      author: val.author!.trim(),
      isbn: val.isbn?.trim() || undefined,
      publisher: val.publisher?.trim() || undefined,
      publicationYear: val.publicationYear ? Number(val.publicationYear) : undefined,
      totalPages: Number(val.totalPages) || 0,
      currentPage: Number(val.currentPage) || 0,
      totalCharacters: val.totalCharacters ? Number(val.totalCharacters) : undefined,
      totalChapters: val.totalChapters ? Number(val.totalChapters) : undefined,
      currentChapter: val.currentChapter ? Number(val.currentChapter) : undefined,
      status: val.status as BookStatus,
      discardReason:
        val.status === 'discarded' ? val.discardReason?.trim() || undefined : undefined,
      format: primaryFormat,
      formats: normalizedFormats,
      series,
      genre: normalizedGenres.length > 0 ? normalizedGenres : undefined,
      shelves: normalizedShelves.length > 0 ? normalizedShelves : undefined,
      loan,
      coverUrl: val.coverUrl?.trim() || undefined,
      rating: normalizedRating,
      startDate: val.startDate || undefined,
      endDate: val.endDate || undefined,
      synopsis: val.synopsis?.trim() || undefined,
      notes: val.notes?.trim() || undefined,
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

  protected async reconsiderAndOpenDuplicate(bookId: string): Promise<void> {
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
    // Only treat clicks that originate on the backdrop itself as a close action
    if (event.target === event.currentTarget) {
      this.cancel();
    }
  }
}
