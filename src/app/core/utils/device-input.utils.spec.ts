import { shouldAutofocusTextInput } from './device-input.utils';

function createMockWindow(matchesByQuery: Record<string, boolean>): Window {
  return {
    matchMedia: (query: string): MediaQueryList => ({
      matches: Boolean(matchesByQuery[query]),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  } as unknown as Window;
}

describe('shouldAutofocusTextInput', () => {
  it('returns true on fine-pointer hover-capable desktop devices', () => {
    const win = createMockWindow({
      '(pointer: coarse)': false,
      '(hover: none)': false,
    });
    expect(shouldAutofocusTextInput(win)).toBe(true);
  });

  it('returns false when pointer is coarse (touch device)', () => {
    const win = createMockWindow({
      '(pointer: coarse)': true,
      '(hover: none)': false,
    });
    expect(shouldAutofocusTextInput(win)).toBe(false);
  });

  it('returns false when hover is none', () => {
    const win = createMockWindow({
      '(pointer: coarse)': false,
      '(hover: none)': true,
    });
    expect(shouldAutofocusTextInput(win)).toBe(false);
  });

  it('returns true when window is null or matchMedia is unavailable', () => {
    expect(shouldAutofocusTextInput(null)).toBe(true);
    expect(shouldAutofocusTextInput({} as Window)).toBe(true);
  });
});
