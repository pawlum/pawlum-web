import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { LucideDynamicIcon, LucideMoon, LucideX } from '@core/icons/lucide-icons';
import { UiStateService } from '@core/services/ui-state.service';
import { AudiobookPlayerI18nService } from '@features/audiobook/i18n/audiobook-player-i18n.service';
import {
  SLEEP_TIMER_MAX_MINUTES,
  SLEEP_TIMER_MIN_MINUTES,
  SLEEP_TIMER_PRESETS,
} from '@features/audiobook/models/audiobook-player.model';
import { AudiobookPlayerService } from '@features/audiobook/services/audiobook-player.service';
import { formatTimestampLabel } from '@features/audiobook/utils/audiobook-playback.utils';

@Component({
  selector: 'app-audiobook-sleep-timer-sheet',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './audiobook-sleep-timer-sheet.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'close()',
  },
})
export class AudiobookSleepTimerSheetComponent {
  private readonly uiState = inject(UiStateService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly player = inject(AudiobookPlayerService);
  protected readonly copy = inject(AudiobookPlayerI18nService);

  readonly closed = output<void>();

  protected readonly MoonIcon = LucideMoon;
  protected readonly CloseIcon = LucideX;
  protected readonly presets = SLEEP_TIMER_PRESETS;
  protected readonly minMinutes = SLEEP_TIMER_MIN_MINUTES;
  protected readonly maxMinutes = SLEEP_TIMER_MAX_MINUTES;

  protected readonly fadeOutEnabled = signal(this.player.sleepTimer().fadeOutEnabled);
  protected readonly customMinutesDraft = signal('20');

  protected readonly isActive = computed(() => this.player.sleepTimer().mode !== 'off');
  protected readonly countdownLabel = computed(() => {
    const remaining = this.player.sleepTimer().remainingSeconds;
    return remaining !== null ? formatTimestampLabel(remaining) : '';
  });

  constructor() {
    this.uiState.acquireScrollLock();
    this.destroyRef.onDestroy(() => this.uiState.releaseScrollLock());
  }

  protected selectPreset(minutes: number): void {
    this.player.startSleepTimer(minutes, this.fadeOutEnabled());
    this.closed.emit();
  }

  protected selectEndOfChapter(): void {
    this.player.startEndOfChapterSleepTimer(this.fadeOutEnabled());
    this.closed.emit();
  }

  protected onCustomMinutesInput(event: Event): void {
    this.customMinutesDraft.set((event.target as HTMLInputElement).value);
  }

  protected onFadeOutChange(event: Event): void {
    this.fadeOutEnabled.set((event.target as HTMLInputElement).checked);
  }

  protected startCustomTimer(event?: Event): void {
    event?.preventDefault();
    const parsed = parseInt(this.customMinutesDraft(), 10);
    if (!Number.isFinite(parsed) || parsed < this.minMinutes) {
      return;
    }
    this.player.startSleepTimer(Math.min(this.maxMinutes, parsed), this.fadeOutEnabled());
    this.closed.emit();
  }

  protected cancelTimer(): void {
    this.player.cancelSleepTimer();
    this.closed.emit();
  }

  protected onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  protected close(): void {
    this.closed.emit();
  }
}
