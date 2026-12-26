import type { ReducedMotionPreference } from '../models/app-preferences.model';

export const SHEET_CLOSE_DURATION_MS = 180;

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
