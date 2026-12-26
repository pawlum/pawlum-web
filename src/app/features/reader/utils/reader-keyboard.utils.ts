import {
  DEFAULT_SHORTCUT_BINDINGS,
  EffectiveKeyboardShortcuts,
  matchesShortcutBinding,
} from '../../../core/models/keyboard-shortcuts.model';
import { ReaderDrawerTab } from '../models/reader.model';

export interface ReaderKeyboardContext {
  isBlocked: boolean;
  activeDrawer: ReaderDrawerTab | null;
  hudVisible: boolean;
  shortcuts?: EffectiveKeyboardShortcuts;
  closeDrawer: () => void;
  hideHud: () => void;
  openSearchDrawer: () => void;
  toggleHud: () => void;
  toggleDrawer: (drawer: Exclude<ReaderDrawerTab, null>) => void;
  toggleAppearance?: () => void;
  toggleFullscreen: () => void;
  goNext: () => void;
  goPrev: () => void;
  zoomIn?: () => void;
  zoomOut?: () => void;
  resetZoom?: () => void;
  undo?: () => void;
  redo?: () => void;
}

/**
 * Handles keyboard shortcuts inside the eBook reader while respecting editable targets and modals.
 */
export function handleReaderKeydown(event: KeyboardEvent, context: ReaderKeyboardContext): void {
  if (context.isBlocked) {
    return;
  }

  if (event.key === 'Escape') {
    if (context.activeDrawer !== null) {
      event.preventDefault();
      context.closeDrawer();
      return;
    }
    if (context.hudVisible) {
      event.preventDefault();
      context.hideHud();
    }
    return;
  }

  const bindings = context.shortcuts ?? DEFAULT_SHORTCUT_BINDINGS;

  if (
    bindings.readerToggleSearch.ctrlOrMeta &&
    matchesShortcutBinding(event, bindings.readerToggleSearch)
  ) {
    event.preventDefault();
    context.openSearchDrawer();
    return;
  }

  const target = event.target as HTMLElement | null;
  const isEditable = Boolean(
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable)
  );

  if ((event.ctrlKey || event.metaKey) && !event.altKey && !isEditable) {
    const modKey = event.key.toLowerCase();
    if (modKey === 'z' && !event.shiftKey && context.undo) {
      event.preventDefault();
      context.undo();
      return;
    }
    if (
      ((modKey === 'z' && event.shiftKey) || (modKey === 'y' && !event.shiftKey)) &&
      context.redo
    ) {
      event.preventDefault();
      context.redo();
      return;
    }
  }

  if (isEditable) {
    return;
  }

  if (matchesShortcutBinding(event, bindings.readerToggleSearch)) {
    event.preventDefault();
    context.openSearchDrawer();
  } else if (matchesShortcutBinding(event, bindings.readerToggleHud)) {
    event.preventDefault();
    context.toggleHud();
  } else if (matchesShortcutBinding(event, bindings.readerToggleToc)) {
    event.preventDefault();
    context.toggleDrawer('toc');
  } else if (matchesShortcutBinding(event, bindings.readerToggleBookmarks)) {
    event.preventDefault();
    context.toggleDrawer('bookmarks');
  } else if (matchesShortcutBinding(event, bindings.readerToggleAppearance)) {
    event.preventDefault();
    if (context.toggleAppearance) {
      context.toggleAppearance();
    } else {
      context.toggleDrawer('appearance');
    }
  } else if (matchesShortcutBinding(event, bindings.readerToggleFullscreen)) {
    event.preventDefault();
    context.toggleFullscreen();
  } else if (matchesShortcutBinding(event, bindings.readerNextPage)) {
    event.preventDefault();
    context.goNext();
  } else if (matchesShortcutBinding(event, bindings.readerPrevPage)) {
    event.preventDefault();
    context.goPrev();
  } else if (event.key === 'PageDown' || (event.key === ' ' && !event.shiftKey)) {
    event.preventDefault();
    context.goNext();
  } else if (event.key === 'PageUp' || (event.key === ' ' && event.shiftKey)) {
    event.preventDefault();
    context.goPrev();
  } else if (
    (event.key === '+' || event.key === '=') &&
    !event.ctrlKey &&
    !event.metaKey &&
    context.zoomIn
  ) {
    event.preventDefault();
    context.zoomIn();
  } else if (event.key === '-' && !event.ctrlKey && !event.metaKey && context.zoomOut) {
    event.preventDefault();
    context.zoomOut();
  } else if (event.key === '0' && !event.ctrlKey && !event.metaKey && context.resetZoom) {
    event.preventDefault();
    context.resetZoom();
  }
}
