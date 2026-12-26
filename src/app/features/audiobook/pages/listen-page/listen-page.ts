import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  LucideArrowLeft,
  LucideBookmark,
  LucideBookmarkPlus,
  LucideDynamicIcon,
  LucideGauge,
  LucideHeadphones,
  LucideInfo,
  LucideListMusic,
  LucideLoader2,
  LucideMoon,
  LucidePause,
  LucidePlay,
  LucideRotateCcw,
  LucideRotateCw,
  LucideSkipBack,
  LucideSkipForward,
  LucideUndo2,
  LucideVolume2,
  LucideVolumeX,
  LucideX,
} from '@core/icons/lucide-icons';
import { BookstackTitleStrategy } from '@core/routing/bookstack-title.strategy';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { CoverColorService } from '@core/services/cover-color.service';
import { ThemeService } from '@core/services/theme.service';
import { BooksService } from '@domain/books/services/books.service';
import { AudiobookBookmarksDrawerComponent } from '@features/audiobook/components/audiobook-bookmarks-drawer/audiobook-bookmarks-drawer';
import { AudiobookChaptersDrawerComponent } from '@features/audiobook/components/audiobook-chapters-drawer/audiobook-chapters-drawer';
import { AudiobookSleepTimerSheetComponent } from '@features/audiobook/components/audiobook-sleep-timer-sheet/audiobook-sleep-timer-sheet';
import { AudiobookSpeedSheetComponent } from '@features/audiobook/components/audiobook-speed-sheet/audiobook-speed-sheet';
import { AudiobookPlayerI18nService } from '@features/audiobook/i18n/audiobook-player-i18n.service';
import { AudiobookPlayerService } from '@features/audiobook/services/audiobook-player.service';
import {
  formatSpeedLabel,
  formatTimestampLabel,
} from '@features/audiobook/utils/audiobook-playback.utils';

export type ListenDrawerId = 'chapters' | 'bookmarks' | 'sleep' | 'speed' | null;

