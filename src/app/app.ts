import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  EnvironmentInjector,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { BottomNavComponent } from './core/components/bottom-nav/bottom-nav';
import { CommandPaletteComponent } from './core/components/command-palette/command-palette';
import { ConfirmDialogComponent } from './core/components/confirm-dialog/confirm-dialog';
import { SidebarComponent } from './core/components/sidebar/sidebar';
import { LucideDynamicIcon, LucideRefreshCw, LucideX } from './core/icons/lucide-icons';
import { I18nService } from './core/i18n/i18n.service';
import { AppPreferencesService } from './core/services/app-preferences.service';
import { BackgroundTaskService } from './core/services/background-task.service';
import { ConfirmDialogService } from './core/services/confirm-dialog.service';
import { DockPositionService } from './core/services/dock-position.service';
import { KeyboardShortcutsService } from './core/services/keyboard-shortcuts.service';
import { NetworkStatusService } from './core/services/network-status.service';
import { PwaLifecycleService } from './core/services/pwa-lifecycle.service';
import { ScrollActivityService } from './core/services/scroll-activity.service';
import { UiStateService } from './core/services/ui-state.service';
import { getSnapPreviewRect } from './core/utils/dock-snap.utils';
import {
  AUDIOBOOK_PLAYER_STATE_KEY,
  AUDIOBOOK_SESSION_CHANGE_EVENT,
  hasPersistedAudiobookSession,
} from './core/utils/audiobook-session.utils';
import { isImmersiveRoute, isPrimaryHeaderRoute } from './core/utils/header-route.utils';
import { AudiobookMiniPlayerComponent } from '@features/audiobook/components/audiobook-mini-player/audiobook-mini-player';
import { TopHeaderComponent } from '@shared/components/top-header/top-header';
import { BackgroundTasksPanelComponent } from '@shared/components/background-tasks-panel/background-tasks-panel';
import { BackgroundTasksPillComponent } from '@shared/components/background-tasks-pill/background-tasks-pill';
import { GlobalToastComponent } from '@shared/components/global-toast/global-toast';
import { ReadingFamiliarComponent } from '@shared/components/reading-familiar/reading-familiar';
import { ReadingStreakModalComponent } from '@shared/components/reading-streak-modal/reading-streak-modal';
import { BookCreateModalComponent } from '@features/books/components/modals/book-create-modal/book-create-modal';
import { BookRatingPromptModalComponent } from '@features/books/components/modals/book-rating-prompt-modal/book-rating-prompt-modal';
import { AuthorDetailModal } from '@features/explore/components/author-detail-modal/author-detail-modal';
import { BooksService } from '@domain/books/services/books.service';
import { RatingReminderService } from '@domain/books/services/rating-reminder.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { ReadingStatsService } from '@domain/books/services/reading-stats.service';
import {
  ReadingFamiliarSnapshot,
  isReadingFamiliarVisible,
} from './core/models/reading-familiar.model';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    SidebarComponent,
    BottomNavComponent,
    TopHeaderComponent,
    BackgroundTasksPillComponent,
    BackgroundTasksPanelComponent,
    GlobalToastComponent,
    ReadingFamiliarComponent,
    ReadingStreakModalComponent,
    BookCreateModalComponent,
    BookRatingPromptModalComponent,
    AuthorDetailModal,
    CommandPaletteComponent,
    ConfirmDialogComponent,
    AudiobookMiniPlayerComponent,
    LucideDynamicIcon,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly destroyRef = inject(DestroyRef);
  private readonly environmentInjector = inject(EnvironmentInjector);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly networkStatus = inject(NetworkStatusService);
  protected readonly booksService = inject(BooksService);
  protected readonly ratingReminder = inject(RatingReminderService);
  private readonly readingLogService = inject(ReadingLogService);
  protected readonly readingStats = inject(ReadingStatsService);
  protected readonly confirmDialog = inject(ConfirmDialogService);
  protected readonly backgroundTasks = inject(BackgroundTaskService);
  protected readonly uiState = inject(UiStateService);
  protected readonly dockPosition = inject(DockPositionService);
  protected readonly keyboardShortcuts = inject(KeyboardShortcutsService);
  protected readonly pwaLifecycle = inject(PwaLifecycleService);
  protected readonly i18n = inject(I18nService);
  protected readonly RefreshCwIcon = LucideRefreshCw;
  protected readonly CloseIcon = LucideX;
  protected readonly isFallbackTransitionActive = signal(false);
  private readonly initialRouteUrl = this.location.path() || this.router.url;
  protected readonly isImmersiveRoute = signal(isImmersiveRoute(this.initialRouteUrl));
  protected readonly hasAudiobookSession = signal(hasPersistedAudiobookSession());
  protected readonly currentUrl = signal(this.initialRouteUrl);
  protected readonly showTopHeader = computed(
    () => this.appPreferences.showTopHeader() && isPrimaryHeaderRoute(this.currentUrl())
  );
  protected readonly showFloatingTasksPill = computed(
    () => !this.showTopHeader() && this.backgroundTasks.hasVisibleTasks()
  );
  protected readonly isStreakModalOpen = signal(false);
  protected readonly currentStreakInfo = computed(() => this.readingStats.stats().streakInfo);
  protected readonly showReadingFamiliar = computed(() =>
    isReadingFamiliarVisible(
      this.appPreferences.readingFamiliarMode(),
      this.appPreferences.themePack(),
      this.isImmersiveRoute()
    )
  );
  protected readonly hasFamiliarOverlayAbove = computed(
    () =>
      this.pwaLifecycle.isUpdateAvailable() ||
      Boolean(this.uiState.toastMessage()) ||
      this.isStreakModalOpen() ||
      this.ratingReminder.activePromptBookId() !== null ||
      this.hasAudiobookSession() ||
      this.showFloatingTasksPill() ||
      this.backgroundTasks.isPanelOpen()
  );
  protected readonly readingFamiliarSnapshot = computed<ReadingFamiliarSnapshot>(() => {
    const today = this.formatLocalToday();
    let todayPages = 0;
    let todayMinutes = 0;
    for (const log of this.readingLogService.readingLogs()) {
      if (log.date.slice(0, 10) === today) {
        todayPages += Math.max(0, log.pagesRead);
        todayMinutes += Math.max(0, log.timeSpentMinutes ?? 0);
      }
    }
    const activeBook = this.booksService.books().find((b) => b.status === 'reading') ?? null;
    return {
      todayPages,
      todayMinutes,
      activeBookTitle: activeBook?.title ?? null,
      streakDays: this.currentStreakInfo().currentStreak,
    };
  });
  private fallbackRafId: number | null = null;
  private autoSyncIdleHandle: number | null = null;
  private autoSyncFallbackTimerId: ReturnType<typeof setTimeout> | null = null;
  private folderSyncIdleHandle: number | null = null;
  private folderSyncFallbackTimerId: ReturnType<typeof setTimeout> | null = null;
  private ratingReminderIdleHandle: number | null = null;
  private ratingReminderFallbackTimerId: ReturnType<typeof setTimeout> | null = null;
  private readonly surfacedReminderBookIds = new Set<string>();
  private readonly onAudiobookSessionChange = (): void => {
    this.hasAudiobookSession.set(hasPersistedAudiobookSession());
  };
  private readonly onWindowStorage = (event: StorageEvent): void => {
    if (event.key === AUDIOBOOK_PLAYER_STATE_KEY || event.key === null) {
      this.hasAudiobookSession.set(hasPersistedAudiobookSession());
    }
  };

  constructor() {
    inject(ScrollActivityService);
    effect(() => {
      const launchedFile = this.pwaLifecycle.pendingLaunchEbookFile();
      if (!launchedFile) {
        return;
      }

      untracked(() => {
        if (!this.booksService.isCreateModalOpen()) {
          this.booksService.openCreateModal({ openEbookImport: true });
        }
      });
    });

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects);
        this.isImmersiveRoute.set(isImmersiveRoute(event.urlAfterRedirects));
      });

    if (typeof window !== 'undefined') {
      window.addEventListener(AUDIOBOOK_SESSION_CHANGE_EVENT, this.onAudiobookSessionChange);
      window.addEventListener('storage', this.onWindowStorage);
    }

    this.scheduleMetadataAutoSyncCheck();
    this.scheduleFolderSyncCheck();
    this.scheduleRatingReminderCheck();

    this.destroyRef.onDestroy(() => {
      if (this.fallbackRafId !== null && typeof cancelAnimationFrame === 'function')
        cancelAnimationFrame(this.fallbackRafId);
      if (this.autoSyncIdleHandle !== null && typeof window !== 'undefined')
        (window as unknown as { cancelIdleCallback?: (h: number) => void }).cancelIdleCallback?.(
          this.autoSyncIdleHandle
        );
      if (this.autoSyncFallbackTimerId !== null) clearTimeout(this.autoSyncFallbackTimerId);
      if (this.folderSyncIdleHandle !== null && typeof window !== 'undefined')
        (window as unknown as { cancelIdleCallback?: (h: number) => void }).cancelIdleCallback?.(
          this.folderSyncIdleHandle
        );
      if (this.folderSyncFallbackTimerId !== null) clearTimeout(this.folderSyncFallbackTimerId);
      if (this.ratingReminderIdleHandle !== null && typeof window !== 'undefined')
        (window as unknown as { cancelIdleCallback?: (h: number) => void }).cancelIdleCallback?.(
          this.ratingReminderIdleHandle
        );
      if (this.ratingReminderFallbackTimerId !== null)
        clearTimeout(this.ratingReminderFallbackTimerId);
      if (typeof window !== 'undefined') {
        window.removeEventListener(AUDIOBOOK_SESSION_CHANGE_EVENT, this.onAudiobookSessionChange);
        window.removeEventListener('storage', this.onWindowStorage);
      }
    });
  }

  private formatLocalToday(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private scheduleMetadataAutoSyncCheck(): void {
    if (
      typeof window === 'undefined' ||
      this.appPreferences.metadataAutoSyncFrequency() === 'off' ||
      this.appPreferences.offlineMode() ||
      !this.networkStatus.isOnline()
    ) {
      return;
    }

    const triggerLazySync = (): void => {
      if (
        this.appPreferences.metadataAutoSyncFrequency() === 'off' ||
        this.appPreferences.offlineMode() ||
        !this.networkStatus.isOnline()
      ) {
        return;
      }
      void import('@features/settings/services/metadata-auto-sync.service').then(
        ({ MetadataAutoSyncService }) => {
          const scheduler = this.environmentInjector.get(MetadataAutoSyncService);
          void scheduler.runIfDue();
        }
      );
    };

    const idleWin = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
    };
    if (typeof idleWin.requestIdleCallback === 'function') {
      this.autoSyncIdleHandle = idleWin.requestIdleCallback(
        () => {
          this.autoSyncIdleHandle = null;
          triggerLazySync();
        },
        { timeout: 5000 }
      );
      return;
    }

    this.autoSyncFallbackTimerId = setTimeout(() => {
      this.autoSyncFallbackTimerId = null;
      triggerLazySync();
    }, 2500);
  }

  private scheduleFolderSyncCheck(): void {
    if (
      typeof window === 'undefined' ||
      this.appPreferences.folderSyncFrequency() === 'off' ||
      typeof (window as { showDirectoryPicker?: unknown }).showDirectoryPicker !== 'function'
    ) {
      return;
    }

    const triggerLazyFolderSync = (): void => {
      if (this.appPreferences.folderSyncFrequency() === 'off') {
        return;
      }
      void import('@features/settings/services/local-folder-sync.service').then(
        ({ LocalFolderSyncService }) => {
          const service = this.environmentInjector.get(LocalFolderSyncService);
          service.scheduleIdleAutoSyncCheck();
        }
      );
    };

    const idleWin = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
    };
    if (typeof idleWin.requestIdleCallback === 'function') {
      this.folderSyncIdleHandle = idleWin.requestIdleCallback(
        () => {
          this.folderSyncIdleHandle = null;
          triggerLazyFolderSync();
        },
        { timeout: 5000 }
      );
      return;
    }

    this.folderSyncFallbackTimerId = setTimeout(() => {
      this.folderSyncFallbackTimerId = null;
      triggerLazyFolderSync();
    }, 3000);
  }

  private scheduleRatingReminderCheck(): void {
    if (typeof window === 'undefined' || this.appPreferences.ratingReminderInterval() === 'off') {
      return;
    }

    const triggerReminderCheck = (): void => {
      if (
        this.isImmersiveRoute() ||
        this.booksService.isCreateModalOpen() ||
        this.uiState.selectedAuthorName() !== null ||
        this.isStreakModalOpen() ||
        this.ratingReminder.activePromptBookId() !== null ||
        this.confirmDialog.activeDialog() !== null
      ) {
        return;
      }
      this.ratingReminder.refreshDueClock();
      const dueBook = this.ratingReminder.dueReminderBook();
      if (!dueBook || this.surfacedReminderBookIds.has(dueBook.id)) {
        return;
      }
      if (!this.i18n.isDomainReady('books')) {
        void this.i18n.ensureDomain('books').then(triggerReminderCheck);
        return;
      }
      this.surfacedReminderBookIds.add(dueBook.id);
      const copy = this.i18n.t().ratingPrompt;
      this.uiState.showToast(copy.dueBannerMessage.replace('{title}', dueBook.title), {
        actionLabel: copy.dueBannerAction,
        durationMs: 8000,
        onAction: () => {
          this.ratingReminder.openPrompt(dueBook.id);
        },
      });
    };

    const idleWin = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
    };
    if (typeof idleWin.requestIdleCallback === 'function') {
      this.ratingReminderIdleHandle = idleWin.requestIdleCallback(
        () => {
          this.ratingReminderIdleHandle = null;
          triggerReminderCheck();
        },
        { timeout: 6000 }
      );
      return;
    }

    this.ratingReminderFallbackTimerId = setTimeout(() => {
      this.ratingReminderFallbackTimerId = null;
      triggerReminderCheck();
    }, 3500);
  }

  protected onRouteActivate(): void {
    if (typeof document !== 'undefined' && typeof document.startViewTransition === 'function') {
      return;
    }

    this.isFallbackTransitionActive.set(false);
    if (this.fallbackRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.fallbackRafId);
    }

    if (typeof requestAnimationFrame === 'function') {
      this.fallbackRafId = requestAnimationFrame(() => {
        this.isFallbackTransitionActive.set(true);
        this.fallbackRafId = null;
      });
    } else {
      this.isFallbackTransitionActive.set(true);
    }
  }

  protected readonly snapPreviewRect = computed(() => {
    const pos = this.dockPosition.snapPreviewPosition();
    return pos ? getSnapPreviewRect(pos, this.uiState.isSidebarCollapsed()) : null;
  });

  protected readonly mainOffsetClasses = computed(() => {
    const enterClass = this.isFallbackTransitionActive() ? ' page-enter' : '';
    if (this.isImmersiveRoute()) {
      return enterClass.trim();
    }

    const mobileClass = this.dockPosition.mobilePosition() === 'top' ? 'pt-24 pb-6' : 'pt-4 pb-24';

    switch (this.dockPosition.desktopPosition()) {
      case 'left':
        return `${mobileClass} md:ml-[var(--sidebar-width)] md:mr-0 md:pt-4 md:pb-6${enterClass}`;
      case 'right':
        return `${mobileClass} md:mr-[var(--sidebar-width)] md:ml-0 md:pt-4 md:pb-6${enterClass}`;
      case 'top':
        return `${mobileClass} md:ml-0 md:mr-0 md:pt-24 md:pb-6${enterClass}`;
      case 'bottom':
        return `${mobileClass} md:ml-0 md:mr-0 md:pt-4 md:pb-24${enterClass}`;
    }
  });
}
