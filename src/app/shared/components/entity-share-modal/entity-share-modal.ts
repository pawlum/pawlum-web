import {
  canShareEbook,
  hasShareSynopsis,
  buildShareSummary,
  buildCardPayload,
  shareLocalEbook,
  downloadLocalEbook,
  shareSnapshot,
  copySnapshotJson,
  downloadSnapshot,
} from './entity-share-modal.utils';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideBookOpen,
  LucideCheck,
  LucideClipboardCopy,
  LucideDownload,
  LucideDynamicIcon,
  LucideFileText,
  LucideImage,
  LucideShare2,
  LucideShieldAlert,
  LucideX,
} from '@core/icons/lucide-icons';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { CoverBlobService } from '@core/services/cover-blob.service';
import { UiStateService } from '@core/services/ui-state.service';
import { createSheetCloseController } from '@core/utils/sheet-close.utils';
import { Book } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { SagaAggregation } from '@domain/series/models/series.model';
import {
  buildEntityShareCardFilename,
  renderEntityShareCardToBlob,
} from '@shared/utils/entity-share-card.utils';
import {
  canCopyImageToClipboard,
  canShareFileType,
  copyImageBlobToClipboard,
  copyTextToClipboard,
  downloadBlobFile,
  shareBlobFile,
} from '@shared/utils/web-share.utils';

export type EntityShareTab = 'card' | 'summary' | 'snapshot' | 'ebook';

