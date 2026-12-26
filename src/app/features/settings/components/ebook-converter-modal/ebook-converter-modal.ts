import {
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
} from '@angular/core';
import { Router } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideAlertCircle,
  LucideArrowLeftRight,
  LucideBookOpen,
  LucideCheckCircle2,
  LucideDownload,
  LucideDynamicIcon,
  LucideInfo,
  LucideLoader2,
  LucideRefreshCw,
  LucideX,
} from '@core/icons/lucide-icons';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
import { UiStateService } from '@core/services/ui-state.service';
import { Book } from '@domain/books/models/book.model';
import { EbookFileRecord, EbookSummary } from '@domain/books/models/ebook.model';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { formatEbookFileSize } from '@features/books/utils/ebook-metadata-merge.utils';
import {
  ConvertibleTargetFormat,
  EbookConversionError,
  EbookConversionProgress,
  EbookConversionResult,
  PdfPageSize,
  getSupportedTargetFormats,
  isReaderSupportedTargetFormat,
} from '../../models/ebook-converter.model';
import { EbookConverterService } from '../../services/ebook-converter.service';
import {
  formatConversionDuration,
  mapConverterErrorMessage,
  triggerConvertedBlobDownload,
} from '../../utils/ebook-converter-ui.utils';
import { ES_EBOOK_CONVERTER_COPY, type EbookConverterCopy } from '../../utils/ebook-converter.i18n';

const CLOSE_ANIMATION_MS = 180;

