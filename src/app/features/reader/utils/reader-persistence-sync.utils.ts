import type { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import type { UiStateService } from '@core/services/ui-state.service';
import type { I18nService } from '@core/i18n/i18n.service';
import type { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import type { ReaderTextSelection } from '../models/reader.model';
import { formatLocalIsoDate } from '@core/utils/date-formatter';
import type { Book } from '@domain/books/models/book.model';
import type { EbookPageAnchor } from '@domain/books/models/ebook.model';
import type { ReaderLocationState } from '../models/reader.model';
import { projectFractionWithAnchors, resolveReaderBookStatus } from './reader-progress.utils';

export interface PendingProgressUpdate {
  bookId: string;
  location: ReaderLocationState;
  allowPendingToReading: boolean;
  preservePhysicalPage: boolean;
  clearPhysicalSyncFlag: boolean;
  pageAnchors?: EbookPageAnchor[];
}

export function projectReaderProgress(
  latestBook: Book & { ebook: NonNullable<Book['ebook']> },
  pending: PendingProgressUpdate
): Book {
  const effectiveAnchors =
    pending.pageAnchors !== undefined ? pending.pageAnchors : latestBook.ebook.pageAnchors;
  const rawProjectedPage = projectFractionWithAnchors(
    pending.location.fraction,
    latestBook.totalPages,
    effectiveAnchors
  );
  const nextStatus =
    !pending.preservePhysicalPage && pending.allowPendingToReading
      ? resolveReaderBookStatus(
          latestBook.status,
          pending.location.fraction,
          rawProjectedPage,
          latestBook.totalPages
        )
      : latestBook.status;
  const projectedPage = pending.preservePhysicalPage
    ? latestBook.currentPage
    : nextStatus === 'completed' && latestBook.totalPages > 0
      ? latestBook.totalPages
      : rawProjectedPage;
  const today = formatLocalIsoDate();
  const now = new Date().toISOString();

  const {
    syncedFromPhysicalAt: prevSyncAt,
    pageAnchors: _prevAnchors,
    ...restEbook
  } = latestBook.ebook;
  void _prevAnchors;
  const nextSyncedAt = pending.clearPhysicalSyncFlag ? undefined : prevSyncAt;

  const updatedBook: Book = {
    ...latestBook,
    currentPage: projectedPage,
    status: nextStatus,
    startDate: nextStatus === 'reading' && !latestBook.startDate ? today : latestBook.startDate,
    endDate: nextStatus === 'completed' ? latestBook.endDate || today : latestBook.endDate,
    ebook: {
      ...restEbook,
      ...(pending.location.cfi ? { lastCfi: pending.location.cfi } : {}),
      progressFraction: pending.location.fraction,
      ...(nextSyncedAt ? { syncedFromPhysicalAt: nextSyncedAt } : {}),
      ...(effectiveAnchors?.length ? { pageAnchors: effectiveAnchors } : {}),
    },
    updatedAt: now,
  };

  return updatedBook;
}

export class ReaderAnnotationPersistence {
  constructor(
    private readonly annotationsService: ReadingAnnotationsService,
    private readonly uiState: UiStateService,
    private readonly i18n: I18nService
  ) {}
  async toggleBookmark(
    activeBook: Book | null,
    location: ReaderLocationState
  ): Promise<'added' | 'removed' | null> {
    if (!activeBook?.ebook || !location.cfi) {
      return null;
    }

    await this.annotationsService.ensureInitialized();
    const existing = this.annotationsService
      .getByBookId(activeBook.id)
      .find((item) => item.type === 'bookmark' && item.cfi === location.cfi);

    if (existing) {
      await this.annotationsService.deleteAnnotation(existing.id);
      return 'removed';
    }

    await this.annotationsService.addAnnotation({
      bookId: activeBook.id,
      type: 'bookmark',
      content: location.chapterLabel || activeBook.title,
      cfi: location.cfi,
      chapter: location.chapterLabel,
      progressFraction: location.fraction,
      pageNumber: projectFractionWithAnchors(
        location.fraction,
        activeBook.totalPages,
        activeBook.ebook?.pageAnchors
      ),
    });
    return 'added';
  }

  async addQuickAnnotation(
    activeBook: Book | null,
    location: ReaderLocationState,
    type: 'quote' | 'note',
    content: string
  ): Promise<ReadingAnnotation | null> {
    const trimmed = content.trim();
    if (!activeBook || !trimmed) {
      return null;
    }

    await this.annotationsService.ensureInitialized();
    const created = await this.annotationsService.addAnnotation({
      bookId: activeBook.id,
      type,
      content: trimmed,
      cfi: location.cfi,
      chapter: location.chapterLabel,
      progressFraction: location.fraction,
      pageNumber: projectFractionWithAnchors(
        location.fraction,
        activeBook.totalPages,
        activeBook.ebook?.pageAnchors
      ),
    });
    this.uiState.showToast(this.i18n.t().reader.annotationsSavedToast);
    return created;
  }

  async saveSelectionAnnotation(
    activeBook: Book | null,
    location: ReaderLocationState,
    selection: ReaderTextSelection,
    type: 'quote' | 'note' | 'bookmark',
    commentary?: string
  ): Promise<ReadingAnnotation | null> {
    const trimmedText = selection.text.trim();
    if (!activeBook || !trimmedText) {
      return null;
    }

    await this.annotationsService.ensureInitialized();
    const resolvedCfi = selection.cfi ?? location.cfi;
    const resolvedFraction = selection.progressFraction ?? location.fraction;
    const resolvedChapter = selection.chapterLabel ?? location.chapterLabel;
    const trimmedCommentary = commentary?.trim();

    const content =
      type === 'bookmark' && trimmedText.length > 120
        ? `${trimmedText.slice(0, 117)}…`
        : trimmedText;

    const created = await this.annotationsService.addAnnotation({
      bookId: activeBook.id,
      type,
      content,
      ...(type === 'note' && trimmedCommentary ? { commentary: trimmedCommentary } : {}),
      cfi: resolvedCfi,
      chapter: resolvedChapter,
      progressFraction: resolvedFraction,
      pageNumber: projectFractionWithAnchors(
        resolvedFraction,
        activeBook.totalPages,
        activeBook.ebook?.pageAnchors
      ),
    });

    this.uiState.showToast(
      type === 'bookmark'
        ? this.i18n.t().reader.selectionBookmarkSavedToast
        : this.i18n.t().reader.annotationsSavedToast
    );
    return created;
  }
}
