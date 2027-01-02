import { DestroyRef, type Signal, inject, signal } from '@angular/core';
import type { ReducedMotionPreference } from '../models/app-preferences.model';

export const SHEET_CLOSE_DURATION_MS = 180;

export interface SheetCloseController {
  readonly isClosing: Signal<boolean>;
  close(onComplete: () => void): void;
  reset(): void;
}

export function isSheetReducedMotion(reducedMotionPref?: ReducedMotionPreference): boolean {
  if (reducedMotionPref === 'reduce') {
    return true;
  }
  if (
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-reduced-motion') === 'reduce'
  ) {
    return true;
  }
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return true;
  }
  return false;
}

export function getSheetCloseDurationMs(reducedMotionPref?: ReducedMotionPreference): number {
  return isSheetReducedMotion(reducedMotionPref) ? 0 : SHEET_CLOSE_DURATION_MS;
}

/**
 * Reusable controller that plays `.sheet-backdrop--closing` for `SHEET_CLOSE_DURATION_MS`
 * (or 0 ms when reduced motion is active) before invoking `onComplete`, and cleans up timers on destroy.
 */
export function createSheetCloseController(
  reducedMotion?: () => ReducedMotionPreference
): SheetCloseController {
  const destroyRef = inject(DestroyRef);
  const isClosing = signal(false);
  let closeTimer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = (): void => {
    if (closeTimer !== null) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
  };

  destroyRef.onDestroy(clearTimer);

  return {
    isClosing: isClosing.asReadonly(),
    close(onComplete: () => void): void {
      if (isClosing()) {
        return;
      }
      const durationMs = getSheetCloseDurationMs(reducedMotion?.());
      if (durationMs <= 0) {
        onComplete();
        return;
      }
      isClosing.set(true);
      clearTimer();
      closeTimer = setTimeout(() => {
        closeTimer = null;
        isClosing.set(false);
        onComplete();
      }, durationMs);
    },
    reset(): void {
      clearTimer();
      isClosing.set(false);
    },
  };
}
