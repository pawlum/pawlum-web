import { WritableSignal, signal } from '@angular/core';
import {
  DEFAULT_SLEEP_TIMER_STATE,
  SLEEP_TIMER_FADE_OUT_SECONDS,
  SLEEP_TIMER_MAX_MINUTES,
  SLEEP_TIMER_MIN_MINUTES,
  SleepTimerState,
} from '@features/audiobook/models/audiobook-player.model';

export interface SleepTimerHost {
  hasActiveBook: () => boolean;
  getActiveChapterId: () => string | null;
  getRemainingChapterSeconds: () => number;
  onFadeVolume: (remainingSeconds: number) => void;
  onRestoreVolume: () => void;
  onComplete: () => void;
}

/**
 * Signal-backed sleep timer controller supporting fixed duration, end-of-chapter, and 10s fade-out.
 */
export class AudiobookSleepTimerController {
  private intervalId: ReturnType<typeof setInterval> | null = null;
  readonly state: WritableSignal<SleepTimerState> = signal<SleepTimerState>({
    ...DEFAULT_SLEEP_TIMER_STATE,
  });

  constructor(private readonly host: SleepTimerHost) {}

  startMinutes(minutes: number, fadeOutEnabled = true): void {
    this.clearInterval();
    const safeMinutes = Math.min(
      SLEEP_TIMER_MAX_MINUTES,
      Math.max(
        SLEEP_TIMER_MIN_MINUTES,
        Number.isFinite(minutes) ? minutes : SLEEP_TIMER_MIN_MINUTES
      )
    );
    const durationSeconds = Math.round(safeMinutes * 60);
    this.state.set({
      mode: 'minutes',
      remainingSeconds: durationSeconds,
      targetTimestampMs: Date.now() + durationSeconds * 1000,
      targetChapterId: null,
      fadeOutEnabled,
      isFadingOut: false,
      initialMinutes: safeMinutes,
    });
    this.intervalId = setInterval(() => this.tick(), 1000);
  }

  startEndOfChapter(fadeOutEnabled = true): void {
    if (!this.host.hasActiveBook()) {
      return;
    }
    this.clearInterval();
    this.state.set({
      mode: 'end-of-chapter',
      remainingSeconds: Math.ceil(this.host.getRemainingChapterSeconds()),
      targetTimestampMs: null,
      targetChapterId: this.host.getActiveChapterId(),
      fadeOutEnabled,
      isFadingOut: false,
      initialMinutes: null,
    });
    this.intervalId = setInterval(() => this.tick(), 1000);
  }

  cancel(): void {
    this.clearInterval();
    this.state.set({ ...DEFAULT_SLEEP_TIMER_STATE });
    this.host.onRestoreVolume();
  }

  complete(): void {
    this.clearInterval();
    this.state.set({ ...DEFAULT_SLEEP_TIMER_STATE });
    this.host.onRestoreVolume();
    this.host.onComplete();
  }

  shouldStopAtTrackBoundary(nextChapterId: string | null, hasNextTrack: boolean): boolean {
    const timer = this.state();
    if (timer.mode !== 'end-of-chapter') {
      return false;
    }
    return !hasNextTrack || nextChapterId !== timer.targetChapterId;
  }

  dispose(): void {
    this.clearInterval();
    this.state.set({ ...DEFAULT_SLEEP_TIMER_STATE });
  }

  private clearInterval(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private tick(): void {
    const timer = this.state();
    if (timer.mode === 'off') {
      this.clearInterval();
      return;
    }

    let remaining = 0;
    if (timer.mode === 'minutes') {
      remaining =
        timer.targetTimestampMs !== null
          ? Math.max(0, (timer.targetTimestampMs - Date.now()) / 1000)
          : 0;
    } else {
      if (this.host.getActiveChapterId() !== timer.targetChapterId) {
        this.complete();
        return;
      }
      remaining = this.host.getRemainingChapterSeconds();
    }

    if (remaining <= 0) {
      this.complete();
      return;
    }

    const isFadingOut = timer.fadeOutEnabled && remaining <= SLEEP_TIMER_FADE_OUT_SECONDS;
    this.state.set({
      ...timer,
      remainingSeconds: Math.ceil(remaining),
      isFadingOut,
    });

    if (isFadingOut) {
      this.host.onFadeVolume(remaining);
    }
  }
}
