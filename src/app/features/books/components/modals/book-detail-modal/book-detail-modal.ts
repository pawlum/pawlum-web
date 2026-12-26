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
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { ConfirmDialogService } from '../../../../../core/services/confirm-dialog.service';
import { CoverColorService } from '../../../../../core/services/cover-color.service';
import { SheetPresentationService } from '../../../../../core/services/sheet-presentation.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import {
  formatLocalIsoDate,
  formatLocalizedCurrency,
  formatLocalizedDate,
} from '../../../../../core/utils/date-formatter';
import { ResolveCoverPipe } from '../../../../../shared/pipes/resolve-cover.pipe';
import {
  formatRatingBadge,
  getStatusBadgeClass,
} from '../../../../../shared/utils/book-display.utils';
import {
  Book,
  BookFormat,
  BookOwnershipStatus,
  BookStatus,
  LiteraryCategory,
  ReadingLog,
} from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { BooksService } from '@domain/books/services/books.service';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import {
  resolveBookHybridSyncSuggestion,
  roundFraction4,
} from '@domain/books/utils/audiobook-sync.utils';
import { withAddedBookFormat } from '@domain/books/utils/book-format.utils';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import {
  LucideArrowUpRight,
  LucideDynamicIcon,
  LucideHeadphones,
  LucideShare2,
} from '@core/icons/lucide-icons';
import { EntityShareModalComponent } from '@shared/components/entity-share-modal/entity-share-modal';
import { projectFractionWithAnchors } from '@features/reader/utils/reader-progress.utils';
import { ES_HYBRID_SYNC, type HybridSyncI18n } from '../../../i18n/hybrid-sync.i18n';
import {
  formatBookFormatsLabel,
  translateBookFormat,
  translateBookFormats,
} from '../../../utils/book-form.utils';
import {
  applyEbookMetadataMergePlan,
  buildEbookAttachment,
  formatEbookFileSize,
} from '../../../utils/ebook-metadata-merge.utils';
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
import { EbookConverterModalComponent } from '@features/settings/components/ebook-converter-modal/ebook-converter-modal';
import { BookAnnotationsSectionComponent } from '../book-annotations-section/book-annotations-section';
import { BookReadHistorySectionComponent } from '../book-read-history-section/book-read-history-section';
import { QuoteCardPreviewModalComponent } from '../quote-card-preview-modal/quote-card-preview-modal';
import { ReadingLogEditorComponent } from '../reading-log-editor/reading-log-editor';

