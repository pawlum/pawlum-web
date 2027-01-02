import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import {
  LucideCheck,
  LucideDownload,
  LucideDynamicIcon,
  LucideImage,
  LucideX,
} from '../../../../../core/icons/lucide-icons';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { CoverBlobService } from '../../../../../core/services/cover-blob.service';
import { CoverColorService } from '../../../../../core/services/cover-color.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import { createSheetCloseController } from '../../../../../core/utils/sheet-close.utils';
import { Book } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import {
  QUOTE_CARD_ASPECT_RATIOS,
  QUOTE_CARD_STYLE_IDS,
  QuoteCardAspectRatio,
  QuoteCardPayload,
  QuoteCardStyleId,
  canLoadCoverForCanvas,
  canvasToPngBlob,
  exportQuoteCardPng,
  renderQuoteCardToCanvas,
  resolveQuoteCardPalette,
} from '../../../utils/quote-card-export.utils';

@Component({
  selector: 'app-quote-card-preview-modal',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './quote-card-preview-modal.html',
  styles: [
    `
      .quote-card-btn {
        transition:
          background-color 150ms ease,
          border-color 150ms ease,
          color 150ms ease;
      }

      :host-context(html[data-reduced-motion='reduce']) .quote-card-btn {
        transition: none;
      }

      @media (prefers-reduced-motion: reduce) {
        .quote-card-btn {
          transition: none;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'close()',
  },
})
export class QuoteCardPreviewModalComponent implements OnDestroy {
  private readonly uiState = inject(UiStateService);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly coverColorService = inject(CoverColorService);
  private readonly coverBlobService = inject(CoverBlobService);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;
  protected readonly i18n = inject(I18nService);

  readonly annotation = input.required<ReadingAnnotation>();
  readonly book = input.required<Book>();
  readonly closed = output<void>();

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly previewCanvas = viewChild<ElementRef<HTMLCanvasElement>>('previewCanvas');

  protected readonly X = LucideX;
  protected readonly Download = LucideDownload;
  protected readonly Check = LucideCheck;
  protected readonly ImageIcon = LucideImage;

  protected readonly aspectRatios = QUOTE_CARD_ASPECT_RATIOS;

  protected readonly selectedStyle = signal<QuoteCardStyleId>('editorial-light');
  protected readonly selectedRatio = signal<QuoteCardAspectRatio>('4:5');
  protected readonly showCoverThumbnail = signal(true);
  protected readonly showLocation = signal(true);
  protected readonly showWatermark = signal(true);
  protected readonly isExporting = signal(false);
  protected readonly copied = signal(false);
  private readonly loadedCoverImage = signal<HTMLImageElement | null>(null);
  private copiedTimerId: ReturnType<typeof setTimeout> | null = null;

  protected readonly canCopyToClipboard = computed(() => {
    const nav = this.document.defaultView?.navigator;
    return (
      typeof nav?.clipboard?.write === 'function' &&
      typeof this.document.defaultView?.ClipboardItem === 'function'
    );
  });

  protected readonly locationLabel = computed(() => {
    const item = this.annotation();
    const parts: string[] = [];
    if (typeof item.pageNumber === 'number' && item.pageNumber > 0) {
      parts.push(`${this.i18n.t().quoteCard.pagePrefix} ${item.pageNumber}`);
    }
    if (item.chapter?.trim()) {
      parts.push(item.chapter.trim());
    }
    return parts.join(' · ');
  });

  protected readonly hasCover = computed(() => Boolean(this.book().coverUrl?.trim()));
  protected readonly hasLocation = computed(() => Boolean(this.locationLabel()));

  protected readonly coverTintColor = computed(() => this.coverColorService.getTint(this.book()));

  protected readonly styleOptions = computed(() => {
    const labels = this.i18n.t().quoteCard.styles;
    const tint = this.coverTintColor();
    return QUOTE_CARD_STYLE_IDS.map((id) => {
      const palette = resolveQuoteCardPalette(id, tint);
      return {
        id,
        label: labels[id],
        background: palette.background,
        accent: palette.accentColor,
      };
    });
  });

  protected readonly aspectRatioOptions = computed(() => {
    const labels = this.i18n.t().quoteCard.aspectRatios;
    return this.aspectRatios.map((ratio) => ({
      id: ratio,
      label: labels[ratio],
    }));
  });

  protected readonly canvasAspectClass = computed(() => {
    switch (this.selectedRatio()) {
      case '1:1':
        return 'aspect-square';
      case '9:16':
        return 'aspect-9/16';
      case '4:5':
      default:
        return 'aspect-4/5';
    }
  });

  protected readonly effectivePayload = computed<QuoteCardPayload>(() => {
    const item = this.annotation();
    const currentBook = this.book();
    return {
      quoteText: item.content,
      commentaryText: item.commentary,
      bookTitle: currentBook.title,
      bookAuthor: currentBook.author,
      locationLabel: this.locationLabel(),
      styleId: this.selectedStyle(),
      aspectRatio: this.selectedRatio(),
      showCoverThumbnail: this.showCoverThumbnail(),
      showLocation: this.showLocation(),
      showWatermark: this.showWatermark(),
      coverTintColor: this.coverTintColor(),
      coverImage: this.loadedCoverImage(),
    };
  });

  constructor() {
    this.uiState.acquireScrollLock();
    queueMicrotask(() => {
      this.closeButton()?.nativeElement.focus();
    });

    this.destroyRef.onDestroy(() => {
      if (this.copiedTimerId !== null) {
        clearTimeout(this.copiedTimerId);
        this.copiedTimerId = null;
      }
    });

    effect((onCleanup) => {
      const currentBook = this.book();
      const offline = this.appPreferences.offlineMode();
      const wantsCover = this.showCoverThumbnail();
      const resolvedSrc = this.coverBlobService.getResolvedCover(
        currentBook.coverUrl,
        currentBook.id
      );

      if (!wantsCover || !canLoadCoverForCanvas(resolvedSrc, offline)) {
        this.loadedCoverImage.set(null);
        return;
      }

      let cancelled = false;
      const img = new Image();
      if (!resolvedSrc.startsWith('blob:') && !resolvedSrc.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        if (!cancelled) {
          this.loadedCoverImage.set(img);
        }
      };
      img.onerror = () => {
        if (!cancelled) {
          this.loadedCoverImage.set(null);
        }
      };
      img.src = resolvedSrc;

      onCleanup(() => {
        cancelled = true;
      });
    });

    effect(() => {
      const canvas = this.previewCanvas()?.nativeElement;
      const payload = this.effectivePayload();
      if (canvas) {
        renderQuoteCardToCanvas(canvas, payload);
      }
    });
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected selectStyle(styleId: QuoteCardStyleId): void {
    this.selectedStyle.set(styleId);
  }

  protected selectAspectRatio(ratio: QuoteCardAspectRatio): void {
    this.selectedRatio.set(ratio);
  }

  protected toggleShowCover(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.showCoverThumbnail.set(checked);
  }

  protected toggleShowLocation(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.showLocation.set(checked);
  }

  protected toggleShowWatermark(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.showWatermark.set(checked);
  }

  protected async downloadPng(): Promise<void> {
    if (this.isExporting()) {
      return;
    }
    this.isExporting.set(true);
    try {
      await exportQuoteCardPng(this.effectivePayload(), this.document);
    } finally {
      this.isExporting.set(false);
    }
  }

  protected async copyImage(): Promise<void> {
    if (this.isExporting() || !this.canCopyToClipboard()) {
      return;
    }
    const canvas = this.previewCanvas()?.nativeElement;
    const win = this.document.defaultView;
    if (!canvas || !win?.navigator?.clipboard?.write || !win.ClipboardItem) {
      return;
    }

    this.isExporting.set(true);
    try {
      const blob = await canvasToPngBlob(canvas);
      if (!blob) {
        return;
      }
      await win.navigator.clipboard.write([new win.ClipboardItem({ 'image/png': blob })]);
      this.copied.set(true);
      if (this.copiedTimerId !== null) {
        clearTimeout(this.copiedTimerId);
      }
      this.copiedTimerId = setTimeout(() => {
        this.copied.set(false);
        this.copiedTimerId = null;
      }, 2200);
    } catch {
      // Clipboard permission or tainted canvas fallback: download remains available.
    } finally {
      this.isExporting.set(false);
    }
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  protected close(): void {
    this.closeController.close(() => {
      this.closed.emit();
    });
  }
}
