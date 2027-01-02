import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  LucideCheck,
  LucideClipboardCopy,
  LucideDownload,
  LucideDynamicIcon,
  LucideShare2,
  LucideX,
} from '../../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import { createSheetCloseController } from '../../../../../core/utils/sheet-close.utils';
import {
  canCopyImageToClipboard,
  canCopyTextToClipboard,
  canShareFiles,
  copyImageBlobToClipboard,
  copyTextToClipboard,
  shareBlobFile,
} from '../../../../../shared/utils/web-share.utils';
import {
  READING_CARD_EXPORT_SCALE,
  READING_CARD_STYLE_IDS,
  ReadingCardPayload,
  ReadingCardStyleId,
  buildReadingCardFilename,
  buildReadingCardShareText,
  exportReadingCardPng,
  renderReadingCardToBlob,
  renderReadingCardToCanvas,
  resolveReadingCardPalette,
} from '../../../utils/reading-card-export.utils';

export type ReadingCardFeedbackKind = 'copied' | 'shared' | 'shareFailed' | 'copyFailed' | null;

@Component({
  selector: 'app-reading-card-preview-modal',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './reading-card-preview-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class ReadingCardPreviewModalComponent {
  private readonly uiState = inject(UiStateService);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;
  protected readonly i18n = inject(I18nService);

  readonly payload = input.required<ReadingCardPayload>();
  readonly initialStyle = input<ReadingCardStyleId>('editorial-light');
  readonly closed = output<void>();

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly previewCanvas = viewChild<ElementRef<HTMLCanvasElement>>('previewCanvas');

  protected readonly X = LucideX;
  protected readonly Download = LucideDownload;
  protected readonly Share2 = LucideShare2;
  protected readonly ClipboardCopy = LucideClipboardCopy;
  protected readonly Check = LucideCheck;

  protected readonly selectedStyle = linkedSignal<ReadingCardStyleId>(() => this.initialStyle());
  protected readonly isBusy = signal(false);
  protected readonly feedbackKind = signal<ReadingCardFeedbackKind>(null);

  protected readonly canNativeShare = canShareFiles();
  protected readonly canCopyImage = canCopyImageToClipboard();
  protected readonly canCopyText = canCopyTextToClipboard();

  protected readonly actionsCount =
    (this.canCopyText ? 1 : 0) + (this.canCopyImage ? 1 : 0) + 1 + (this.canNativeShare ? 1 : 0);

  protected readonly actionsGridClass =
    this.actionsCount >= 4
      ? 'grid w-full grid-cols-2 gap-2.5'
      : this.actionsCount === 3
        ? 'grid w-full grid-cols-2 gap-2.5 sm:grid-cols-3'
        : this.actionsCount === 2
          ? 'grid w-full grid-cols-2 gap-2.5'
          : 'grid w-full grid-cols-1 gap-2.5';

  private feedbackTimerId: ReturnType<typeof setTimeout> | null = null;

  protected readonly effectivePayload = computed<ReadingCardPayload>(() => ({
    ...this.payload(),
    styleId: this.selectedStyle(),
  }));

  protected readonly feedbackMessage = computed(() => {
    const kind = this.feedbackKind();
    if (!kind) {
      return '';
    }
    return this.i18n.t().stats.readingCard[kind];
  });

  protected readonly isFeedbackError = computed(() => {
    const kind = this.feedbackKind();
    return kind === 'shareFailed' || kind === 'copyFailed';
  });

  protected readonly styleOptions = computed(() => {
    const labels = this.i18n.t().stats.readingCard.styles;
    const accent = this.payload().accentColor;
    return READING_CARD_STYLE_IDS.map((id) => {
      const palette = resolveReadingCardPalette(id, accent);
      return {
        id,
        label: labels[id],
        background: palette.background,
        ink: palette.inkColor,
        accent: palette.accentBarColor,
      };
    });
  });

  constructor() {
    this.uiState.acquireScrollLock();
    queueMicrotask(() => {
      this.closeButton()?.nativeElement.focus();
    });

    this.destroyRef.onDestroy(() => {
      if (this.feedbackTimerId !== null) {
        clearTimeout(this.feedbackTimerId);
        this.feedbackTimerId = null;
      }
      this.uiState.releaseScrollLock();
    });

    effect(() => {
      const canvas = this.previewCanvas()?.nativeElement;
      const currentPayload = this.effectivePayload();
      if (canvas) {
        renderReadingCardToCanvas(canvas, currentPayload, { scale: READING_CARD_EXPORT_SCALE });
      }
    });
  }

  protected selectStyle(styleId: ReadingCardStyleId): void {
    this.selectedStyle.set(styleId);
  }

  protected async shareCard(): Promise<void> {
    if (this.isBusy()) {
      return;
    }
    this.isBusy.set(true);
    try {
      const current = this.effectivePayload();
      const blob = await renderReadingCardToBlob(current, this.document);
      if (!blob) {
        this.showFeedback('shareFailed');
        return;
      }
      const status = await shareBlobFile(
        blob,
        buildReadingCardFilename(current),
        current.title,
        buildReadingCardShareText(current)
      );
      if (status === 'shared') {
        this.showFeedback('shared');
      } else if (status === 'failed' || status === 'unsupported') {
        this.showFeedback('shareFailed');
      }
    } finally {
      this.isBusy.set(false);
    }
  }

  protected async copyImage(): Promise<void> {
    if (this.isBusy()) {
      return;
    }
    this.isBusy.set(true);
    try {
      const blob = await renderReadingCardToBlob(this.effectivePayload(), this.document);
      if (!blob) {
        this.showFeedback('copyFailed');
        return;
      }
      const ok = await copyImageBlobToClipboard(blob);
      this.showFeedback(ok ? 'copied' : 'copyFailed');
    } finally {
      this.isBusy.set(false);
    }
  }

  protected async copySummary(): Promise<void> {
    if (this.isBusy()) {
      return;
    }
    this.isBusy.set(true);
    try {
      const summaryText = buildReadingCardShareText(this.effectivePayload());
      const ok = await copyTextToClipboard(summaryText);
      this.showFeedback(ok ? 'copied' : 'copyFailed');
    } finally {
      this.isBusy.set(false);
    }
  }

  protected async downloadPng(): Promise<void> {
    if (this.isBusy()) {
      return;
    }
    this.isBusy.set(true);
    try {
      await exportReadingCardPng(this.effectivePayload(), this.document);
    } finally {
      this.isBusy.set(false);
    }
  }

  protected onEscape(): void {
    this.close();
  }

  protected close(): void {
    this.closeController.close(() => {
      this.closed.emit();
    });
  }

  private showFeedback(kind: Exclude<ReadingCardFeedbackKind, null>): void {
    this.feedbackKind.set(kind);
    if (this.feedbackTimerId !== null) {
      clearTimeout(this.feedbackTimerId);
    }
    this.feedbackTimerId = setTimeout(() => {
      this.feedbackKind.set(null);
      this.feedbackTimerId = null;
    }, 2400);
  }
}
