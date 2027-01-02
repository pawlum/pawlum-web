import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { formatLocalIsoDate, getCurrentLocalDateTime } from '../../../../core/utils/date-formatter';
import {
  BOOK_STATUS_CONFIG,
  Book,
  ReadingGoals,
  ReadingLog,
} from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { ReadingStatsService } from '@domain/books/services/reading-stats.service';
import { CurrentlyReadingHeroComponent } from '../../components/currently-reading-hero/currently-reading-hero';
import {
  QuoteRecallWidgetComponent,
  RecallEntry,
} from '../../components/quote-recall-widget/quote-recall-widget';
import { AnnualGoalCardComponent } from '../../components/annual-goal-card/annual-goal-card';
import { MonthlyActivityWidgetComponent } from '../../components/monthly-activity-widget/monthly-activity-widget';
import { DiscoveryShelfWidgetComponent } from '../../components/discovery-shelf-widget/discovery-shelf-widget';
import { RecentActivityFeedComponent } from '../../components/recent-activity-feed/recent-activity-feed';
import { ExploreBookPreviewModal } from '@features/explore/components/explore-book-preview-modal/explore-book-preview-modal';
import type { ExploreBookItem } from '@features/explore/models/explore.model';
import { ReadingLogEditorComponent } from '@features/books/components/modals/reading-log-editor/reading-log-editor';
import { BookDetailModalComponent } from '@features/books/components/modals/book-detail-modal/book-detail-modal';
import { BookEditModalComponent } from '@features/books/components/modals/book-edit-modal/book-edit-modal';
import { QuoteCardPreviewModalComponent } from '@features/books/components/modals/quote-card-preview-modal/quote-card-preview-modal';
import { ReadingSessionsHistoryModalComponent } from '@shared/components/reading-sessions-history-modal/reading-sessions-history-modal';
import { DayActivityModalComponent } from '@shared/components/day-activity-modal/day-activity-modal';

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [
    RouterLink,
    CurrentlyReadingHeroComponent,
    QuoteRecallWidgetComponent,
    AnnualGoalCardComponent,
    MonthlyActivityWidgetComponent,
    DiscoveryShelfWidgetComponent,
    RecentActivityFeedComponent,
    ExploreBookPreviewModal,
    ReadingLogEditorComponent,
    BookDetailModalComponent,
    BookEditModalComponent,
    QuoteCardPreviewModalComponent,
    ReadingSessionsHistoryModalComponent,
    DayActivityModalComponent,
  ],
  templateUrl: './dashboard-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {
  private readonly router = inject(Router);
  private readonly booksService = inject(BooksService);
  private readonly readingLogService = inject(ReadingLogService);
  private readonly readingStatsService = inject(ReadingStatsService);
  private readonly readingAnnotationsService = inject(ReadingAnnotationsService);
  private readonly appPreferences = inject(AppPreferencesService);
  protected readonly i18n = inject(I18nService);

  protected readonly stats = this.readingStatsService.stats;
  protected readonly goals = this.readingStatsService.goals;
  protected readonly allBooks = this.booksService.books;
  protected readonly activeBooksCount = computed(
    () => this.allBooks().filter((book) => book.status !== 'discarded').length
  );
  protected readonly allLogs = this.readingLogService.readingLogs;
  protected readonly recallCandidates = this.readingAnnotationsService.recallCandidates;
  protected readonly showQuoteRecall = computed(
    () => this.appPreferences.showDashboardQuoteRecall() && this.recallCandidates().length > 0
  );
  protected readonly showDiscoveryShelf = computed(() =>
    this.appPreferences.showDashboardDiscoveryShelf()
  );
  protected readonly BOOK_STATUS_CONFIG = BOOK_STATUS_CONFIG;

  protected readonly selectedActiveBookId = signal<string | null>(null);
  protected readonly selectedBookForLog = signal<Book | null>(null);
  private readonly selectedBookForDetailId = signal<string | null>(null);
  protected readonly selectedBookForEditId = signal<string | null>(null);
  protected readonly selectedQuoteForExport = signal<RecallEntry | null>(null);
  protected readonly selectedExploreBook = signal<ExploreBookItem | null>(null);
  protected readonly showSessionsHistory = signal(false);
  protected readonly editingSessionLog = signal<ReadingLog | null>(null);
  protected readonly selectedActivityDate = signal<string | null>(null);

  constructor() {
    void this.readingAnnotationsService.ensureInitialized();
  }

  protected readonly selectedBookForDetail = computed<Book | null>(() => {
    const id = this.selectedBookForDetailId();
    if (!id) {
      return null;
    }
    return this.allBooks().find((b) => b.id === id) ?? null;
  });

  protected readonly activeReadingBooks = computed<Book[]>(() => {
    return this.allBooks()
      .filter((book) => book.status === 'reading')
      .sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : b.updatedAt < a.updatedAt ? -1 : 0));
  });

  protected readonly primaryActiveBook = computed<Book | null>(() => {
    const active = this.activeReadingBooks();
    if (active.length === 0) {
      return null;
    }

    const selectedId = this.selectedActiveBookId();
    if (selectedId) {
      const found = active.find((b) => b.id === selectedId);
      if (found) {
        return found;
      }
    }

    return active[0];
  });

  protected readonly otherActiveBooks = computed<Book[]>(() => {
    const primary = this.primaryActiveBook();
    if (!primary) {
      return [];
    }
    return this.activeReadingBooks().filter((b) => b.id !== primary.id);
  });

  protected readonly pendingBooks = computed<Book[]>(() => {
    return this.allBooks().filter((book) => book.status === 'pending');
  });

  protected async handlePageUpdate(event: { bookId: string; newPage: number }): Promise<void> {
    const book = this.allBooks().find((b) => b.id === event.bookId);
    if (!book) {
      return;
    }

    const delta = event.newPage - book.currentPage;
    if (delta > 0) {
      await this.readingLogService.add({
        id: crypto.randomUUID(),
        bookId: event.bookId,
        date: getCurrentLocalDateTime(),
        pagesRead: delta,
        createdAt: new Date().toISOString(),
      });
    } else if (delta < 0) {
      await this.booksService.update(event.bookId, {
        ...book,
        currentPage: event.newPage,
        status: event.newPage === 0 && book.status === 'reading' ? 'pending' : book.status,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  protected handleSelectActiveBook(book: Book): void {
    this.selectedActiveBookId.set(book.id);
  }

  protected async handleStartReading(book: Book): Promise<void> {
    const updated: Book = {
      ...book,
      status: 'reading',
      startDate: book.startDate || formatLocalIsoDate(),
      updatedAt: new Date().toISOString(),
    };
    await this.booksService.update(book.id, updated);
    this.selectedActiveBookId.set(book.id);
  }

  protected handleOpenCreateModal(): void {
    this.booksService.openCreateModal();
  }

  protected handleOpenFullLog(book: Book): void {
    this.selectedBookForLog.set(book);
  }

  protected handleReadBook(book: Book): void {
    void this.router.navigate(['/reader', book.id]);
  }

  protected handleListenBook(book: Book): void {
    void this.router.navigate(['/listen', book.id]);
  }

  protected handleOpenAnnotationInReader(event: { book: Book; cfi: string }): void {
    void this.router.navigate(['/reader', event.book.id], {
      queryParams: { cfi: event.cfi },
    });
  }

  protected handleExportQuoteCard(entry: RecallEntry): void {
    this.selectedQuoteForExport.set(entry);
  }

  protected handleCloseFullLog(): void {
    this.selectedBookForLog.set(null);
  }

  protected handleSelectBook(book: Book): void {
    this.selectedBookForDetailId.set(book.id);
  }

  protected handleCloseDetail(): void {
    this.selectedBookForDetailId.set(null);
  }

  protected handleEditRequestedFromDetail(bookId: string): void {
    this.handleCloseDetail();
    this.selectedBookForEditId.set(bookId);
  }

  protected handleCloseEdit(): void {
    this.selectedBookForEditId.set(null);
  }

  protected handleGoalsUpdated(newGoals: ReadingGoals): void {
    this.readingStatsService.saveGoals(newGoals);
  }

  protected handleActivityDaySelected(dateIso: string): void {
    this.selectedActivityDate.set(dateIso);
  }

  protected handleCloseDayActivity(): void {
    this.selectedActivityDate.set(null);
  }

  protected handleSelectBookFromDayActivity(bookId: string): void {
    this.selectedActivityDate.set(null);
    this.selectedBookForDetailId.set(bookId);
  }

  protected handleSelectBookFromHistory(bookId: string): void {
    this.showSessionsHistory.set(false);
    this.selectedBookForDetailId.set(bookId);
  }
}
