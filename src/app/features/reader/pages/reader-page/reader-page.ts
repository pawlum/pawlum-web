import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LucideDynamicIcon } from '@core/icons/lucide-icons';
import {
  EbookAttachConfirmEvent,
  EbookAttachModalComponent,
} from '@features/books/components/modals/ebook-attach-modal/ebook-attach-modal';
import { ReadingSpeedTestModalComponent } from '@shared/components/reading-speed-test-modal/reading-speed-test-modal';
import { EbookReaderViewportComponent } from '../../components/ebook-reader-viewport/ebook-reader-viewport';
import { PdfReaderViewportComponent } from '../../components/pdf-reader-viewport/pdf-reader-viewport';
import { ReaderAppearancePanelComponent } from '../../components/reader-appearance-panel/reader-appearance-panel';
import {
  QuickReaderAnnotationEvent,
  ReaderBookmarksDrawerComponent,
} from '../../components/reader-bookmarks-drawer/reader-bookmarks-drawer';
import { ReaderHudComponent } from '../../components/reader-hud/reader-hud';
import { ReaderSearchDrawerComponent } from '../../components/reader-search-drawer/reader-search-drawer';
import {
  ReaderSelectionNoteSubmit,
  ReaderSelectionPopoverComponent,
} from '../../components/reader-selection-popover/reader-selection-popover';
import { ReaderTocDrawerComponent } from '../../components/reader-toc-drawer/reader-toc-drawer';
import {
  ReaderColumnSpread,
  ReaderDrawerTab,
  ReaderLoadError,
  ReaderLocationState,
  ReaderTextSelection,
  ReaderTocItem,
} from '../../models/reader.model';
import { ReaderCalibrationSyncService } from '../../services/reader-calibration-sync.service';
import { ReaderLoaderService } from '../../services/reader-loader.service';
import { ReaderUiService } from '../../services/reader-ui.service';
import { ReaderUndoCoordinatorService } from '../../services/reader-undo-coordinator.service';
import {
  formatCalibrationPillText,
  formatPhysicalSyncBannerText,
} from '../../utils/reader-calibration.utils';

import { ReaderPageState } from './reader-page-state';

import { saveReaderSelection } from '../../utils/reader-page-actions.utils';

