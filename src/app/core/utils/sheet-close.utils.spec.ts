import {
  SHEET_CLOSE_DURATION_MS,
  getSheetCloseDurationMs,
  isSheetReducedMotion,
} from './sheet-close.utils';

describe('sheet-close.utils', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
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
});
