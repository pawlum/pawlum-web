import { attachButtonLabel, attachTitle, canConfirmAttach } from './ebook-attach-validation.utils';
import {
  buildAttachConfirmation,
  defaultFields,
  emptyFields,
  formatFieldValue,
  getFieldLabel,
  resolveExtractorError,
} from './ebook-attach-modal.utils';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import { Book } from '@domain/books/models/book.model';
import {
  EbookExtractedMetadata,
  EbookMetadataDiffField,
  EbookMetadataFieldKey,
  EbookMetadataMergePlan,
} from '@domain/books/models/ebook.model';
import { EbookMetadataExtractorService } from '../../../services/ebook-metadata-extractor.service';
import {
  buildEbookMetadataMergePlan,
  formatEbookFileSize,
} from '../../../utils/ebook-metadata-merge.utils';

export type EbookAttachMode = 'create' | 'attach' | 'replace';
export type EbookNewBookPageStrategy = 'ebook-estimate' | 'manual-physical' | 'metadata-lookup';

export interface EbookAttachConfirmEvent {
  file: File;
  extracted: EbookExtractedMetadata;
  plan: EbookMetadataMergePlan;
  selectedFields: EbookMetadataFieldKey[];
  pageStrategy?: EbookNewBookPageStrategy;
  manualTotalPages?: number;
}

@Component({
  selector: 'app-ebook-attach-modal',
  standalone: true,
  templateUrl: './ebook-attach-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape()',
  },
})
export class EbookAttachModalComponent implements AfterViewInit, OnDestroy {
  private readonly uiState = inject(UiStateService);
  private readonly extractor = inject(EbookMetadataExtractorService);
  protected readonly i18n = inject(I18nService);
  protected readonly appPreferences = inject(AppPreferencesService);
  private readonly destroyRef = inject(DestroyRef);
  private closeTimerId: ReturnType<typeof setTimeout> | null = null;

  readonly mode = input<EbookAttachMode>('attach');
  readonly existingBook = input<Book | null>(null);
  readonly initialFile = input<File | null>(null);

  readonly closed = output<void>();
  readonly confirmed = output<EbookAttachConfirmEvent>();

  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');
  private readonly selectFileButton = viewChild<ElementRef<HTMLButtonElement>>('selectFileButton');

  protected readonly isClosing = signal<boolean>(false);
  protected readonly isDragOver = signal<boolean>(false);
  protected readonly isExtracting = signal<boolean>(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly extractedMetadata = signal<EbookExtractedMetadata | null>(null);
  protected readonly mergePlan = signal<EbookMetadataMergePlan | null>(null);
  protected readonly selectedFieldKeys = signal<Set<EbookMetadataFieldKey>>(new Set());

  protected readonly pageStrategy = signal<EbookNewBookPageStrategy>('ebook-estimate');
  protected readonly manualTotalPages = signal<string>('');

  protected readonly modalTitle = computed(() =>
    attachTitle(this.mode(), this.i18n.t().ebookAttach)
  );
  protected readonly confirmButtonLabel = computed(() =>
    attachButtonLabel(this.mode(), this.i18n.t().ebookAttach)
  );

  protected readonly visibleDiffFields = computed<EbookMetadataDiffField[]>(() => {
    const plan = this.mergePlan();
    if (!plan) {
      return [];
    }
    if (this.mode() === 'create') {
      return plan.fields.filter((field) => field.key !== 'totalPages');
    }
    return plan.fields;
  });

  protected readonly canConfirm = computed(() =>
    canConfirmAttach(
      this.selectedFile(),
      this.extractedMetadata(),
      this.mergePlan(),
      this.isExtracting(),
      this.mode(),
      this.pageStrategy(),
      this.manualTotalPages()
    )
  );

  constructor() {
    this.uiState.acquireScrollLock();
    this.destroyRef.onDestroy(() => {
      if (this.closeTimerId !== null) {
        clearTimeout(this.closeTimerId);
        this.closeTimerId = null;
      }
    });
  }

  ngAfterViewInit(): void {
    const initial = this.initialFile();
    if (initial) {
      void this.processFile(initial);
      return;
    }
    this.selectFileButton()?.nativeElement.focus({ preventScroll: true });
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected openFilePicker(): void {
    this.fileInput()?.nativeElement.click();
  }

  protected onFileInputChange(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (file) {
      void this.processFile(file);
    }
    inputEl.value = '';
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      void this.processFile(file);
    }
  }

  async processFile(file: File): Promise<void> {
    this.errorMessage.set(null);
    this.isExtracting.set(true);
    this.selectedFile.set(file);
    this.extractedMetadata.set(null);
    this.mergePlan.set(null);
    this.selectedFieldKeys.set(new Set());

    try {
      const extracted = await this.extractor.extract(file);
      const plan = buildEbookMetadataMergePlan(this.existingBook(), extracted, {
        ebookMetadataMergePolicy: this.appPreferences.ebookMetadataMergePolicy(),
        ebookPreservePhysicalPages: this.appPreferences.ebookPreservePhysicalPages(),
      });

      this.extractedMetadata.set(extracted);
      this.mergePlan.set(plan);

      this.selectedFieldKeys.set(defaultFields(plan, this.mode()));

      if (this.mode() === 'create') {
        this.pageStrategy.set('ebook-estimate');
        this.manualTotalPages.set('');
      }
    } catch (error) {
      this.selectedFile.set(null);
      this.errorMessage.set(resolveExtractorError(error, this.i18n.t().ebookAttach));
    } finally {
      this.isExtracting.set(false);
    }
  }

  protected toggleField(key: EbookMetadataFieldKey): void {
    this.selectedFieldKeys.update((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  protected isFieldSelected(key: EbookMetadataFieldKey): boolean {
    return this.selectedFieldKeys().has(key);
  }

  protected selectEmptyFieldsOnly(): void {
    this.selectedFieldKeys.set(emptyFields(this.visibleDiffFields()));
  }

  protected selectAllFields(): void {
    this.selectedFieldKeys.set(new Set(this.visibleDiffFields().map((field) => field.key)));
  }

  protected attachFileOnly(): void {
    this.selectedFieldKeys.set(new Set());
  }

  protected setPageStrategy(strategy: EbookNewBookPageStrategy): void {
    if (strategy === 'metadata-lookup' && this.appPreferences.offlineMode()) {
      return;
    }
    this.pageStrategy.set(strategy);
  }

  protected onManualTotalPagesInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.manualTotalPages.set(target.value);
  }

  protected confirmSelection(): void {
    const file = this.selectedFile();
    const extracted = this.extractedMetadata();
    const plan = this.mergePlan();
    if (!file || !extracted || !plan || !this.canConfirm()) {
      return;
    }

    this.confirmed.emit(
      buildAttachConfirmation(
        file,
        extracted,
        plan,
        this.selectedFieldKeys(),
        this.mode(),
        this.pageStrategy(),
        this.manualTotalPages()
      )
    );
  }

  protected getFieldLabel(key: EbookMetadataFieldKey): string {
    return getFieldLabel(key, this.i18n.t().ebookAttach.fieldLabels);
  }

  protected formatFieldValue(value: unknown): string {
    return formatFieldValue(value, this.i18n.t().ebookAttach.emptyValue);
  }

  protected formatSize(bytes: number): string {
    return formatEbookFileSize(bytes);
  }

  protected onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) {
      this.cancel();
    }
  }

  protected handleEscape(): void {
    this.cancel();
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
}