@Component({
  selector: 'app-listen-page',
  standalone: true,
  imports: [
    LucideDynamicIcon,
    AudiobookChaptersDrawerComponent,
    AudiobookBookmarksDrawerComponent,
    AudiobookSleepTimerSheetComponent,
    AudiobookSpeedSheetComponent,
  ],
  templateUrl: './listen-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block min-h-[100dvh]',
    '(document:keydown)': 'handleKeyDown($event)',
  },
})
export class ListenPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly destroyRef = inject(DestroyRef);
  private readonly titleStrategy = inject(BookstackTitleStrategy);
  private readonly booksService = inject(BooksService);
  private readonly coverColorService = inject(CoverColorService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly themeService = inject(ThemeService);
  protected readonly player = inject(AudiobookPlayerService);
  protected readonly copy = inject(AudiobookPlayerI18nService);

  protected readonly ArrowLeftIcon = LucideArrowLeft;
  protected readonly InfoIcon = LucideInfo;
  protected readonly BookmarkIcon = LucideBookmark;
  protected readonly BookmarkPlusIcon = LucideBookmarkPlus;
  protected readonly HeadphonesIcon = LucideHeadphones;
  protected readonly LoaderIcon = LucideLoader2;
  protected readonly SkipBackIcon = LucideSkipBack;
  protected readonly SkipForwardIcon = LucideSkipForward;
  protected readonly RotateCcwIcon = LucideRotateCcw;
  protected readonly RotateCwIcon = LucideRotateCw;
  protected readonly PlayIcon = LucidePlay;
  protected readonly PauseIcon = LucidePause;
  protected readonly GaugeIcon = LucideGauge;
  protected readonly MoonIcon = LucideMoon;
  protected readonly ListMusicIcon = LucideListMusic;
  protected readonly VolumeOnIcon = LucideVolume2;
  protected readonly VolumeOffIcon = LucideVolumeX;
  protected readonly UndoIcon = LucideUndo2;
  protected readonly CloseIcon = LucideX;

  protected readonly routeBookId = signal<string | null>(null);
  protected readonly isInitializing = signal(true);
  protected readonly activeDrawer = signal<ListenDrawerId>(null);
  protected readonly scrubberDraft = signal<number | null>(null);
  protected readonly isScrubberFocused = signal(false);

  protected readonly isFelineTheme = computed(() => this.themeService.themePack() === 'feline');
  protected readonly currentBook = computed(() => {
    const id = this.routeBookId();
    return id ? (this.booksService.books().find((b) => b.id === id) ?? null) : null;
  });
  protected readonly bookTint = computed(() => {
    const book = this.currentBook();
    return book ? this.coverColorService.getTint(book, 'high') : null;
  });
  protected readonly skipBackwardSeconds = computed(() =>
    this.appPreferences.audiobookSkipBackwardSeconds()
  );
  protected readonly skipForwardSeconds = computed(() =>
    this.appPreferences.audiobookSkipForwardSeconds()
  );
  protected readonly displayedSeconds = computed(
    () => this.scrubberDraft() ?? this.player.currentGlobalSeconds()
  );
  protected readonly progressPercent = computed(() => {
    const total = this.player.totalDurationSeconds();
    if (total <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, (this.displayedSeconds() / total) * 100));
  });
  protected readonly yarnLeft = computed(
    () => `clamp(0.625rem, ${this.progressPercent()}%, calc(100% - 0.625rem))`
  );
  protected readonly yarnTransform = computed<string>(
    () => `rotate(${Math.round(this.progressPercent() * 3.6)}deg)`
  );
  protected readonly elapsedLabel = computed(() => formatTimestampLabel(this.displayedSeconds()));
  protected readonly remainingLabel = computed(
    () => `-${formatTimestampLabel(this.player.remainingBookSeconds())}`
  );
  protected readonly totalLabel = computed(() =>
    formatTimestampLabel(this.player.totalDurationSeconds())
  );
  protected readonly scrubberValueText = computed(() =>
    this.copy
      .t()
      .listen.scrubberValueText.replace('{current}', this.elapsedLabel())
      .replace('{total}', this.totalLabel())
  );
  protected readonly speedLabel = computed(() => formatSpeedLabel(this.player.playbackRate()));
  protected readonly activeChapterTitle = computed(() => {
    const chapter = this.player.activeChapter();
    if (chapter) {
      return chapter.title;
    }
    const track = this.player.activeTrack();
    if (track?.title) {
      return track.title;
    }
    return this.copy
      .t()
      .listen.trackFallback.replace('{index}', String(this.player.currentTrackIndex() + 1));
  });
  protected readonly sleepBadgeText = computed(() => {
    const timer = this.player.sleepTimer();
    if (timer.mode === 'off') {
      return '';
    }
    if (timer.remainingSeconds !== null && timer.remainingSeconds > 0) {
      return formatTimestampLabel(timer.remainingSeconds);
    }
    return this.copy.t().listen.sleepEndOfChapterShort;
  });
  protected readonly canPrevUnit = computed(
    () =>
      this.player.hasPreviousChapter() ||
      this.player.hasPreviousTrack() ||
      this.player.currentGlobalSeconds() > 0
  );
  protected readonly canNextUnit = computed(
    () => this.player.hasNextChapter() || this.player.hasNextTrack()
  );
  protected readonly skipBackAria = computed(() =>
    this.copy.t().listen.skipBackAria.replace('{seconds}', String(this.skipBackwardSeconds()))
  );
  protected readonly skipForwardAria = computed(() =>
    this.copy.t().listen.skipForwardAria.replace('{seconds}', String(this.skipForwardSeconds()))
  );
  protected readonly formatSyncPromptText = computed(() => {
    const prompt = this.player.formatSyncPrompt();
    if (!prompt) {
      return '';
    }
    const template =
      prompt.source === 'ebook'
        ? this.copy.t().sync.fromEbookPrompt
        : this.copy.t().sync.fromPhysicalPrompt;
    return template
      .replace('{percent}', String(prompt.percent))
      .replace('{target}', formatTimestampLabel(prompt.targetSeconds))
      .replace('{current}', formatTimestampLabel(prompt.currentSeconds))
      .replace('{currentPercent}', String(prompt.currentPercent));
  });
  protected readonly formatSyncJumpLabel = computed(() => {
    const prompt = this.player.formatSyncPrompt();
    if (!prompt) {
      return '';
    }
    return this.copy
      .t()
      .sync.jumpAction.replace('{percent}', String(prompt.percent))
      .replace('{target}', formatTimestampLabel(prompt.targetSeconds));
  });
  protected readonly formatSyncKeepLabel = computed(() => {
    const prompt = this.player.formatSyncPrompt();
    if (!prompt) {
      return '';
    }
    return this.copy
      .t()
      .sync.keepCurrentAction.replace('{current}', formatTimestampLabel(prompt.currentSeconds));
  });
  protected readonly previousPositionLabel = computed(() => {
    const prev = this.player.previousPositionSeconds();
    if (prev === null || prev === undefined) {
      return null;
    }
    return formatTimestampLabel(prev);
  });
  protected readonly revertSyncLabel = computed(() => {
    const label = this.previousPositionLabel();
    return label ? this.copy.t().sync.revertAction.replace('{time}', label) : '';
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const bookId = params.get('id');
      this.routeBookId.set(bookId);
      if (bookId) {
        void this.initializeBook(bookId);
      } else {
        this.isInitializing.set(false);
      }
    });

    this.destroyRef.onDestroy(() => {
      this.titleStrategy.setDynamicTitlePrefix(null);
    });
  }

  protected async retryLoad(): Promise<void> {
    const id = this.routeBookId();
    if (id) {
      await this.initializeBook(id, true);
    }
  }

  protected goBack(): void {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      this.location.back();
      return;
    }
    void this.router.navigate(['/books']);
  }

  protected backToLibrary(): void {
    void this.router.navigate(['/books']);
  }

  protected openBookDetail(): void {
    const id = this.routeBookId();
    if (!id) {
      return;
    }
    void this.router.navigate(['/books'], { queryParams: { bookId: id } });
  }

  protected applyFormatSync(): void {
    void this.player.syncFromReferencePosition();
  }

  protected dismissFormatSync(): void {
    this.player.dismissFormatSyncPrompt();
  }

  protected revertSyncPosition(): void {
    void this.player.revertToPreviousPosition();
  }

  protected dismissRevertPosition(): void {
    this.player.dismissPreviousPosition();
  }

  protected toggleDrawer(drawer: Exclude<ListenDrawerId, null>): void {
    this.activeDrawer.update((current) => (current === drawer ? null : drawer));
  }

  protected closeDrawer(): void {
    this.activeDrawer.set(null);
  }

  protected onScrubberInput(event: Event): void {
    const value = parseFloat((event.target as HTMLInputElement).value);
    if (Number.isFinite(value)) {
      this.scrubberDraft.set(value);
    }
  }

  protected async onScrubberCommit(event: Event): Promise<void> {
    const value = parseFloat((event.target as HTMLInputElement).value);
    this.scrubberDraft.set(null);
    if (Number.isFinite(value)) {
      await this.player.seekToGlobalSeconds(value);
    }
  }

  protected togglePlay(): void {
    void this.player.togglePlay();
  }

  protected skipBackward(): void {
    void this.player.skipBackward();
  }

  protected skipForward(): void {
    void this.player.skipForward();
  }

  protected previousUnit(): void {
    if (this.player.chapters().length > 0) {
      void this.player.previousChapter();
    } else {
      void this.player.previousTrack();
    }
  }

  protected nextUnit(): void {
    if (this.player.chapters().length > 0) {
      void this.player.nextChapter();
    } else {
      void this.player.nextTrack();
    }
  }

  protected toggleMute(): void {
    this.player.toggleMute();
  }

  protected handleKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.activeDrawer() !== null) {
      event.preventDefault();
      this.activeDrawer.set(null);
      return;
    }
    if (this.activeDrawer() !== null || this.isEditableTarget(event.target)) {
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      this.togglePlay();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.skipBackward();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.skipForward();
    }
  }

  private async initializeBook(bookId: string, forceReload = false): Promise<void> {
    if (!forceReload && this.player.activeBookId() === bookId && this.player.hasActiveBook()) {
      this.titleStrategy.setDynamicTitlePrefix(this.player.activeBookTitle() || null);
      this.isInitializing.set(false);
      return;
    }
    this.isInitializing.set(true);
    const loaded = await this.player.loadBook(bookId, false);
    if (loaded) {
      this.titleStrategy.setDynamicTitlePrefix(this.player.activeBookTitle() || null);
    }
    this.isInitializing.set(false);
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
      return false;
    }
    const tag = target.tagName;
    return target.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }
}
