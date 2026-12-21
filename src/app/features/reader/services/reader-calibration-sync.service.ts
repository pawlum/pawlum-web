import { Injectable, inject, signal } from '@angular/core';
import { Book } from '@domain/books/models/book.model';
import { ReaderLocationState } from '../models/reader.model';
import {
  buildBookWithAdjustedAnchor,
  hasReaderLocationMovedSignificantly,
  isMinorPhysicalSyncSettle,
} from '../utils/reader-calibration.utils';
import { projectFractionWithAnchors } from '../utils/reader-progress.utils';
import { ReaderPersistenceService } from './reader-persistence.service';
import {
  ReaderUndoApplyContext,
  ReaderUndoCoordinatorService,
} from './reader-undo-coordinator.service';

export interface CalibrationSyncCallbacks {
  getBook: () => Book | null;
  setBook: (book: Book) => void;
  getLocation: () => ReaderLocationState;
  syncUpdatedBook: (book: Book) => void;
  undoContext: ReaderUndoApplyContext;
}

/**
 * Component-scoped coordinator managing initial relocate settling,
 * physical-to-ebook calibration anchors, and undo scheduling.
 */
@Injectable()
export class ReaderCalibrationSyncService {
  private readonly persistence = inject(ReaderPersistenceService);
  private readonly undoCoordinator = inject(ReaderUndoCoordinatorService);

  readonly physicalSyncBannerPage = signal<number | null>(null);
  readonly isAdjustingPosition = signal<boolean>(false);

  private hasSeenInitialRelocate = false;
  private initialRelocateAtMs = 0;
  private lastCommittedLocation: ReaderLocationState | null = null;
  private lastAnchorFraction: number | null = null;

  resetForLoadedBook(book: Book): void {
    this.hasSeenInitialRelocate = false;
    this.initialRelocateAtMs = 0;
    this.lastCommittedLocation = null;
    this.lastAnchorFraction = null;
    this.undoCoordinator.clear();
    this.isAdjustingPosition.set(false);
    this.physicalSyncBannerPage.set(
      book.ebook?.syncedFromPhysicalAt && book.currentPage > 0 ? book.currentPage : null
    );
  }

  setLastCommittedLocation(location: ReaderLocationState): void {
    this.lastCommittedLocation = location;
  }

  handleLocationChanged(nextLocation: ReaderLocationState, cb: CalibrationSyncCallbacks): void {
    const currentBook = cb.getBook();
    if (!currentBook) {
      return;
    }

    const projectedPage = projectFractionWithAnchors(
      nextLocation.fraction,
      currentBook.totalPages,
      currentBook.ebook?.pageAnchors
    );

    if (!this.hasSeenInitialRelocate) {
      this.hasSeenInitialRelocate = true;
      this.initialRelocateAtMs = performance.now();
      this.lastCommittedLocation = nextLocation;
      this.persistence.syncBaselinePage(Math.max(currentBook.currentPage, projectedPage), true);
      this.persistPreservePhysical(currentBook.id, nextLocation, cb.syncUpdatedBook);
      return;
    }

    if (this.undoCoordinator.consumeHistoryNavigationFlag()) {
      this.lastCommittedLocation = nextLocation;
      this.persistence.syncBaselinePage(projectedPage, true);
      return;
    }

    if (this.isAdjustingPosition()) {
      this.lastCommittedLocation = nextLocation;
      this.persistence.syncBaselinePage(currentBook.currentPage, true);
      this.persistPreservePhysical(currentBook.id, nextLocation, cb.syncUpdatedBook);
      return;
    }

    if (
      this.lastAnchorFraction !== null &&
      Math.abs(nextLocation.fraction - this.lastAnchorFraction) <= 1e-4
    ) {
      this.lastCommittedLocation = nextLocation;
      this.persistence.syncBaselinePage(currentBook.currentPage, true);
      this.persistPreservePhysical(currentBook.id, nextLocation, cb.syncUpdatedBook);
      return;
    }

    if (this.lastAnchorFraction !== null) {
      this.lastAnchorFraction = null;
    }

    const prevLocation = this.lastCommittedLocation;
    const isInitialPhysicalSyncSettle =
      this.physicalSyncBannerPage() !== null &&
      this.initialRelocateAtMs > 0 &&
      performance.now() - this.initialRelocateAtMs < 600;
    if (
      isInitialPhysicalSyncSettle ||
      isMinorPhysicalSyncSettle(
        this.physicalSyncBannerPage() !== null,
        prevLocation,
        nextLocation.fraction
      )
    ) {
      this.lastCommittedLocation = nextLocation;
      this.persistence.syncBaselinePage(Math.max(currentBook.currentPage, projectedPage), true);
      this.persistPreservePhysical(currentBook.id, nextLocation, cb.syncUpdatedBook);
      return;
    }

    if (this.physicalSyncBannerPage() !== null) {
      this.physicalSyncBannerPage.set(null);
    }

    this.lastCommittedLocation = nextLocation;
    this.persistence.updateCurrentPage(projectedPage);
    this.persistence.scheduleProgressPersist(
      currentBook.id,
      nextLocation,
      true,
      cb.syncUpdatedBook,
      {
        preservePhysicalPage: false,
        clearPhysicalSyncFlag: true,
      }
    );

    if (prevLocation && hasReaderLocationMovedSignificantly(prevLocation, nextLocation)) {
      this.undoCoordinator.schedule(currentBook, prevLocation, nextLocation, cb.undoContext);
    }
  }

  confirmAdjustedPosition(cb: CalibrationSyncCallbacks): void {
    const currentBook = cb.getBook();
    const currentLoc = cb.getLocation();
    this.isAdjustingPosition.set(false);
    this.physicalSyncBannerPage.set(null);
    if (!currentBook) {
      return;
    }

    const { updatedBook, updatedAnchors } = buildBookWithAdjustedAnchor(
      currentBook,
      currentLoc.fraction
    );
    this.lastAnchorFraction = currentLoc.fraction;
    this.lastCommittedLocation = currentLoc;
    this.persistence.syncBaselinePage(currentBook.currentPage, true);

    if (updatedBook !== currentBook) {
      cb.setBook(updatedBook);
    }

    this.persistence.scheduleProgressPersist(
      currentBook.id,
      currentLoc,
      false,
      cb.syncUpdatedBook,
      {
        preservePhysicalPage: true,
        clearPhysicalSyncFlag: true,
        ...(updatedAnchors !== undefined ? { pageAnchors: updatedAnchors } : {}),
      }
    );
  }

  async resetCalibration(
    currentBook: Book | null,
    syncUpdatedBook: (book: Book) => void
  ): Promise<void> {
    if (!currentBook?.ebook?.pageAnchors?.length) {
      return;
    }
    this.lastAnchorFraction = null;
    await this.persistence.resetPageAnchors(currentBook, syncUpdatedBook);
  }

  private persistPreservePhysical(
    bookId: string,
    location: ReaderLocationState,
    syncUpdatedBook: (book: Book) => void
  ): void {
    this.persistence.scheduleProgressPersist(bookId, location, false, syncUpdatedBook, {
      preservePhysicalPage: true,
      clearPhysicalSyncFlag: false,
    });
  }
}
