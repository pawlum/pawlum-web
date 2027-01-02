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
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { ConfirmDialogService } from '../../../../../core/services/confirm-dialog.service';
import { PwaLifecycleService } from '../../../../../core/services/pwa-lifecycle.service';
import { SheetPresentationService } from '../../../../../core/services/sheet-presentation.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import { Book, BookStatus } from '@domain/books/models/book.model';
import { BookMetadataApplyMode, BookMetadataCandidate } from '../../../models/book-metadata.model';
import { EbookExtractedMetadata } from '@domain/books/models/ebook.model';
import { BooksService } from '@domain/books/services/books.service';
import {
  applyMetadataCandidateToForm,
  createBookFormGroup,
  extractFormFormats,
  mapDefaultBookFormat,
} from '../../../utils/book-form.utils';
import { deduplicateBookFormats } from '@domain/books/utils/book-format.utils';
import {
  applyEbookMetadataMergePlan,
  formatEbookFileSize,
} from '../../../utils/ebook-metadata-merge.utils';
import {
  buildCreatePrefillPatch,
  ebookMetadataFormPatch,
} from '../../../utils/book-modal-enrichment.utils';
import { shouldAutofocusTextInput } from '@core/utils/device-input.utils';
import { getMaxAllowedIsoDate, getMaxAllowedYear } from '../../../utils/temporal-bounds.utils';
import { BookFormFieldsComponent } from '../../form/book-form-fields/book-form-fields';
import {
  EbookAttachConfirmEvent,
  EbookAttachModalComponent,
} from '../ebook-attach-modal/ebook-attach-modal';
import { IsbnScannerComponent } from '../../form/isbn-scanner/isbn-scanner';
import { BookCreateOperations } from './book-create-operations';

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
  protected readonly sheetPresentation = inject(SheetPresentationService);
  private readonly pwaLifecycle = inject(PwaLifecycleService);
  protected readonly i18n = inject(I18nService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly booksService = inject(BooksService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private closeTimerId: ReturnType<typeof setTimeout> | null = null;

  readonly closed = output<void>();
  readonly saved = output<Book>();

  private readonly formFields = viewChild(BookFormFieldsComponent);

  protected readonly maxAllowedYear = getMaxAllowedYear();
  protected readonly maxAllowedIsoDate = getMaxAllowedIsoDate();
  private readonly providerApprovedYear = signal<number | null>(null);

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
  protected readonly selectedTranslators = signal<string[]>([]);

  protected readonly createForm = createBookFormGroup(this.fb, {
    defaultFormat: mapDefaultBookFormat(this.appPreferences.defaultBookFormat()),
    defaultStatus: this.appPreferences.defaultBookStatus() as BookStatus,
    defaultPurchaseCurrency: this.appPreferences.defaultPurchaseCurrency(),
    initialTotalPages: null,
    maxAllowedYear: this.maxAllowedYear,
  });

  protected readonly operations = new BookCreateOperations(
    this.createForm,
    this.formFields,
    this.providerApprovedYear,
    this.selectedGenres,
    this.selectedShelves,
    this.selectedTranslators,
    this.stagedEbook,
    this.saved,
    this.closed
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

      const metadataPatch = buildCreatePrefillPatch(prefill);
      if (prefill.publicationYear !== undefined)
        this.providerApprovedYear.set(prefill.publicationYear);
      if (Object.keys(metadataPatch).length > 0) this.createForm.patchValue(metadataPatch);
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
    if (shouldAutofocusTextInput()) {
      queueMicrotask(() => this.formFields()?.focusTitle());
    }
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected handleBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.createForm.dirty && !this.isClosing() && !this.operations.isSaving()) {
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

    const { formPatch, genres, approvedYear } = ebookMetadataFormPatch(merged);
    if (genres !== undefined) this.selectedGenres.set(genres);
    if (approvedYear !== undefined) this.providerApprovedYear.set(approvedYear);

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

  protected save(): Promise<void> {
    return this.operations.save();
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
