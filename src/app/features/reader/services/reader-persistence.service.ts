import { DOCUMENT, DestroyRef, Injectable, inject } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { UiStateService } from '@core/services/ui-state.service';
import { Book } from '@domain/books/models/book.model';
import { EbookPageAnchor } from '@domain/books/models/ebook.model';
import { withAddedBookFormat } from '@domain/books/utils/book-format.utils';
import { syncEbookProgressFromPhysical } from '@domain/books/utils/ebook-sync.utils';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { EbookAttachConfirmEvent } from '@features/books/components/modals/ebook-attach-modal/ebook-attach-modal';
import {
  applyEbookMetadataMergePlan,
  buildEbookAttachment,
} from '@features/books/utils/ebook-metadata-merge.utils';
import { ReaderLoadError, ReaderLocationState, ReaderTextSelection } from '../models/reader.model';
import { loadReaderBookAndFile } from '../utils/reader-context-load.utils';
import {
  projectReaderProgress,
  ReaderAnnotationPersistence,
  type PendingProgressUpdate,
} from '../utils/reader-persistence-sync.utils';
import {
  ReaderSessionLogSummary,
  ReaderSessionTrackerService,
} from './reader-session-tracker.service';

export interface ScheduleProgressOptions {
  preservePhysicalPage?: boolean;
  clearPhysicalSyncFlag?: boolean;
  pageAnchors?: EbookPageAnchor[];
}

export type ReaderContextLoadResult =
  | {
      ok: true;
      book: Book;
      blob: Blob | File;
      fileName: string;
    }
  | {
      ok: false;
      book: Book | null;
      error: ReaderLoadError;
    };

const PROGRESS_DEBOUNCE_MS = 800;

