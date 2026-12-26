import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideAlertCircle,
  LucideArrowLeftRight,
  LucideCheckCircle2,
  LucideChevronDown,
  LucideDownload,
  LucideDynamicIcon,
  LucideFileText,
  LucideInfo,
  LucideLoader2,
  LucideUpload,
  LucideX,
} from '@core/icons/lucide-icons';
import { UiStateService } from '@core/services/ui-state.service';
import { EbookFormat } from '@domain/books/models/ebook.model';
import {
  detectEbookFormat,
  formatEbookFileSize,
} from '@features/books/utils/ebook-metadata-merge.utils';
import {
  ConvertibleTargetFormat,
  EbookConversionError,
  EbookConversionProgress,
  EbookConversionResult,
  MAX_CONVERTER_INPUT_BYTES,
  PdfPageSize,
  getSupportedTargetFormats,
} from '../../models/ebook-converter.model';
import {
  EbookBackgroundConversionHandle,
  EbookConverterService,
} from '../../services/ebook-converter.service';
import {
  CONVERTER_ACCEPTED_EXTENSIONS,
  formatConversionDuration,
  mapConverterErrorMessage,
  triggerConvertedBlobDownload,
} from '../../utils/ebook-converter-ui.utils';
import { ES_EBOOK_CONVERTER_COPY, type EbookConverterCopy } from '../../utils/ebook-converter.i18n';

