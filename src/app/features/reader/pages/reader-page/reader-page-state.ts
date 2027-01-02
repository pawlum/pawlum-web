import {
  DestroyRef,
  Directive,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import { LucideBookOpen, LucideCheck, LucideUpload, LucideX } from '@core/icons/lucide-icons';
import { BookstackTitleStrategy } from '@core/routing/bookstack-title.strategy';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ThemeService } from '@core/services/theme.service';
import { UndoHistoryService } from '@core/services/undo-history.service';
import { BookStatus } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { RatingReminderService } from '@domain/books/services/rating-reminder.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { map, of } from 'rxjs';
import {
  ComicZoomMode,
  ReaderLocationState,
  ReaderSearchMatch,
  ReaderTextSelection,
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
import { resolveInitialReaderFraction } from '../../utils/reader-progress.utils';

@Directive()
export abstract class ReaderPageState {
  protected readonly destroyRef = inject(DestroyRef);
  protected readonly route = inject(ActivatedRoute);
  protected readonly router = inject(Router);
  protected readonly persistence = inject(ReaderPersistenceService);
  protected readonly ratingReminder = inject(RatingReminderService);
  protected readonly annotationsService = inject(ReadingAnnotationsService);
  protected readonly titleStrategy = inject(BookstackTitleStrategy);
  protected readonly undoCoordinator = inject(ReaderUndoCoordinatorService);
  protected readonly calibrationSync = inject(ReaderCalibrationSyncService);
  protected readonly loader = inject(ReaderLoaderService);
  protected readonly undoHistory = inject(UndoHistoryService);
  protected readonly ui = inject(ReaderUiService);
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly themeService = inject(ThemeService);
  protected readonly i18n = inject(I18nService);

  protected readonly ebookViewport = viewChild<ReaderViewportHandle>('ebookViewport');
  protected readonly pdfViewport = viewChild<ReaderViewportHandle>('pdfViewport');
  protected readonly routeBookId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('id') ?? '' }
  );
  protected readonly routeQueryCfi = toSignal(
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
  protected initialBookStatusById = new Map<string, BookStatus>();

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

  protected readonly calibrationCallbacks: CalibrationSyncCallbacks = {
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
}
