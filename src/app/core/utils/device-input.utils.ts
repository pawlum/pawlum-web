/**
 * Determines whether modals should automatically focus the first text input on open.
 * Returns `false` on touch-first / mobile devices so the virtual keyboard does not pop up unsolicited.
 */
export function shouldAutofocusTextInput(
  win: Window | null = typeof window !== 'undefined' ? window : null
): boolean {
  if (!win || typeof win.matchMedia !== 'function') {
    return true;
  }

  return !(win.matchMedia('(pointer: coarse)').matches || win.matchMedia('(hover: none)').matches);
}
