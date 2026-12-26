import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map, of } from 'rxjs';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideBookOpen,
  LucideCheck,
  LucideDynamicIcon,
  LucideUpload,
  LucideX,
} from '@core/icons/lucide-icons';
import { BookstackTitleStrategy } from '@core/routing/bookstack-title.strategy';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ThemeService } from '@core/services/theme.service';
import { UndoHistoryService } from '@core/services/undo-history.service';
import { BookStatus } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { RatingReminderService } from '@domain/books/services/rating-reminder.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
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
  ComicZoomMode,
  ReaderColumnSpread,
  ReaderDrawerTab,
  ReaderLoadError,
  ReaderLocationState,
  ReaderSearchMatch,
  ReaderTextSelection,
  ReaderTocItem,
  ReaderViewportHandle,
} from '../../models/reader.model';
import {
  CalibrationSyncCallbacks,
  ReaderCalibrationSyncService,
} from '../../services/reader-calibration-sync.service';
import { ReaderLoaderService } from '../../services/reader-loader.service';
import { ReaderPersistenceService } from '../../services/reader-persistence.service';
import { ReaderUiService } from '../../services/reader-ui.service';
import { ReaderUndoCoordinatorService } from '../../services/reader-undo-coordinator.service';
import {
  formatCalibrationPillText,
  formatPhysicalSyncBannerText,
} from '../../utils/reader-calibration.utils';
import { resolveInitialReaderFraction } from '../../utils/reader-progress.utils';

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
export class ReaderPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly persistence = inject(ReaderPersistenceService);
  private readonly ratingReminder = inject(RatingReminderService);
  private readonly annotationsService = inject(ReadingAnnotationsService);
  private readonly titleStrategy = inject(BookstackTitleStrategy);
  private readonly undoCoordinator = inject(ReaderUndoCoordinatorService);
  private readonly calibrationSync = inject(ReaderCalibrationSyncService);
  private readonly loader = inject(ReaderLoaderService);
  protected readonly undoHistory = inject(UndoHistoryService);
  protected readonly ui = inject(ReaderUiService);
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly themeService = inject(ThemeService);
  protected readonly i18n = inject(I18nService);

  private readonly ebookViewport = viewChild<ReaderViewportHandle>('ebookViewport');
  private readonly pdfViewport = viewChild<ReaderViewportHandle>('pdfViewport');
  private readonly routeBookId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('id') ?? '' }
  );
  private readonly routeQueryCfi = toSignal(
    this.route.queryParamMap?.pipe(map((params) => params.get('cfi'))) ??
      of(this.route.snapshot?.queryParamMap?.get('cfi') ?? null),
    { initialValue: this.route.snapshot?.queryParamMap?.get('cfi') ?? null }
  );

  protected readonly BookOpen = LucideBookOpen;
  protected readonly CheckIcon = LucideCheck;
  protected readonly Upload = LucideUpload;
  protected readonly CloseIcon = LucideX;

  protected readonly isLoading = this.loader.isLoading;
  protected readonly book = this.loader.book;
  protected readonly ebookFile = this.loader.ebookFile;
  protected readonly ebookFileName = this.loader.ebookFileName;
  protected readonly errorState = this.loader.errorState;
  protected readonly location = signal<ReaderLocationState>({ fraction: 0 });
  protected readonly toc = this.loader.toc;
  protected readonly isAttachModalOpen = signal<boolean>(false);
  protected readonly isAttaching = this.loader.isAttaching;
  protected readonly activeSelection = signal<ReaderTextSelection | null>(null);
  protected readonly physicalSyncBannerPage = this.calibrationSync.physicalSyncBannerPage;
  protected readonly isAdjustingPosition = this.calibrationSync.isAdjustingPosition;
  protected readonly isSpeedTestOpen = signal<boolean>(false);
  protected readonly hasOpenedSpeedTest = signal<boolean>(false);
  private initialBookStatusById = new Map<string, BookStatus>();

  protected readonly initialReaderLocation = computed(
    () => this.routeQueryCfi() || this.book()?.ebook?.lastCfi || null
  );
  protected readonly initialReaderFraction = computed(() => {
    const currentBook = this.book();
    return currentBook ? resolveInitialReaderFraction(currentBook) : null;
  });
  protected readonly bookAnnotations = computed<readonly ReadingAnnotation[]>(() => {
    const id = this.book()?.id;
    return id ? this.annotationsService.annotations().filter((item) => item.bookId === id) : [];
  });
  protected readonly averagePagesPerHour = computed<number>(() =>
    this.persistence.computeAveragePagesPerHour()
  );
  protected readonly pageAnchorsCount = computed<number>(
    () => this.book()?.ebook?.pageAnchors?.length ?? 0
  );
  protected readonly isPdfFormat = computed<boolean>(() => {
    const file = this.ebookFile();
    return (
      Boolean(file) &&
      (this.book()?.ebook?.format === 'pdf' ||
        file?.type.toLowerCase() === 'application/pdf' ||
        /\.pdf$/i.test(this.ebookFileName().trim()))
    );
  });
  protected readonly activeViewport = (): ReaderViewportHandle | undefined =>
    this.isPdfFormat() ? this.pdfViewport() : this.ebookViewport();
  protected readonly isFixedLayout = computed(
    () => this.isPdfFormat() || (this.activeViewport()?.isFixedLayout() ?? false)
  );
  protected readonly isViewportReady = computed(() => this.activeViewport()?.isReady() ?? false);
  protected readonly hudComicZoom = computed<ComicZoomMode>(() =>
    this.isPdfFormat()
      ? this.ui.pdfZoomMode() === 'fit-page'
        ? 'fit-page'
        : 'fit-width'
      : this.ui.comicZoom()
  );

  protected readonly layoutMode = this.ui.layoutMode;
  protected readonly columnSpread = this.ui.columnSpread;
  protected readonly activeThemePalette = this.ui.activeThemePalette;
  protected readonly hudVisible = this.ui.hudVisible;
  protected readonly showTapHint = this.ui.showTapHint;
  protected readonly activeDrawer = this.ui.activeDrawer;
  protected readonly hasOpenedToc = this.ui.hasOpenedToc;
  protected readonly hasOpenedSearch = this.ui.hasOpenedSearch;
  protected readonly hasOpenedBookmarks = this.ui.hasOpenedBookmarks;
  protected readonly hasOpenedAppearance = this.ui.hasOpenedAppearance;
  protected readonly isFullscreen = this.ui.isFullscreen;
  protected readonly reducedMotion = this.ui.reducedMotion;
  protected readonly supportsFullscreen = this.ui.supportsFullscreen;

  protected readonly searchStreamFn = (
    query: string,
    abortSignal?: AbortSignal
  ): AsyncIterable<ReaderSearchMatch[]> =>
    this.activeViewport()?.searchStream(query, abortSignal) ?? {
      async *[Symbol.asyncIterator]() {
        // Viewport not mounted
      },
    };

  private readonly calibrationCallbacks: CalibrationSyncCallbacks = {
    getBook: () => this.book(),
    setBook: (b) => this.book.set(b),
    getLocation: () => this.location(),
    syncUpdatedBook: this.loader.syncUpdatedBook,
    undoContext: {
      applyState: (bookId, targetLoc, targetBook) =>
        this.loader.applyHistoryState(bookId, targetLoc, targetBook, this.activeViewport(), (loc) =>
          this.location.set(loc)
        ),
    },
  };

  constructor() {
    effect(() => {
      const title = this.book()?.title?.trim() || null;
      untracked(() => this.titleStrategy.setDynamicTitlePrefix(title));
    });
    this.destroyRef.onDestroy(() => {
      this.undoCoordinator.clear();
      this.titleStrategy.setDynamicTitlePrefix(null);
      void this.persistence.finalizeSession(this.book(), this.loader.syncUpdatedBook);
    });
    effect(() => {
      const id = this.routeBookId();
      untracked(() => void this.loader.loadReaderContext(id));
    });
    effect(() => {
      const currentBook = this.book();
      if (currentBook && !this.initialBookStatusById.has(currentBook.id)) {
        this.initialBookStatusById.set(currentBook.id, currentBook.status);
      }
    });
    effect(() => {
      this.ui.maybeShowTapHintOnReady(this.isViewportReady());
    });
  }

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
  protected async saveSelectionQuote(selection: ReaderTextSelection): Promise<void> {
    await this.persistence.saveSelectionAnnotation(
      this.book(),
      this.location(),
      selection,
      'quote'
    );
    this.dismissTextSelection();
  }
  protected async saveSelectionNote(e: ReaderSelectionNoteSubmit): Promise<void> {
    await this.persistence.saveSelectionAnnotation(
      this.book(),
      this.location(),
      e.selection,
      'note',
      e.note
    );
    this.dismissTextSelection();
  }
  protected async saveSelectionBookmark(selection: ReaderTextSelection): Promise<void> {
    await this.persistence.saveSelectionAnnotation(
      this.book(),
      this.location(),
      selection,
      'bookmark'
    );
    this.dismissTextSelection();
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