@Component({
  selector: 'app-entity-share-modal',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './entity-share-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'close()',
  },
})
export class EntityShareModalComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly appPreferences = inject(AppPreferencesService);
  private readonly coverBlobService = inject(CoverBlobService);
  private readonly ebookStorage = inject(EbookStorageService);
  private readonly uiState = inject(UiStateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;

  readonly mode = input<'book' | 'saga'>('book');
  readonly book = input<Book | null>(null);
  readonly saga = input<SagaAggregation | null>(null);
  readonly quotes = input<readonly ReadingAnnotation[]>([]);
  readonly accentHex = input<string | null>(null);
  readonly closed = output<void>();

  protected readonly Share2 = LucideShare2;
  protected readonly ClipboardCopy = LucideClipboardCopy;
  protected readonly Download = LucideDownload;
  protected readonly Check = LucideCheck;
  protected readonly X = LucideX;
  protected readonly ImageIcon = LucideImage;
  protected readonly FileText = LucideFileText;
  protected readonly BookOpen = LucideBookOpen;
  protected readonly ShieldAlert = LucideShieldAlert;

  protected readonly activeTab = signal<EntityShareTab>('card');
  protected readonly isRenderingCard = signal<boolean>(false);
  protected readonly cardRenderError = signal<boolean>(false);
  protected readonly previewBlobUrl = signal<string | null>(null);
  private cardBlob: Blob | null = null;
  private renderToken = 0;

  protected readonly includeSynopsis = signal<boolean>(false);
  protected readonly includeQuote = signal<boolean>(false);
  protected readonly selectedQuoteId = signal<string>('');
  protected readonly isBusy = signal<boolean>(false);
  protected readonly feedbackMessage = signal<string | null>(null);
  protected readonly feedbackIsError = signal<boolean>(false);

  private feedbackTimerId: ReturnType<typeof setTimeout> | null = null;

  protected readonly canShareCardPng = canShareFileType('image/png', 'card.png');
  protected readonly canShareSnapshotJson = canShareFileType('application/json', 'snapshot.json');
  protected readonly canCopyImage = canCopyImageToClipboard();

  protected readonly cardActionsGridClass =
    (this.canShareCardPng ? 1 : 0) + (this.canCopyImage ? 1 : 0) + 1 === 3
      ? 'grid w-full grid-cols-2 gap-2.5 sm:grid-cols-3'
      : (this.canShareCardPng ? 1 : 0) + (this.canCopyImage ? 1 : 0) + 1 === 2
        ? 'grid w-full grid-cols-2 gap-2.5'
        : 'grid w-full grid-cols-1 gap-2.5';

  protected readonly snapshotActionsGridClass = this.canShareSnapshotJson
    ? 'grid w-full grid-cols-2 gap-2.5 sm:grid-cols-3'
    : 'grid w-full grid-cols-2 gap-2.5';

  protected readonly canShareLocalEbook = computed(() =>
    canShareEbook(this.mode(), this.book(), this.ebookStorage)
  );

  protected readonly entityTitle = computed(() => {
    if (this.mode() === 'saga') {
      return this.saga()?.name ?? '';
    }
    return this.book()?.title ?? '';
  });

  protected readonly hasLocalEbook = computed(() => {
    if (this.mode() !== 'book') {
      return false;
    }
    const currentBook = this.book();
    if (!currentBook) {
      return false;
    }
    return this.ebookStorage.hasFile(currentBook.id);
  });

  protected readonly availableQuotes = computed<readonly ReadingAnnotation[]>(() => {
    return this.quotes().filter((ann) => ann.type === 'quote' && ann.content.trim().length > 0);
  });

  protected readonly activeQuote = computed<ReadingAnnotation | null>(() => {
    const list = this.availableQuotes();
    if (list.length === 0) {
      return null;
    }
    const selectedId = this.selectedQuoteId();
    return list.find((q) => q.id === selectedId) ?? list[0];
  });

  protected readonly hasSynopsis = computed(() =>
    hasShareSynopsis(this.mode(), this.book(), this.saga())
  );

  protected readonly usesRemoteCoverFallbackNotice = computed(() => {
    if (!this.appPreferences.offlineMode()) {
      return false;
    }
    const url = this.mode() === 'book' ? this.book()?.coverUrl : this.saga()?.books[0]?.coverUrl;
    return Boolean(url && /^https?:\/\//i.test(url.trim()));
  });

  protected readonly summaryText = computed(() =>
    buildShareSummary({
      mode: this.mode(),
      book: this.book(),
      saga: this.saga(),
      i18n: this.i18n,
      includeSynopsis: this.includeSynopsis(),
      includeQuote: this.includeQuote(),
      quote: this.activeQuote(),
    })
  );

  constructor() {
    this.uiState.acquireScrollLock();

    effect(() => {
      const mode = this.mode();
      const book = this.book();
      const saga = this.saga();
      const accent = this.accentHex();
      if ((mode === 'book' && book) || (mode === 'saga' && saga)) {
        void this.generateCardPreview(mode, book, saga, accent);
      }
    });

    effect(() => {
      if (this.activeTab() === 'ebook' && !this.hasLocalEbook()) {
        this.activeTab.set('card');
      }
    });

    this.destroyRef.onDestroy(() => {
      this.uiState.releaseScrollLock();
      this.revokePreviewUrl();
      if (this.feedbackTimerId !== null) {
        clearTimeout(this.feedbackTimerId);
        this.feedbackTimerId = null;
      }
    });
  }

  protected setTab(tab: EntityShareTab): void {
    this.activeTab.set(tab);
    this.clearFeedback();
  }

  protected close(): void {
    this.closeController.close(() => this.closed.emit());
  }

  protected onIncludeSynopsisChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.includeSynopsis.set(input.checked);
  }

  protected onIncludeQuoteChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.includeQuote.set(input.checked);
  }

  protected onQuoteSelectionChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.selectedQuoteId.set(select.value);
  }

  protected async shareCard(): Promise<void> {
    if (!this.cardBlob) {
      return;
    }
    const filename = buildEntityShareCardFilename(this.mode(), this.entityTitle());
    const status = await shareBlobFile(
      this.cardBlob,
      filename,
      this.entityTitle(),
      this.summaryText()
    );
    const t = this.i18n.t().entityShare;
    if (status === 'shared') {
      this.showFeedback(t.feedbackShared, false);
    } else if (status === 'failed') {
      this.showFeedback(t.feedbackShareFailed, true);
    }
  }

  protected async copyCardImage(): Promise<void> {
    if (!this.cardBlob) {
      return;
    }
    const ok = await copyImageBlobToClipboard(this.cardBlob);
    const t = this.i18n.t().entityShare;
    this.showFeedback(ok ? t.feedbackCopied : t.feedbackCopyFailed, !ok);
  }

  protected downloadCardPng(): void {
    if (!this.cardBlob) {
      return;
    }
    const filename = buildEntityShareCardFilename(this.mode(), this.entityTitle());
    const ok = downloadBlobFile(this.cardBlob, filename);
    const t = this.i18n.t().entityShare;
    this.showFeedback(ok ? t.feedbackDownloaded : t.feedbackDownloadFailed, !ok);
  }

  protected async copySummary(): Promise<void> {
    const text = this.summaryText();
    if (!text) {
      return;
    }
    const ok = await copyTextToClipboard(text);
    const t = this.i18n.t().entityShare;
    this.showFeedback(ok ? t.feedbackCopied : t.feedbackCopyFailed, !ok);
  }

  protected shareSnapshot(): Promise<void> {
    return shareSnapshot(this.snapshotActionContext());
  }

  protected copySnapshotJson(): Promise<void> {
    return copySnapshotJson(this.snapshotActionContext());
  }

  protected downloadSnapshot(): void {
    downloadSnapshot(this.snapshotActionContext());
  }

  private snapshotActionContext() {
    return {
      mode: this.mode(),
      book: this.book(),
      saga: this.saga(),
      title: this.entityTitle(),
      i18n: this.i18n,
      showFeedback: (message: string, isError: boolean) => this.showFeedback(message, isError),
    };
  }

  protected shareLocalEbook(): Promise<void> {
    return shareLocalEbook(this.ebookShareContext());
  }

  protected downloadLocalEbook(): Promise<void> {
    return downloadLocalEbook(this.ebookShareContext());
  }

  private ebookShareContext() {
    return {
      book: this.book(),
      isBusy: this.isBusy,
      i18n: this.i18n,
      ebookStorage: this.ebookStorage,
      showFeedback: (message: string, isError: boolean) => this.showFeedback(message, isError),
    };
  }

  private async generateCardPreview(
    mode: 'book' | 'saga',
    book: Book | null,
    saga: SagaAggregation | null,
    accentHex: string | null
  ): Promise<void> {
    const token = ++this.renderToken;
    this.isRenderingCard.set(true);
    this.cardRenderError.set(false);

    try {
      const payload = await buildCardPayload(
        this.i18n,
        this.coverBlobService,
        mode,
        book,
        saga,
        accentHex
      );
      if (!payload || token !== this.renderToken) {
        return;
      }
      const blob = await renderEntityShareCardToBlob(payload);
      if (token !== this.renderToken) {
        return;
      }
      this.revokePreviewUrl();
      this.cardBlob = blob;
      if (blob && typeof URL.createObjectURL === 'function') {
        this.previewBlobUrl.set(URL.createObjectURL(blob));
      } else if (!blob) {
        this.cardRenderError.set(true);
      }
    } catch {
      if (token === this.renderToken) {
        this.cardRenderError.set(true);
      }
    } finally {
      if (token === this.renderToken) {
        this.isRenderingCard.set(false);
      }
    }
  }

  private revokePreviewUrl(): void {
    const url = this.previewBlobUrl();
    if (url && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
    this.previewBlobUrl.set(null);
  }

  private showFeedback(message: string, isError: boolean): void {
    this.feedbackMessage.set(message);
    this.feedbackIsError.set(isError);
    if (this.feedbackTimerId !== null) {
      clearTimeout(this.feedbackTimerId);
    }
    this.feedbackTimerId = setTimeout(() => {
      this.feedbackMessage.set(null);
      this.feedbackTimerId = null;
    }, 3000);
  }

  private clearFeedback(): void {
    this.feedbackMessage.set(null);
    if (this.feedbackTimerId !== null) {
      clearTimeout(this.feedbackTimerId);
      this.feedbackTimerId = null;
    }
  }
}