@Component({
  selector: 'app-reader-page',
  standalone: true,
  providers: [
    ReaderUiService,
    ReaderUndoCoordinatorService,
    ReaderCalibrationSyncService,
    ReaderLoaderService,
  ],
  imports: [
    EbookReaderViewportComponent,
    PdfReaderViewportComponent,
    EbookAttachModalComponent,
    ReaderHudComponent,
    ReaderTocDrawerComponent,
    ReaderSearchDrawerComponent,
    ReaderAppearancePanelComponent,
    ReaderBookmarksDrawerComponent,
    ReaderSelectionPopoverComponent,
    ReadingSpeedTestModalComponent,
    LucideDynamicIcon,
  ],
  templateUrl: './reader-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      :host-context(html[data-reduced-motion='reduce']) .reader-tap-hint-pill {
        transition: none !important;
      }
    `,
  ],
  host: {
    class: 'relative block h-[100dvh] w-full overflow-hidden bg-canvas text-ink',
    '(document:keydown)': 'onKeyDown($event)',
    '(document:fullscreenchange)': 'onFullscreenChange()',
    '(pointerdown)': 'onUserPointerActivity()',
  },
})
export class ReaderPageComponent extends ReaderPageState {
  protected readonly loadReaderContext = (id: string): Promise<void> =>
    this.loader.loadReaderContext(id);
  protected readonly closeSpeedTest = (): void => this.isSpeedTestOpen.set(false);
  protected readonly dismissPhysicalSyncBanner = (): void => this.confirmAdjustedPosition();
  protected readonly triggerUndo = (): void => void this.undoHistory.undo();
  protected readonly triggerRedo = (): void => void this.undoHistory.redo();
  protected readonly onUserPointerActivity = (): void => this.persistence.recordInteraction();
  protected readonly onViewportTocLoaded = (items: ReaderTocItem[]): void => this.toc.set(items);
  protected readonly onViewportLoadFailed = (err: ReaderLoadError): void =>
    this.errorState.set(err);
  protected readonly toggleHud = (): void => this.ui.toggleHud();
  protected readonly dismissTapHint = (): void => this.ui.dismissTapHint();
  protected readonly onSearchCleared = (): void => this.activeViewport()?.clearSearch();
  protected readonly toggleComicZoom = (): void =>
    this.isPdfFormat() ? this.ui.togglePdfZoomMode() : this.ui.toggleComicZoom();
  protected readonly toggleLayoutMode = (): void => this.ui.toggleLayoutMode();
  protected readonly toggleColumnSpread = (): void => this.ui.toggleColumnSpread();
  protected readonly onColumnSpreadSelected = (cols: ReaderColumnSpread): void =>
    this.ui.columnSpread.set(cols);
  protected readonly toggleCurrentBookmark = () =>
    this.persistence.toggleBookmark(this.book(), this.location());
  protected readonly deleteBookmark = (id: string): Promise<void> =>
    this.persistence.deleteBookmark(id);
  protected readonly onViewportTextSelectionChanged = (s: ReaderTextSelection | null): void =>
    this.activeSelection.set(s);
  protected readonly toggleFullscreen = (): Promise<void> => this.ui.toggleFullscreen();
  protected readonly onFullscreenChange = (): void => this.ui.syncFullscreenState();
  protected readonly retryLoad = (): void => void this.loader.loadReaderContext(this.routeBookId());
  protected readonly openAttachModal = (): void => this.isAttachModalOpen.set(true);
  protected readonly closeAttachModal = (): void => this.isAttachModalOpen.set(false);
  protected openSpeedTest(): void {
    this.hasOpenedSpeedTest.set(true);
    this.isSpeedTestOpen.set(true);
    this.closeDrawer();
  }
  protected onViewportLocationChanged(nextLocation: ReaderLocationState): void {
    this.location.set(nextLocation);
    this.calibrationSync.handleLocationChanged(nextLocation, this.calibrationCallbacks);
  }
  protected startAdjustingPosition(): void {
    this.isAdjustingPosition.set(true);
    this.ui.hudVisible.set(true);
  }
  protected confirmAdjustedPosition(): void {
    this.calibrationSync.confirmAdjustedPosition(this.calibrationCallbacks);
  }
  protected readonly resetCalibration = (): Promise<void> =>
    this.calibrationSync.resetCalibration(this.book(), this.loader.syncUpdatedBook);
  protected readonly calibrationPillText = (): string =>
    formatCalibrationPillText(this.pageAnchorsCount(), this.i18n.t().reader);
  protected readonly physicalSyncBannerText = (): string =>
    formatPhysicalSyncBannerText(
      this.physicalSyncBannerPage() ?? 0,
      this.book()?.totalPages ?? 0,
      this.i18n.t().reader.physicalSyncBanner
    );
  protected onViewportPageTurned(): void {
    this.ui.dismissTapHint();
    this.ui.hideHudIfAutoHideEnabled();
  }
  protected onViewportUserScrolled(): void {
    this.ui.dismissTapHint();
    this.ui.hideHudIfAutoHideEnabled();
  }
  protected readonly toggleDrawer = (tab: ReaderDrawerTab): void =>
    this.ui.toggleDrawer(tab, () => this.activeViewport()?.clearSearch());
  protected readonly closeDrawer = (): void =>
    this.ui.closeDrawer(() => this.activeViewport()?.clearSearch());
  protected async onTocChapterSelected(href: string): Promise<void> {
    await this.activeViewport()?.goTo(href);
    this.closeDrawer();
  }
  protected async onSearchMatchSelected(cfi: string): Promise<void> {
    await this.activeViewport()?.goTo(cfi);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      this.ui.activeDrawer.set(null);
    }
  }
  protected async onScrubCommitted(fraction: number): Promise<void> {
    this.activeSelection.set(null);
    await this.activeViewport()?.goToFraction(fraction);
  }
  protected async goPrev(): Promise<void> {
    this.activeSelection.set(null);
    this.ui.dismissTapHint();
    this.ui.hideHudIfAutoHideEnabled();
    await this.activeViewport()?.prev();
  }
  protected async goNext(): Promise<void> {
    this.activeSelection.set(null);
    this.ui.dismissTapHint();
    this.ui.hideHudIfAutoHideEnabled();
    await this.activeViewport()?.next();
  }
  protected async jumpToBookmark(cfi: string): Promise<void> {
    await this.activeViewport()?.goTo(cfi);
    this.closeDrawer();
  }
  protected readonly addQuickAnnotation = (e: QuickReaderAnnotationEvent) =>
    this.persistence.addQuickAnnotation(this.book(), this.location(), e.type, e.content);
  protected dismissTextSelection(): void {
    this.activeSelection.set(null);
    this.activeViewport()?.clearSelection();
  }
  protected saveSelectionQuote(selection: ReaderTextSelection): Promise<void> {
    return this.saveSelection(selection, 'quote');
  }
  protected saveSelectionNote(e: ReaderSelectionNoteSubmit): Promise<void> {
    return this.saveSelection(e.selection, 'note', e.note);
  }
  protected saveSelectionBookmark(selection: ReaderTextSelection): Promise<void> {
    return this.saveSelection(selection, 'bookmark');
  }
  private saveSelection(
    selection: ReaderTextSelection,
    type: 'quote' | 'note' | 'bookmark',
    commentary?: string
  ): Promise<void> {
    return saveReaderSelection(
      this.persistence,
      this.book(),
      this.location(),
      selection,
      type,
      () => this.dismissTextSelection(),
      commentary
    );
  }
  protected async backToLibrary(): Promise<void> {
    if (this.persistence.hasActiveSessionOrPending()) {
      await this.persistence.finalizeSession(this.book(), this.loader.syncUpdatedBook);
    }
    const currentBook = this.book();
    if (currentBook) {
      const initialStatus = this.initialBookStatusById.get(currentBook.id);
      this.ratingReminder.notifyBookCompleted(currentBook, initialStatus);
      this.initialBookStatusById.set(currentBook.id, currentBook.status);
    }
    this.ui.exitFullscreenIfActive();
    void this.router.navigate(['/books']);
  }
  protected async onEbookAttachConfirmed(event: EbookAttachConfirmEvent): Promise<void> {
    this.isAttachModalOpen.set(false);
    await this.loader.attachEbookAndReload(event);
  }
  protected onKeyDown(event: KeyboardEvent): void {
    this.loader.dispatchKeydown(event, this.isAttachModalOpen(), {
      closeDrawer: () => this.closeDrawer(),
      toggleHud: () => this.toggleHud(),
      toggleDrawer: (drawer) => this.toggleDrawer(drawer),
      toggleFullscreen: () => this.toggleFullscreen(),
      goNext: () => this.goNext(),
      goPrev: () => this.goPrev(),
      ...(this.isPdfFormat()
        ? {
            zoomIn: () => this.ui.stepPdfZoom(0.25),
            zoomOut: () => this.ui.stepPdfZoom(-0.25),
            resetZoom: () => this.ui.resetPdfZoom(),
          }
        : {}),
    });
  }
}
