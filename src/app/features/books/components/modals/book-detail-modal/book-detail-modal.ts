import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  computed,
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
import { formatLocalizedDate } from '../../../../../core/utils/date-formatter';
import {
  formatRatingBadge,
  getStatusBadgeClass,
} from '../../../../../shared/utils/book-display.utils';
import { Book, BookStatus, ReadingLog } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { LucideDynamicIcon, LucideShare2 } from '@core/icons/lucide-icons';
import { EntityShareModalComponent } from '@shared/components/entity-share-modal/entity-share-modal';
import { sortBookLogs } from './book-detail-modal.utils';
import { BookDetailMediaController } from './book-detail-media.controller';
import { translateBookFormats } from '../../../utils/book-form.utils';
import { AudiobookAttachModalComponent } from '../audiobook-attach-modal/audiobook-attach-modal';
import { EbookAttachModalComponent } from '../ebook-attach-modal/ebook-attach-modal';
import { EbookConverterModalComponent } from '@features/settings/components/ebook-converter-modal/ebook-converter-modal';
import { BookAnnotationsSectionComponent } from '../book-annotations-section/book-annotations-section';
import { BookDetailCoverRailComponent } from './sections/book-detail-cover-rail/book-detail-cover-rail';
import { BookDetailMediaCardsComponent } from './sections/book-detail-media-cards/book-detail-media-cards';
import { BookDetailMetadataBlockComponent } from './sections/book-detail-metadata-block/book-detail-metadata-block';
import { BookDetailSessionsSectionComponent } from './sections/book-detail-sessions-section/book-detail-sessions-section';
import { QuoteCardPreviewModalComponent } from '../quote-card-preview-modal/quote-card-preview-modal';
import { ReadingLogEditorComponent } from '../reading-log-editor/reading-log-editor';

@Component({
  selector: 'app-book-detail-modal',
  standalone: true,
  imports: [
    AudiobookAttachModalComponent,
    BookAnnotationsSectionComponent,
    BookDetailMetadataBlockComponent,
    BookDetailMediaCardsComponent,
    BookDetailCoverRailComponent,
    BookDetailSessionsSectionComponent,
    EbookAttachModalComponent,
    EbookConverterModalComponent,
    EntityShareModalComponent,
    LucideDynamicIcon,
    QuoteCardPreviewModalComponent,
    ReadingLogEditorComponent,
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
  protected readonly Share2 = LucideShare2;
  protected readonly isShareModalOpen = signal<boolean>(false);
  protected readonly selectedQuoteForExport = signal<ReadingAnnotation | null>(null);

  constructor() {
    this.uiState.acquireScrollLock();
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

  protected readonly media = new BookDetailMediaController(() => this.book());

  protected readonly totalReadsCount = computed<number>(() => {
    const currentBook = this.book();
    if (!currentBook) {
      return 0;
    }
    const pastReads = currentBook.readHistory?.length ?? 0;
    return pastReads + (currentBook.status === 'completed' ? 1 : 0);
  });

  protected readonly bookTint = computed<string | null>(() => {
    const currentBook = this.book();
    return currentBook ? this.coverColorService.getTint(currentBook, 'high') : null;
  });

  protected readonly bookLogs = computed<ReadingLog[]>(() =>
    sortBookLogs(this.readingLogService.readingLogs(), this.bookId())
  );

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

  protected openLogEditor(existingLog?: ReadingLog): void {
    this.editingLog.set(existingLog);
    this.showLogEditor.set(true);
  }

  protected closeLogEditor(): void {
    this.showLogEditor.set(false);
    this.editingLog.set(undefined);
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
      this.media.isEbookAttachOpen() ||
      this.media.isEbookConverterOpen() ||
      this.media.isAudiobookAttachOpen() ||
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

  protected getFormatLabels(book?: Book): string[] {
    return book ? translateBookFormats(book, this.i18n.t().bookForm.formats) : [];
  }

  protected getRatingBadge(rating?: number): string {
    return formatRatingBadge(rating, this.i18n.t().books.noRating);
  }
}