@Component({
  selector: 'app-ebook-converter-panel',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './ebook-converter-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
})
export class EbookConverterPanelComponent {
  private readonly i18n = inject(I18nService);
  private readonly uiState = inject(UiStateService);
  private readonly converter = inject(EbookConverterService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly ArrowIcon = LucideArrowLeftRight;
  protected readonly UploadIcon = LucideUpload;
  protected readonly DownloadIcon = LucideDownload;
  protected readonly FileIcon = LucideFileText;
  protected readonly ClearIcon = LucideX;
  protected readonly LoaderIcon = LucideLoader2;
  protected readonly InfoIcon = LucideInfo;
  protected readonly CheckIcon = LucideCheckCircle2;
  protected readonly AlertIcon = LucideAlertCircle;
  protected readonly ChevronDownIcon = LucideChevronDown;

  protected readonly acceptedExtensions = CONVERTER_ACCEPTED_EXTENSIONS;
  protected readonly copy = signal<EbookConverterCopy>(ES_EBOOK_CONVERTER_COPY);

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly sourceFormat = signal<EbookFormat | null>(null);
  protected readonly targetFormat = signal<ConvertibleTargetFormat | null>(null);
  protected readonly pdfPageSize = signal<PdfPageSize>('a4');
  protected readonly isDragging = signal(false);
  protected readonly showLimitations = signal(false);

  protected readonly isConverting = signal(false);
  protected readonly progress = signal<EbookConversionProgress>({ stage: 'reading', percent: 0 });
  protected readonly result = signal<EbookConversionResult | null>(null);
  protected readonly errorMessage = signal<string | null>(null);

  private activeConversion: EbookBackgroundConversionHandle | null = null;
  private isDestroyed = false;

  protected readonly supportedTargets = computed<readonly ConvertibleTargetFormat[]>(() => {
    const format = this.sourceFormat();
    return format ? getSupportedTargetFormats(format) : [];
  });

  protected readonly isPdfSource = computed(() => this.sourceFormat() === 'pdf');
  protected readonly showPdfOptions = computed(
    () => !this.isPdfSource() && this.targetFormat() === 'pdf'
  );
  protected readonly canConvert = computed(
    () =>
      Boolean(this.selectedFile()) &&
      !this.isPdfSource() &&
      this.targetFormat() !== null &&
      !this.isConverting()
  );

  protected readonly stageLabel = computed(() => {
    const stage = this.progress().stage;
    return this.copy().stages[stage];
  });

  constructor() {
    effect(() => {
      const locale = this.i18n.locale();
      if (locale === 'en') {
        void import('../../utils/ebook-converter.en.i18n').then((mod) => {
          this.copy.set(mod.EN_EBOOK_CONVERTER_COPY);
        });
      } else {
        this.copy.set(ES_EBOOK_CONVERTER_COPY);
      }
    });

    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      // Navigating away from Settings lets the background task finish cleanly.
    });
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.isDragging()) {
      this.isDragging.set(true);
    }
  }

  protected onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);
    const file = event.dataTransfer?.files?.[0] ?? null;
    if (file) {
      this.selectFile(file);
    }
  }

  protected onFileInputChange(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0] ?? null;
    if (input) {
      input.value = '';
    }
    if (file) {
      this.selectFile(file);
    }
  }

  protected selectFile(file: File): void {
    this.cancelConversion();
    this.result.set(null);
    this.errorMessage.set(null);

    if (file.size > MAX_CONVERTER_INPUT_BYTES) {
      this.selectedFile.set(null);
      this.sourceFormat.set(null);
      this.targetFormat.set(null);
      this.errorMessage.set(this.copy().fileTooLargeError);
      return;
    }

    let format: EbookFormat;
    try {
      format = detectEbookFormat(file);
    } catch {
      this.selectedFile.set(null);
      this.sourceFormat.set(null);
      this.targetFormat.set(null);
      this.errorMessage.set(this.copy().unsupportedFormatError);
      return;
    }

    this.selectedFile.set(file);
    this.sourceFormat.set(format);
    const targets = getSupportedTargetFormats(format);
    this.targetFormat.set(targets[0] ?? null);
  }

  protected clearFile(): void {
    this.cancelConversion();
    this.selectedFile.set(null);
    this.sourceFormat.set(null);
    this.targetFormat.set(null);
    this.result.set(null);
    this.errorMessage.set(null);
    this.progress.set({ stage: 'reading', percent: 0 });
  }

  protected selectTargetFormat(format: ConvertibleTargetFormat): void {
    if (this.isConverting()) {
      return;
    }
    this.targetFormat.set(format);
    this.result.set(null);
    this.errorMessage.set(null);
  }

  protected onPdfPageSizeChange(event: Event): void {
    const value = (event.target as HTMLSelectElement | null)?.value;
    if (value === 'a4' || value === 'letter') {
      this.pdfPageSize.set(value);
      this.result.set(null);
    }
  }

  protected toggleLimitations(): void {
    this.showLimitations.update((open) => !open);
  }

  protected async startConversion(): Promise<void> {
    const file = this.selectedFile();
    const targetFormat = this.targetFormat();
    if (!file || !targetFormat || this.isPdfSource() || this.isConverting()) {
      return;
    }

    const handle = this.converter.startBackgroundConversion({
      file,
      options: {
        targetFormat,
        pdfPageSize: targetFormat === 'pdf' ? this.pdfPageSize() : undefined,
      },
      copy: this.copy(),
      onProgress: (p) => {
        if (!this.isDestroyed) {
          this.progress.set(p);
        }
      },
    });
    this.activeConversion = handle;
    this.isConverting.set(true);
    this.result.set(null);
    this.errorMessage.set(null);
    this.progress.set({ stage: 'reading', percent: 2 });

    try {
      const converted = await handle.promise;
      if (!this.isDestroyed) {
        this.result.set(converted);
      }
    } catch (err: unknown) {
      if (this.isDestroyed) {
        return;
      }
      if (err instanceof EbookConversionError && err.code === 'CANCELLED') {
        this.errorMessage.set(this.copy().cancelledMessage);
      } else {
        this.errorMessage.set(mapConverterErrorMessage(err, this.copy()));
      }
    } finally {
      if (this.activeConversion === handle) {
        this.activeConversion = null;
      }
      if (!this.isDestroyed) {
        this.isConverting.set(false);
      }
    }
  }

  protected cancelConversion(): void {
    if (this.activeConversion) {
      this.activeConversion.cancel();
      this.activeConversion = null;
    }
  }

  protected downloadResult(): void {
    const current = this.result();
    if (!current) {
      return;
    }
    triggerConvertedBlobDownload(current.blob, current.fileName);
    this.uiState.showToast(this.copy().downloadedToast);
  }

  protected formatSize(bytes: number): string {
    return formatEbookFileSize(bytes);
  }

  protected formatDuration(ms: number): string {
    return formatConversionDuration(ms);
  }
}