@Component({
  selector: 'app-ebook-converter-modal',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './ebook-converter-modal.html',
  styleUrl: './ebook-converter-modal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape()',
  },
})
export class EbookConverterModalComponent implements OnDestroy {
  private readonly i18n = inject(I18nService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly uiState = inject(UiStateService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly ebookStorage = inject(EbookStorageService);
  private readonly booksService = inject(BooksService);
  private readonly converter = inject(EbookConverterService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly book = input.required<Book>();
  readonly closed = output<void>();
  readonly replaced = output<Book>();

  protected readonly ArrowIcon = LucideArrowLeftRight;
  protected readonly CloseIcon = LucideX;
  protected readonly DownloadIcon = LucideDownload;
  protected readonly ReplaceIcon = LucideRefreshCw;
  protected readonly LoaderIcon = LucideLoader2;
  protected readonly InfoIcon = LucideInfo;
  protected readonly CheckIcon = LucideCheckCircle2;
  protected readonly AlertIcon = LucideAlertCircle;
  protected readonly BookOpenIcon = LucideBookOpen;

  protected readonly copy = signal<EbookConverterCopy>(ES_EBOOK_CONVERTER_COPY);
  protected readonly targetFormat = signal<ConvertibleTargetFormat | null>(null);
  protected readonly pdfPageSize = signal<PdfPageSize>('a4');
  protected readonly isConverting = signal(false);
  protected readonly isReplacing = signal(false);
  protected readonly isClosing = signal(false);
  protected readonly progress = signal<EbookConversionProgress>({ stage: 'reading', percent: 0 });
  protected readonly result = signal<EbookConversionResult | null>(null);
  protected readonly errorMessage = signal<string | null>(null);

  private abortController: AbortController | null = null;
  private closeTimerId: ReturnType<typeof setTimeout> | null = null;

  protected readonly sourceEbook = computed(() => this.book().ebook ?? null);
  protected readonly isPdfSource = computed(() => this.sourceEbook()?.format === 'pdf');
  protected readonly supportedTargets = computed<readonly ConvertibleTargetFormat[]>(() => {
    const format = this.sourceEbook()?.format;
    return format ? getSupportedTargetFormats(format) : [];
  });
  protected readonly showPdfOptions = computed(
    () => !this.isPdfSource() && this.targetFormat() === 'pdf'
  );
  protected readonly isRtfDownloadOnlyResult = computed(
    () => this.result()?.targetFormat === 'rtf'
  );
  protected readonly canReplaceResult = computed(() => {
    const res = this.result();
    return res !== null && isReaderSupportedTargetFormat(res.targetFormat);
  });
  protected readonly stageLabel = computed(() => this.copy().stages[this.progress().stage]);

  constructor() {
    this.uiState.acquireScrollLock();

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

    effect(() => {
      const targets = this.supportedTargets();
      const current = this.targetFormat();
      if (targets.length === 0) {
        if (current !== null) {
          this.targetFormat.set(null);
        }
      } else if (!current || !targets.includes(current)) {
        this.targetFormat.set(targets[0]);
      }
    });

    this.destroyRef.onDestroy(() => {
      this.abortController?.abort();
      this.abortController = null;
      if (this.closeTimerId !== null) {
        clearTimeout(this.closeTimerId);
        this.closeTimerId = null;
      }
    });
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected handleEscape(): void {
    if (this.confirmDialog.activeDialog() !== null) {
      return;
    }
    this.close();
  }

  protected onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  protected close(): void {
    if (this.isClosing()) {
      return;
    }
    this.cancelConversion();
    if (this.shouldReduceMotion()) {
      this.closed.emit();
      return;
    }
    this.isClosing.set(true);
    this.closeTimerId = setTimeout(() => {
      this.closeTimerId = null;
      this.closed.emit();
    }, CLOSE_ANIMATION_MS);
  }

  private shouldReduceMotion(): boolean {
    if (this.appPreferences.reducedMotion() === 'reduce') {
      return true;
    }
    if (
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-reduced-motion') === 'reduce'
    ) {
      return true;
    }
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return true;
    }
    return false;
  }

  protected selectTargetFormat(format: ConvertibleTargetFormat): void {
    if (this.isConverting() || this.isReplacing()) {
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

  protected openInReader(): void {
    const bookId = this.book().id;
    this.cancelConversion();
    this.closed.emit();
    void this.router.navigate(['/reader', bookId]);
  }

  protected async startConversion(): Promise<void> {
    const currentBook = this.book();
    const ebook = currentBook.ebook;
    const targetFormat = this.targetFormat();
    if (!ebook || !targetFormat || this.isPdfSource() || this.isConverting()) {
      return;
    }

    const controller = new AbortController();
    this.abortController = controller;
    this.isConverting.set(true);
    this.result.set(null);
    this.errorMessage.set(null);
    this.progress.set({ stage: 'reading', percent: 2 });

    try {
      const stored = await this.ebookStorage.getFile(currentBook.id);
      if (!stored) {
        this.errorMessage.set(this.copy().sourceMissingError);
        return;
      }

      const file = new File([stored.blob], stored.fileName, {
        type: stored.mimeType || 'application/octet-stream',
      });

      const converted = await this.converter.convert(
        file,
        {
          targetFormat,
          title: currentBook.title,
          author: currentBook.author,
          pdfPageSize: targetFormat === 'pdf' ? this.pdfPageSize() : undefined,
        },
        {
          signal: controller.signal,
          onProgress: (p) => this.progress.set(p),
        }
      );
      this.result.set(converted);
    } catch (err: unknown) {
      if (err instanceof EbookConversionError && err.code === 'CANCELLED') {
        this.errorMessage.set(this.copy().cancelledMessage);
      } else {
        this.errorMessage.set(mapConverterErrorMessage(err, this.copy()));
      }
    } finally {
      if (this.abortController === controller) {
        this.abortController = null;
      }
      this.isConverting.set(false);
    }
  }

  protected cancelConversion(): void {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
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

  protected async replaceLinkedEbook(): Promise<void> {
    const converted = this.result();
    const currentBook = this.book();
    if (
      !converted ||
      this.isReplacing() ||
      !isReaderSupportedTargetFormat(converted.targetFormat)
    ) {
      return;
    }

    const c = this.copy();
    const confirmed = await this.confirmDialog.confirm({
      title: c.confirmReplaceTitle,
      message: c.confirmReplaceMessage,
      confirmLabel: c.confirmLabel,
      cancelLabel: c.keepOriginalLabel,
      severity: 'warning',
    });
    if (!confirmed) {
      return;
    }

    this.isReplacing.set(true);
    try {
      const now = new Date().toISOString();
      const record: EbookFileRecord = {
        bookId: currentBook.id,
        fileName: converted.fileName,
        mimeType: converted.mimeType,
        format: converted.targetFormat,
        sizeBytes: converted.sizeBytes,
        uploadedAt: now,
        blob: converted.blob,
      };
      await this.ebookStorage.saveFile(record);

      const previousFraction = currentBook.ebook?.progressFraction;
      const safeFraction =
        typeof previousFraction === 'number' && Number.isFinite(previousFraction)
          ? Math.max(0, Math.min(1, previousFraction))
          : undefined;

      // Clear stale format-specific lastCfi/pageAnchors while preserving Book.totalPages & Book.currentPage.
      const nextSummary: EbookSummary = {
        format: converted.targetFormat,
        fileName: converted.fileName,
        sizeBytes: converted.sizeBytes,
        uploadedAt: now,
        ...(currentBook.ebook?.estimatedPages !== undefined
          ? { estimatedPages: currentBook.ebook.estimatedPages }
          : {}),
        ...(safeFraction !== undefined ? { progressFraction: safeFraction } : {}),
      };

      const updatedBook: Book = {
        ...currentBook,
        ebook: nextSummary,
        updatedAt: now,
      };
      await this.booksService.update(currentBook.id, updatedBook);
      this.uiState.showToast(c.replacedToast);
      this.replaced.emit(updatedBook);
      this.close();
    } catch (err: unknown) {
      this.errorMessage.set(mapConverterErrorMessage(err, this.copy()));
    } finally {
      this.isReplacing.set(false);
    }
  }

  protected formatSize(bytes: number): string {
    return formatEbookFileSize(bytes);
  }

  protected formatDuration(ms: number): string {
    return formatConversionDuration(ms);
  }
}
