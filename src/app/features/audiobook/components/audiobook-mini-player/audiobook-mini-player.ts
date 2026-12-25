import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import {
  LucideDynamicIcon,
  LucideHeadphones,
  LucidePause,
  LucidePlay,
  LucideRotateCcw,
  LucideX,
} from '@core/icons/lucide-icons';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ThemeService } from '@core/services/theme.service';
import type { DockPosition } from '@core/utils/dock-snap.utils';
import { AudiobookPlayerI18nService } from '@features/audiobook/i18n/audiobook-player-i18n.service';
import { AudiobookPlayerService } from '@features/audiobook/services/audiobook-player.service';
import { formatTimestampLabel } from '@features/audiobook/utils/audiobook-playback.utils';

@Component({
  selector: 'app-audiobook-mini-player',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './audiobook-mini-player.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'contents',
  },
})
export class AudiobookMiniPlayerComponent {
  private readonly router = inject(Router);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly themeService = inject(ThemeService);
  protected readonly player = inject(AudiobookPlayerService);
  protected readonly copy = inject(AudiobookPlayerI18nService);

  readonly desktopDockPosition = input<DockPosition>('left');
  readonly mobileDockPosition = input<'top' | 'bottom'>('bottom');
  readonly sidebarCollapsed = input<boolean>(false);

  protected readonly PlayIcon = LucidePlay;
  protected readonly PauseIcon = LucidePause;
  protected readonly SkipBackIcon = LucideRotateCcw;
  protected readonly CloseIcon = LucideX;
  protected readonly HeadphonesIcon = LucideHeadphones;

  protected readonly isFelineTheme = computed(() => this.themeService.themePack() === 'feline');
  protected readonly skipBackwardSeconds = computed(() =>
    this.appPreferences.audiobookSkipBackwardSeconds()
  );
  protected readonly progressPercent = computed(
    () => Math.round(this.player.progressFraction() * 1000) / 10
  );
  protected readonly subtitleText = computed(() => {
    const chapter = this.player.activeChapter()?.title?.trim();
    const author = this.player.activeBookAuthor().trim();
    const base = chapter || author;
    const remaining = formatTimestampLabel(this.player.remainingBookSeconds());
    const suffix = this.copy.t().miniPlayer.remainingSuffix;
    return base ? `${base} · -${remaining} ${suffix}` : `-${remaining} ${suffix}`;
  });
  protected readonly skipBackAria = computed(() =>
    this.copy.t().miniPlayer.skipBackAria.replace('{seconds}', String(this.skipBackwardSeconds()))
  );
  protected readonly hostPositionClass = computed(() => {
    const mobileBottom =
      this.mobileDockPosition() === 'bottom'
        ? 'bottom-[max(5.25rem,calc(env(safe-area-inset-bottom)+4.5rem))]'
        : 'bottom-[max(1.25rem,env(safe-area-inset-bottom))]';

    switch (this.desktopDockPosition()) {
      case 'left':
        return `${mobileBottom} inset-x-0 px-3 md:bottom-6 md:px-4 md:ml-[var(--sidebar-width)]`;
      case 'right':
        return `${mobileBottom} inset-x-0 px-3 md:bottom-6 md:px-4 md:mr-[var(--sidebar-width)]`;
      case 'top':
        return `${mobileBottom} inset-x-0 px-3 md:bottom-6 md:px-4`;
      case 'bottom':
        return `${mobileBottom} inset-x-0 px-3 md:bottom-24 md:px-4`;
    }
  });

  constructor() {
    if (!this.player.hasActiveBook()) {
      void this.hydrateLastSession();
    }
  }

  protected openFullPlayer(): void {
    const bookId = this.player.activeBookId();
    if (!bookId) {
      return;
    }
    void this.router.navigate(['/listen', bookId]);
  }

  protected togglePlay(): void {
    void this.player.togglePlay();
  }

  protected skipBack(): void {
    void this.player.skipBackward();
  }

  protected close(): void {
    this.player.closePlayer();
  }

  private async hydrateLastSession(): Promise<void> {
    const last = this.player.getLastPlayedState();
    if (!last) {
      return;
    }
    const loaded = await this.player.loadBook(last.bookId, false);
    if (!loaded) {
      this.player.closePlayer();
    }
  }
}