@Injectable({
  providedIn: 'root',
})
export class ReaderPersistenceService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly booksService = inject(BooksService);
  private readonly ebookStorage = inject(EbookStorageService);
  private readonly readingLogService = inject(ReadingLogService);
  private readonly annotationsService = inject(ReadingAnnotationsService);
  private readonly sessionTracker = inject(ReaderSessionTrackerService);
  private readonly uiState = inject(UiStateService);
  private readonly i18n = inject(I18nService);
  private readonly annotationPersistence = new ReaderAnnotationPersistence(
    this.annotationsService,
    this.uiState,
    this.i18n
  );

  private progressDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingProgress: PendingProgressUpdate | null = null;
  private onProgressBookUpdated: ((book: Book) => void) | null = null;

  private readonly onPageHide = (): void => {
    void this.flushProgress();
  };

  constructor() {
    const win = this.document.defaultView;
    win?.addEventListener('pagehide', this.onPageHide);

    this.destroyRef.onDestroy(() => {
      win?.removeEventListener('pagehide', this.onPageHide);
      if (this.progressDebounceTimer !== null) {
        clearTimeout(this.progressDebounceTimer);
        this.progressDebounceTimer = null;
      }
      void this.flushProgress();
    });
  }

  hasPendingProgress(): boolean {
    return this.pendingProgress !== null;
  }

  hasActiveSessionOrPending(): boolean {
    return this.hasPendingProgress() || this.sessionTracker.isTracking();
  }

  startSession(bookId: string, currentPage: number): void {
    this.sessionTracker.startSession(bookId, currentPage);
  }

  updateCurrentPage(page: number): void {
    this.sessionTracker.updateCurrentPage(page);
  }

  syncBaselinePage(page: number, force = false): void {
    this.sessionTracker.syncBaselinePage(page, force);
  }

  recordInteraction(): void {
    this.sessionTracker.recordInteraction();
  }

  async finalizeSession(
    fallbackBook?: Book | null,
    onBookUpdated?: (book: Book) => void
  ): Promise<void> {
    await this.flushProgress(fallbackBook, onBookUpdated);
    const summary = await this.sessionTracker.stopSession();
    if (summary) {
      this.uiState.showToast(this.formatSessionToast(summary));
    }
  }

  computeAveragePagesPerHour(): number {
    let timedPages = 0;
    let timedMinutes = 0;
    for (const log of this.readingLogService.readingLogs()) {
      const minutes = Math.max(log.timeSpentMinutes ?? 0, 0);
      if (minutes > 0 && log.pagesRead > 0) {
        timedPages += log.pagesRead;
        timedMinutes += minutes;
      }
    }
    return timedMinutes > 0 ? Math.round((timedPages / timedMinutes) * 60) : 0;
  }

  loadBookAndFile(bookId: string): Promise<ReaderContextLoadResult> {
    return loadReaderBookAndFile(bookId, this.booksService, this.ebookStorage, this.i18n);
  }

  scheduleProgressPersist(
    bookId: string,
    location: ReaderLocationState,
    allowPendingToReading: boolean,
    onBookUpdated?: (book: Book) => void,
    options?: ScheduleProgressOptions
  ): void {
    this.onProgressBookUpdated = onBookUpdated ?? this.onProgressBookUpdated;
    const sameBook = this.pendingProgress?.bookId === bookId;
    const preservePhysicalPage = options?.preservePhysicalPage ?? false;
    const clearPhysicalSyncFlag = options?.clearPhysicalSyncFlag ?? !preservePhysicalPage;
    const nextPageAnchors =
      options?.pageAnchors !== undefined
        ? options.pageAnchors
        : sameBook
          ? this.pendingProgress?.pageAnchors
          : undefined;
    this.pendingProgress = {
      bookId,
      location,
      allowPendingToReading:
        allowPendingToReading ||
        (sameBook && (this.pendingProgress?.allowPendingToReading ?? false)),
      preservePhysicalPage,
      clearPhysicalSyncFlag:
        clearPhysicalSyncFlag ||
        (sameBook && (this.pendingProgress?.clearPhysicalSyncFlag ?? false)),
      ...(nextPageAnchors !== undefined ? { pageAnchors: nextPageAnchors } : {}),
    };
    if (this.progressDebounceTimer !== null) {
      clearTimeout(this.progressDebounceTimer);
    }
    this.progressDebounceTimer = setTimeout(() => {
      this.progressDebounceTimer = null;
      void this.flushProgress();
    }, PROGRESS_DEBOUNCE_MS);
  }

  async flushProgress(
    fallbackBook?: Book | null,
    onBookUpdated?: (book: Book) => void
  ): Promise<Book | null> {
    if (this.progressDebounceTimer !== null) {
      clearTimeout(this.progressDebounceTimer);
      this.progressDebounceTimer = null;
    }

    const pending = this.pendingProgress;
    this.pendingProgress = null;
    const notifyUpdated = onBookUpdated ?? this.onProgressBookUpdated;
    if (!pending) {
      return null;
    }

    const latestBook =
      (await this.booksService.getById(pending.bookId)) ??
      (fallbackBook?.id === pending.bookId ? fallbackBook : undefined);
    if (!latestBook?.ebook) {
      return null;
    }

    const updatedBook = projectReaderProgress({ ...latestBook, ebook: latestBook.ebook }, pending);

    await this.booksService.update(latestBook.id, updatedBook, { source: 'reader' });
    notifyUpdated?.(updatedBook);
    return updatedBook;
  }

  formatSessionToast(summary: ReaderSessionLogSummary): string {
    const t = this.i18n.t().reader;
    if (summary.pagesRead > 0 && summary.timeSpentMinutes > 0) {
      return t.sessionSavedToast
        .replace('{pages}', String(summary.pagesRead))
        .replace('{minutes}', String(summary.timeSpentMinutes));
    }
    if (summary.pagesRead > 0) {
      return t.sessionSavedPagesOnly.replace('{pages}', String(summary.pagesRead));
    }
    return t.sessionSavedMinutesOnly.replace('{minutes}', String(summary.timeSpentMinutes));
  }

  readonly toggleBookmark = (book: Book | null, location: ReaderLocationState) =>
    this.annotationPersistence.toggleBookmark(book, location);
  readonly addQuickAnnotation = (
    book: Book | null,
    location: ReaderLocationState,
    type: 'quote' | 'note',
    content: string
  ) => this.annotationPersistence.addQuickAnnotation(book, location, type, content);
  readonly saveSelectionAnnotation = (
    book: Book | null,
    location: ReaderLocationState,
    selection: ReaderTextSelection,
    type: 'quote' | 'note' | 'bookmark',
    commentary?: string
  ) =>
    this.annotationPersistence.saveSelectionAnnotation(book, location, selection, type, commentary);

  async deleteBookmark(annotationId: string): Promise<void> {
    await this.annotationsService.deleteAnnotation(annotationId);
  }

  async resetPageAnchors(
    currentBook: Book,
    onBookUpdated?: (book: Book) => void
  ): Promise<Book | null> {
    if (!currentBook.ebook) {
      return null;
    }

    if (this.pendingProgress?.bookId === currentBook.id) {
      this.pendingProgress = {
        ...this.pendingProgress,
        pageAnchors: [],
      };
    }

    const latestBook = (await this.booksService.getById(currentBook.id)) ?? currentBook;
    if (!latestBook.ebook) {
      return null;
    }

    const { pageAnchors: _removed, ...restEbook } = latestBook.ebook;
    void _removed;
    const updatedBook: Book = {
      ...latestBook,
      ebook: restEbook,
      updatedAt: new Date().toISOString(),
    };

    await this.booksService.update(latestBook.id, updatedBook, { source: 'reader' });
    (onBookUpdated ?? this.onProgressBookUpdated)?.(updatedBook);
    this.uiState.showToast(this.i18n.t().reader.calibrationResetToast);
    return updatedBook;
  }

  async attachEbook(currentBook: Book, event: EbookAttachConfirmEvent): Promise<void> {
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

    const nextTotalPages = merged.totalPages ?? currentBook.totalPages;
    const syncedSummary =
      currentBook.currentPage > 0 && nextTotalPages > 0
        ? syncEbookProgressFromPhysical(summary, currentBook.currentPage, nextTotalPages, now)
        : summary;

    const updatedBook = withAddedBookFormat(
      {
        ...currentBook,
        ...merged,
        ebook: syncedSummary,
        updatedAt: now,
      },
      'Ebook'
    );

    await this.booksService.update(currentBook.id, updatedBook, { source: 'reader' });
  }
}