@Component({
  selector: 'app-book-detail-modal',
  standalone: true,
  imports: [
    AudiobookAttachModalComponent,
    BookAnnotationsSectionComponent,
    BookReadHistorySectionComponent,
    EbookAttachModalComponent,
    EbookConverterModalComponent,
    EntityShareModalComponent,
    LucideDynamicIcon,
    QuoteCardPreviewModalComponent,
    ReadingLogEditorComponent,
    ResolveCoverPipe,
  ],
  templateUrl: './book-detail-modal.html',
  styleUrl: './book-detail-modal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape()',
  },
})
export class BookDetailModalComponent implements OnDestroy {
  private readonly uiState = inject(UiStateService);
  protected readonly sheetPresentation = inject(SheetPresentationService);
  protected readonly i18n = inject(I18nService);
  private readonly booksService = inject(BooksService);
  private readonly audiobookStorage = inject(AudiobookStorageService);
  private readonly ebookStorage = inject(EbookStorageService);
  private readonly readingAnnotationsService = inject(ReadingAnnotationsService);
  private readonly readingLogService = inject(ReadingLogService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly coverColorService = inject(CoverColorService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private closeTimerId: ReturnType<typeof setTimeout> | null = null;

  readonly bookId = input.required<string>();
  readonly closed = output<void>();
  readonly editRequested = output<string>();
  readonly quoteCardRequested = output<ReadingAnnotation>();

  protected readonly showLogEditor = signal<boolean>(false);
  protected readonly editingLog = signal<ReadingLog | undefined>(undefined);
  protected readonly isClosing = signal<boolean>(false);
  protected readonly showAllLogs = signal<boolean>(false);
  protected readonly isSynopsisExpanded = signal<boolean>(false);
  protected readonly isEbookAttachOpen = signal<boolean>(false);
  protected readonly isEbookConverterOpen = signal<boolean>(false);
  protected readonly ebookAttachMode = signal<'attach' | 'replace'>('attach');
  protected readonly isEbookBusy = signal<boolean>(false);
  protected readonly isAudiobookAttachOpen = signal<boolean>(false);
  protected readonly audiobookAttachMode = signal<'attach' | 'replace'>('attach');
  protected readonly isAudiobookBusy = signal<boolean>(false);
  protected readonly Headphones = LucideHeadphones;
  protected readonly ArrowUpRight = LucideArrowUpRight;
  protected readonly Share2 = LucideShare2;
  protected readonly isShareModalOpen = signal<boolean>(false);
  protected readonly selectedQuoteForExport = signal<ReadingAnnotation | null>(null);
  protected readonly isLendFormOpen = signal<boolean>(false);
  protected readonly lendBorrowerDraft = signal<string>('');
  protected readonly lendDateDraft = signal<string>(formatLocalIsoDate());
  protected readonly lendNotesDraft = signal<string>('');
  private readonly dismissedHybridSyncKey = signal<string | null>(null);
  private readonly enHybridSync = signal<HybridSyncI18n | null>(null);
  protected readonly hybridSyncCopy = computed<HybridSyncI18n>(() =>
    this.i18n.locale() === 'en' ? (this.enHybridSync() ?? ES_HYBRID_SYNC) : ES_HYBRID_SYNC
  );

  constructor() {
    this.uiState.acquireScrollLock();
    effect(() => {
      if (this.i18n.locale() === 'en' && !this.enHybridSync()) {
        void import('../../../i18n/hybrid-sync.en.i18n').then((m) =>
          this.enHybridSync.set(m.EN_HYBRID_SYNC)
        );
      }
    });
    this.destroyRef.onDestroy(() => {
      if (this.closeTimerId !== null) {
        clearTimeout(this.closeTimerId);
        this.closeTimerId = null;
      }
    });
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected readonly book = computed<Book | undefined>(() => {
    return this.booksService.books().find((b) => b.id === this.bookId());
  });

  protected readonly totalReadsCount = computed<number>(() => {
    const currentBook = this.book();
    if (!currentBook) {
      return 0;
    }
    const pastReads = currentBook.readHistory?.length ?? 0;
    return pastReads + (currentBook.status === 'completed' ? 1 : 0);
  });

  protected readonly synopsisNeedsCollapse = computed<boolean>(() => {
    return (this.book()?.synopsis?.trim().length ?? 0) > 220;
  });

  protected toggleSynopsis(): void {
    this.isSynopsisExpanded.update((expanded) => !expanded);
  }

  protected readonly bookTint = computed<string | null>(() => {
    const currentBook = this.book();
    return currentBook ? this.coverColorService.getTint(currentBook, 'high') : null;
  });

  protected readonly bookLogs = computed<ReadingLog[]>(() => {
    const id = this.bookId();
    return this.readingLogService
      .readingLogs()
      .filter((log) => log.bookId === id)
      .sort((a, b) => {
        if (a.date !== b.date) {
          return a.date > b.date ? -1 : 1;
        }
        if (a.createdAt !== b.createdAt) {
          return a.createdAt > b.createdAt ? -1 : 1;
        }
        return 0;
      });
  });

  protected readonly visibleBookLogs = computed<ReadingLog[]>(() => {
    const logs = this.bookLogs();
    return this.showAllLogs() ? logs : logs.slice(0, 2);
  });

  protected readonly progressPercentage = computed(() => {
    const currentBook = this.book();
    if (!currentBook || currentBook.totalPages <= 0) return 0;
    return Math.min(100, Math.round((currentBook.currentPage / currentBook.totalPages) * 100));
  });

  protected readonly ebookSyncSummary = computed<{
    percent: number;
    projectedPage: number | null;
  } | null>(() => {
    const currentBook = this.book();
    const fraction = currentBook?.ebook?.progressFraction;
    if (typeof fraction !== 'number' || !Number.isFinite(fraction)) {
      return null;
    }
    const clamped = Math.max(0, Math.min(1, fraction));
    const percent = Math.round(clamped * 100);
    const projectedPage =
      currentBook && currentBook.totalPages > 0
        ? projectFractionWithAnchors(
            clamped,
            currentBook.totalPages,
            currentBook.ebook?.pageAnchors
          )
        : null;
    return { percent, projectedPage };
  });

  protected readonly hybridSyncSuggestion = computed(() => {
    const currentBook = this.book();
    if (!currentBook) {
      return null;
    }
    const suggestion = resolveBookHybridSyncSuggestion(currentBook);
    if (!suggestion) {
      return null;
    }
    const key = `${currentBook.id}:${suggestion.audiobookFraction}:${currentBook.currentPage}`;
    return this.dismissedHybridSyncKey() === key ? null : suggestion;
  });

  protected readonly hybridSyncPromptText = computed(() => {
    const currentBook = this.book();
    const suggestion = this.hybridSyncSuggestion();
    if (!currentBook || !suggestion) {
      return '';
    }
    return this.hybridSyncCopy()
      .prompt.replace('{percent}', String(suggestion.audiobookPercent))
      .replace('{page}', String(suggestion.projectedPage))
      .replace('{total}', String(currentBook.totalPages));
  });

  protected readonly hybridSyncApplyLabel = computed(() => {
    const suggestion = this.hybridSyncSuggestion();
    if (!suggestion) {
      return '';
    }
    return this.hybridSyncCopy().apply.replace('{page}', String(suggestion.projectedPage));
  });

  protected async applyHybridSyncToBook(): Promise<void> {
    const currentBook = this.book();
    const suggestion = this.hybridSyncSuggestion();
    if (!currentBook || !suggestion) {
      return;
    }
    const nowIso = new Date().toISOString();
    let nextEbook = currentBook.ebook;
    if (currentBook.ebook) {
      const nextFraction = roundFraction4(suggestion.audiobookFraction);
      const prevFraction = currentBook.ebook.progressFraction ?? 0;
      const moved = Math.abs(nextFraction - prevFraction) > 0.005;
      if (moved) {
        const { lastCfi: _staleCfi, ...rest } = currentBook.ebook;
        void _staleCfi;
        nextEbook = {
          ...rest,
          progressFraction: nextFraction,
          syncedFromPhysicalAt: nowIso,
        };
      }
    }
    const nextBook: Book = {
      ...currentBook,
      currentPage: suggestion.projectedPage,
      ...(nextEbook !== undefined ? { ebook: nextEbook } : {}),
      updatedAt: nowIso,
    };
    await this.booksService.update(currentBook.id, nextBook, { skipUndo: false });
    this.uiState.showToast(this.hybridSyncCopy().toast);
  }

  protected dismissHybridSyncSuggestion(): void {
    const currentBook = this.book();
    const suggestion = this.hybridSyncSuggestion();
    if (!currentBook || !suggestion) {
      return;
    }
    this.dismissedHybridSyncKey.set(
      `${currentBook.id}:${suggestion.audiobookFraction}:${currentBook.currentPage}`
    );
  }

  protected readonly bookQuotes = computed<ReadingAnnotation[]>(() => {
    const id = this.bookId();
    return this.readingAnnotationsService
      .annotations()
      .filter((ann) => ann.bookId === id && ann.type === 'quote');
  });

  protected openShareModal(): void {
    this.isShareModalOpen.set(true);
  }

  protected closeShareModal(): void {
    this.isShareModalOpen.set(false);
  }

  protected onRequestEdit(): void {
    this.editRequested.emit(this.bookId());
  }

  protected async reconsiderBook(): Promise<void> {
    const currentBook = this.book();
    if (!currentBook || currentBook.status !== 'discarded') {
      return;
    }

    try {
      await this.booksService.update(currentBook.id, {
        ...currentBook,
        status: 'pending',
        discardReason: undefined,
        updatedAt: new Date().toISOString(),
      });
      this.uiState.showToast(this.i18n.t().bookDetail.reconsiderToPendingAction);
    } catch (error) {
      console.error('[BookDetailModal] Failed to reconsider discarded book:', error);
    }
  }

  protected async markAsDiscarded(): Promise<void> {
    const currentBook = this.book();
    if (!currentBook || currentBook.status !== 'pending') {
      return;
    }

    try {
      await this.booksService.update(currentBook.id, {
        ...currentBook,
        status: 'discarded',
        updatedAt: new Date().toISOString(),
      });
      this.uiState.showToast(this.i18n.t().bookDetail.discardedBannerText);
    } catch (error) {
      console.error('[BookDetailModal] Failed to mark pending book as discarded:', error);
    }
  }

  protected async startReread(): Promise<void> {
    const currentBook = this.book();
    if (!currentBook || currentBook.status !== 'completed') {
      return;
    }

    const updated = await this.booksService.startReread(currentBook.id);
    if (updated) {
      this.uiState.showToast(this.i18n.t().bookDetail.rereadStartedToast);
    }
  }

  protected navigateToGenre(genre: string): void {
    this.closed.emit();
    void this.router.navigate(['/books'], { queryParams: { genre } });
  }

  protected navigateToSeries(seriesName: string): void {
    const trimmed = seriesName.trim();
    if (!trimmed) {
      return;
    }
    this.closed.emit();
    void this.router.navigate(['/series'], { queryParams: { saga: trimmed } });
  }

  protected navigateToShelf(shelf: string): void {
    this.closed.emit();
    void this.router.navigate(['/books'], { queryParams: { shelf } });
  }

  protected openLendForm(): void {
    this.lendBorrowerDraft.set('');
    this.lendDateDraft.set(formatLocalIsoDate());
    this.lendNotesDraft.set('');
    this.isLendFormOpen.set(true);
  }

  protected cancelLendForm(): void {
    this.isLendFormOpen.set(false);
  }

  protected onLendBorrowerInput(event: Event): void {
    this.lendBorrowerDraft.set((event.target as HTMLInputElement).value);
  }

  protected onLendDateInput(event: Event): void {
    this.lendDateDraft.set((event.target as HTMLInputElement).value);
  }

  protected onLendNotesInput(event: Event): void {
    this.lendNotesDraft.set((event.target as HTMLInputElement).value);
  }

  protected async saveLoan(): Promise<void> {
    const currentBook = this.book();
    const borrower = this.lendBorrowerDraft().trim();
    const lentDate = this.lendDateDraft().trim() || formatLocalIsoDate();
    if (!currentBook || !borrower) {
      return;
    }

    const notes = this.lendNotesDraft().trim();
    const updated = await this.booksService.lendBook(currentBook.id, {
      borrower,
      lentDate,
      ...(notes ? { notes } : {}),
    });
    if (updated) {
      this.isLendFormOpen.set(false);
      this.uiState.showToast(this.i18n.t().bookDetail.lentToast);
    }
  }

  protected async markAsReturned(): Promise<void> {
    const currentBook = this.book();
    if (!currentBook || !currentBook.loan) {
      return;
    }

    const updated = await this.booksService.markBookReturned(currentBook.id);
    if (updated) {
      this.uiState.showToast(this.i18n.t().bookDetail.returnedToast);
    }
  }

  protected openLogEditor(existingLog?: ReadingLog): void {
    this.editingLog.set(existingLog);
    this.showLogEditor.set(true);
  }

  protected closeLogEditor(): void {
    this.showLogEditor.set(false);
    this.editingLog.set(undefined);
  }

  protected toggleLogsExpanded(): void {
    this.showAllLogs.update((isExpanded) => !isExpanded);
  }

  protected async deleteLog(logId: string): Promise<void> {
    const log = this.bookLogs().find((l) => l.id === logId);
    const parentBook = this.book();
    const t = this.i18n.t();
    const confirmed = await this.confirmDialogService.confirm({
      title: t.books.confirmDeleteLogTitle,
      message: t.books.confirmDeleteLog,
      confirmLabel: t.confirmDialog.delete,
      cancelLabel: t.confirmDialog.cancel,
      severity: 'danger',
      suppressibleKey: 'deleteReadingLog',
      suppressCheckboxLabel: t.confirmDialog.dontAskAgainMinor,
      entityPreview: log
        ? {
            title: parentBook?.title ?? t.books.confirmDeleteLogUnknownBook,
            subtitle: formatLocalizedDate(log.date, true, this.i18n.intlLocale()),
            badge: `+${log.pagesRead} pp.`,
            coverUrl: parentBook?.coverUrl,
          }
        : undefined,
    });
    if (!confirmed) return;

    try {
      await this.readingLogService.remove(logId);
    } catch (error) {
      console.error('[BookDetailModal] Failed to delete reading session:', error);
    }
  }

  protected onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) {
      this.cancel();
    }
  }

  protected onAuthorClick(authorName: string): void {
    this.uiState.openAuthorModal(authorName);
  }

  protected handleEscape(): void {
    if (
      this.confirmDialogService.activeDialog() !== null ||
      this.isEbookAttachOpen() ||
      this.isEbookConverterOpen() ||
      this.isAudiobookAttachOpen() ||
      this.selectedQuoteForExport() !== null
    ) {
      return;
    }
    this.cancel();
  }

  protected openQuoteCardPreview(annotation: ReadingAnnotation): void {
    this.selectedQuoteForExport.set(annotation);
    this.quoteCardRequested.emit(annotation);
  }

  protected closeQuoteCardPreview(): void {
    this.selectedQuoteForExport.set(null);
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

  protected openEbookConverter(): void {
    this.isEbookConverterOpen.set(true);
  }

  protected closeEbookConverter(): void {
    this.isEbookConverterOpen.set(false);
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
      for (const key of event.selectedFields) {
        if (key === 'coverUrl' && event.extracted.coverDataUrl) {
          mergedPatch.coverUrl = event.extracted.coverDataUrl;
        } else if (key === 'title' && event.extracted.title) {
          mergedPatch.title = event.extracted.title;
        } else if (key === 'author' && event.extracted.author) {
          mergedPatch.author = event.extracted.author;
        } else if (key === 'publicationYear' && event.extracted.publicationYear !== undefined) {
          mergedPatch.publicationYear = event.extracted.publicationYear;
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

      await this.booksService.update(currentBook.id, {
        ...currentBook,
        ...merged,
        ebook: summary,
        updatedAt: now,
      });
    } finally {
      this.isEbookBusy.set(false);
    }
  }

  protected readonly getStatusBadgeClass = getStatusBadgeClass;

  protected openReader(bookId: string): void {
    this.closed.emit();
    void this.router.navigate(['/reader', bookId]);
  }

  protected openAudiobook(bookId: string): void {
    this.closed.emit();
    void this.router.navigate(['/listen', bookId]);
  }

  protected openReaderAtCfi(bookId: string, cfi: string): void {
    this.closed.emit();
    void this.router.navigate(['/reader', bookId], { queryParams: { cfi } });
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

  protected getStatusLabel(status: BookStatus): string {
    return this.i18n.t().status[status];
  }

  protected getFormatLabel(format?: BookFormat | string): string {
    return translateBookFormat(format, this.i18n.t().bookForm.formats);
  }

  protected getFormatLabels(book?: Book): string[] {
    return book ? translateBookFormats(book, this.i18n.t().bookForm.formats) : [];
  }

  protected getFormatsDisplay(book?: Book): string {
    return book ? formatBookFormatsLabel(book, this.i18n.t().bookForm.formats) : '';
  }

  protected getSeriesLabel(book?: Book): string {
    const name = book?.series?.name?.trim();
    if (!name) {
      return '';
    }

    const volume = book?.series?.volumeNumber
      ? ` · ${this.i18n.t().bookDetail.volumePrefix} ${book.series.volumeNumber}`
      : '';
    return `${name}${volume}`;
  }

  protected getRatingBadge(rating?: number): string {
    return formatRatingBadge(rating, this.i18n.t().books.noRating);
  }

  protected formatDate(date?: string): string {
    return formatLocalizedDate(date, true, this.i18n.intlLocale());
  }

  protected getLiteraryCategoryLabel(category: LiteraryCategory): string {
    return this.i18n.t().bookDetail.literaryCategories[category];
  }

  protected getOwnershipStatusLabel(status: BookOwnershipStatus): string {
    return this.i18n.t().bookDetail.ownershipStatuses[status];
  }

  protected formatPurchaseAmount(amount: number, currency?: string): string {
    return formatLocalizedCurrency(amount, currency || 'EUR', this.i18n.intlLocale());
  }
}
