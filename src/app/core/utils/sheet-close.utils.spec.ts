import { TestBed } from '@angular/core/testing';
import {
  SHEET_CLOSE_DURATION_MS,
  createSheetCloseController,
  getSheetCloseDurationMs,
  isSheetReducedMotion,
} from './sheet-close.utils';

describe('sheet-close.utils', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    vi.useRealTimers();
    document.documentElement.removeAttribute('data-reduced-motion');
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
  });

  it('returns SHEET_CLOSE_DURATION_MS (180ms) when reduced motion is disabled', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });

    expect(SHEET_CLOSE_DURATION_MS).toBe(180);
    expect(isSheetReducedMotion('system')).toBe(false);
    expect(getSheetCloseDurationMs('system')).toBe(180);
    expect(getSheetCloseDurationMs()).toBe(180);
  });

  it('returns 0 when explicit preference is reduce', () => {
    expect(isSheetReducedMotion('reduce')).toBe(true);
    expect(getSheetCloseDurationMs('reduce')).toBe(0);
  });

  it('returns 0 when html[data-reduced-motion="reduce"] is set', () => {
    document.documentElement.setAttribute('data-reduced-motion', 'reduce');
    expect(isSheetReducedMotion('system')).toBe(true);
    expect(getSheetCloseDurationMs()).toBe(0);
  });

  it('returns 0 when OS prefers-reduced-motion matches', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    });

    expect(isSheetReducedMotion('system')).toBe(true);
    expect(getSheetCloseDurationMs('system')).toBe(0);
  });

  it('createSheetCloseController sets isClosing and invokes callback after 180ms', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();

    const controller = TestBed.runInInjectionContext(() => createSheetCloseController());
    expect(controller.isClosing()).toBe(false);

    controller.close(onComplete);
    expect(controller.isClosing()).toBe(true);
    expect(onComplete).not.toHaveBeenCalled();

    // Duplicate calls while closing are ignored
    controller.close(onComplete);
    vi.advanceTimersByTime(SHEET_CLOSE_DURATION_MS);

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(controller.isClosing()).toBe(false);
  });

  it('createSheetCloseController invokes callback synchronously when reduced motion is active', () => {
    const onComplete = vi.fn();
    const controller = TestBed.runInInjectionContext(() =>
      createSheetCloseController(() => 'reduce')
    );

    controller.close(onComplete);
    expect(controller.isClosing()).toBe(false);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
