import { Injectable, inject, signal } from '@angular/core';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { EbookAttachConfirmEvent } from '@features/books/components/modals/ebook-attach-modal/ebook-attach-modal';
import { ReaderLoadError, ReaderLocationState, ReaderTocItem } from '../models/reader.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { UndoHistoryService } from '@core/services/undo-history.service';
import { handleReaderKeydown } from '../utils/reader-keyboard.utils';
import { ReaderCalibrationSyncService } from './reader-calibration-sync.service';
import { ReaderPersistenceService } from './reader-persistence.service';
import { ReaderUiService } from './reader-ui.service';
import { ReaderUndoCoordinatorService } from './reader-undo-coordinator.service';

export interface ReaderHistoryTargetViewport {
  goTo: (target: string) => Promise<void>;
  goToFraction: (fraction: number) => Promise<void>;
}

/**
 * Component-scoped coordinator handling eBook context loading, attachment,
 * and undo/redo history restoration for ReaderPageComponent.
 */
@Injectable()
export class ReaderLoaderService {
  private readonly persistence = inject(ReaderPersistenceService);
  private readonly booksService = inject(BooksService);
  private readonly annotationsService = inject(ReadingAnnotationsService);
  private readonly ui = inject(ReaderUiService);
  private readonly calibrationSync = inject(ReaderCalibrationSyncService);
  private readonly undoCoordinator = inject(ReaderUndoCoordinatorService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly undoHistory = inject(UndoHistoryService);

  readonly isLoading = signal<boolean>(true);
  readonly book = signal<Book | null>(null);
  readonly ebookFile = signal<Blob | File | null>(null);
  readonly ebookFileName = signal<string>('book.epub');
  readonly errorState = signal<ReaderLoadError | null>(null);
  readonly toc = signal<ReaderTocItem[]>([]);
  readonly isAttaching = signal<boolean>(false);

  private loadToken = 0;

  readonly syncUpdatedBook = (updatedBook: Book): void => {
    if (this.book()?.id === updatedBook.id) {
      this.book.set(updatedBook);
    }
  };

  async loadReaderContext(bookId: string): Promise<void> {
    const token = ++this.loadToken;
    await this.persistence.finalizeSession(this.book(), this.syncUpdatedBook);
    if (token !== this.loadToken) {
      return;
    }

    this.isLoading.set(true);
    this.errorState.set(null);
    this.ebookFile.set(null);
    this.toc.set([]);
    this.ui.activeDrawer.set(null);

    try {
      void this.annotationsService.ensureInitialized();
      const result = await this.persistence.loadBookAndFile(bookId);
      if (token !== this.loadToken) {
        return;
      }

      this.book.set(result.book);
      if (!result.ok) {
        this.errorState.set(result.error);
        return;
      }

      this.calibrationSync.resetForLoadedBook(result.book);
      this.persistence.startSession(result.book.id, result.book.currentPage);
      this.ebookFileName.set(result.fileName);
      this.ebookFile.set(result.blob);
    } finally {
      if (token === this.loadToken) {
        this.isLoading.set(false);
      }
    }
  }

  async attachEbookAndReload(event: EbookAttachConfirmEvent): Promise<void> {
    const currentBook = this.book();
    if (!currentBook) {
      return;
    }
    this.isAttaching.set(true);
    try {
      await this.persistence.attachEbook(currentBook, event);
      await this.loadReaderContext(currentBook.id);
    } finally {
      this.isAttaching.set(false);
    }
  }

  async applyHistoryState(
    bookId: string,
    targetLocation: ReaderLocationState,
    targetBook: Book,
    viewport: ReaderHistoryTargetViewport | undefined,
    setLocation: (location: ReaderLocationState) => void
  ): Promise<void> {
    await this.booksService.update(bookId, targetBook, { source: 'undo' });
    this.syncUpdatedBook(targetBook);
    this.persistence.syncBaselinePage(targetBook.currentPage, true);
    if (this.book()?.id === bookId && viewport) {
      this.undoCoordinator.markApplyingHistoryNavigation();
      await (targetLocation.cfi
        ? viewport.goTo(targetLocation.cfi)
        : viewport.goToFraction(targetLocation.fraction));
      setLocation(targetLocation);
      this.calibrationSync.setLastCommittedLocation(targetLocation);
    }
  }

  dispatchKeydown(
    event: KeyboardEvent,
    isAttachModalOpen: boolean,
    actions: {
      closeDrawer: () => void;
      toggleHud: () => void;
      toggleDrawer: (drawer: 'toc' | 'search' | 'bookmarks' | 'appearance') => void;
      toggleFullscreen: () => Promise<void>;
      goNext: () => Promise<void>;
      goPrev: () => Promise<void>;
      zoomIn?: () => void;
      zoomOut?: () => void;
      resetZoom?: () => void;
    }
  ): void {
    this.persistence.recordInteraction();
    this.ui.dismissTapHint();
    handleReaderKeydown(event, {
      isBlocked: isAttachModalOpen || Boolean(this.errorState()),
      activeDrawer: this.ui.activeDrawer(),
      hudVisible: this.ui.hudVisible(),
      shortcuts: this.appPreferences.effectiveKeyboardShortcuts(),
      closeDrawer: actions.closeDrawer,
      hideHud: () => this.ui.hudVisible.set(false),
      openSearchDrawer: () => {
        this.ui.hudVisible.set(true);
        this.ui.activeDrawer.set('search');
      },
      toggleHud: actions.toggleHud,
      toggleDrawer: actions.toggleDrawer,
      toggleAppearance: () => actions.toggleDrawer('appearance'),
      toggleFullscreen: () => void actions.toggleFullscreen(),
      goNext: () => void actions.goNext(),
      goPrev: () => void actions.goPrev(),
      zoomIn: actions.zoomIn,
      zoomOut: actions.zoomOut,
      resetZoom: actions.resetZoom,
      undo: () => this.undoHistory.canUndo() && void this.undoHistory.undo(),
      redo: () => this.undoHistory.canRedo() && void this.undoHistory.redo(),
    });
  }
}
