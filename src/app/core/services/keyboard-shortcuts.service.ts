import { DOCUMENT, DestroyRef, Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  DEFAULT_SHORTCUT_BINDINGS,
  matchesShortcutBinding,
} from '../models/keyboard-shortcuts.model';
import { isImmersiveRoute } from '../utils/header-route.utils';
import { AppPreferencesService } from './app-preferences.service';
import { ConfirmDialogService } from './confirm-dialog.service';
import { UiStateService } from './ui-state.service';
import { UndoHistoryService } from './undo-history.service';

export type CommandPaletteMode = 'search' | 'shortcuts';

@Injectable({
  providedIn: 'root',
})
export class KeyboardShortcutsService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly uiState = inject(UiStateService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly undoHistory = inject(UndoHistoryService);

  readonly isCommandPaletteOpen = signal(false);
  readonly commandPaletteMode = signal<CommandPaletteMode>('search');

  private focusSearchTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private focusSearchRafId: number | null = null;
  private previouslyFocusedElement: HTMLElement | null = null;

  constructor() {
    const onKeydown = (event: KeyboardEvent) => this.handleKeydown(event);
    this.document.addEventListener('keydown', onKeydown);

    this.destroyRef.onDestroy(() => {
      this.document.removeEventListener('keydown', onKeydown);
      if (this.focusSearchTimeoutId !== null) {
        clearTimeout(this.focusSearchTimeoutId);
        this.focusSearchTimeoutId = null;
      }
      if (this.focusSearchRafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this.focusSearchRafId);
        this.focusSearchRafId = null;
      }
    });
  }

  openCommandPalette(mode: CommandPaletteMode = 'search'): void {
    if (!this.isCommandPaletteOpen()) {
      const active = this.document.activeElement;
      this.previouslyFocusedElement = active instanceof HTMLElement ? active : null;
      this.uiState.acquireScrollLock();
    }
    this.commandPaletteMode.set(mode);
    this.isCommandPaletteOpen.set(true);
  }

  closeCommandPalette(): void {
    if (!this.isCommandPaletteOpen()) {
      return;
    }
    this.isCommandPaletteOpen.set(false);
    this.uiState.releaseScrollLock();
    const elementToRestore = this.previouslyFocusedElement;
    this.previouslyFocusedElement = null;
    if (elementToRestore && elementToRestore.isConnected) {
      elementToRestore.focus();
    }
  }

  toggleCommandPalette(mode: CommandPaletteMode = 'search'): void {
    if (this.isCommandPaletteOpen()) {
      this.closeCommandPalette();
      return;
    }
    this.openCommandPalette(mode);
  }

  handleKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented) {
      return;
    }

    if (event.key === 'Escape' && this.isCommandPaletteOpen()) {
      event.preventDefault();
      this.closeCommandPalette();
      return;
    }

    if (!this.appPreferences.keyboardShortcutsEnabled()) {
      return;
    }

    if (isImmersiveRoute(this.router.url)) {
      return;
    }

    const bindings =
      typeof this.appPreferences.effectiveKeyboardShortcuts === 'function'
        ? this.appPreferences.effectiveKeyboardShortcuts()
        : DEFAULT_SHORTCUT_BINDINGS;

    if (matchesShortcutBinding(event, bindings.commandPalette)) {
      if (!this.isCommandPaletteOpen() && this.hasBlockingModalOpen()) {
        return;
      }
      event.preventDefault();
      this.toggleCommandPalette('search');
      return;
    }

    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const lowerKey = event.key.toLowerCase();
      if (
        (lowerKey === 'z' || lowerKey === 'y') &&
        !this.isEditableTarget(event.target) &&
        !this.isCommandPaletteOpen() &&
        this.confirmDialog.activeDialog() === null
      ) {
        if (lowerKey === 'z' && !event.shiftKey && this.undoHistory.canUndo()) {
          event.preventDefault();
          void this.undoHistory.undo();
          return;
        }
        if (
          ((lowerKey === 'z' && event.shiftKey) || (lowerKey === 'y' && !event.shiftKey)) &&
          this.undoHistory.canRedo()
        ) {
          event.preventDefault();
          void this.undoHistory.redo();
          return;
        }
      }
    }

    if (this.isCommandPaletteOpen() || this.hasBlockingModalOpen()) {
      return;
    }

    if (this.isEditableTarget(event.target)) {
      return;
    }

    if (matchesShortcutBinding(event, bindings.newBook)) {
      event.preventDefault();
      this.uiState.openCreateModal();
      return;
    }

    if (matchesShortcutBinding(event, bindings.focusSearch)) {
      event.preventDefault();
      void this.focusCatalogSearch();
      return;
    }

    if (matchesShortcutBinding(event, bindings.shortcutsHelp)) {
      event.preventDefault();
      this.openCommandPalette('shortcuts');
    }
  }

  async focusCatalogSearch(): Promise<void> {
    if (!this.router.url.startsWith('/books')) {
      await this.router.navigate(['/books']);
    }

    const focusInput = () => {
      const input = this.document.getElementById('catalog-search-input');
      if (input instanceof HTMLInputElement) {
        input.focus();
        input.select();
      }
    };

    if (this.focusSearchTimeoutId !== null) {
      clearTimeout(this.focusSearchTimeoutId);
    }
    if (this.focusSearchRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.focusSearchRafId);
    }

    if (typeof requestAnimationFrame === 'function') {
      this.focusSearchRafId = requestAnimationFrame(() => {
        this.focusSearchRafId = null;
        focusInput();
      });
    }
    this.focusSearchTimeoutId = setTimeout(() => {
      this.focusSearchTimeoutId = null;
      focusInput();
    }, 60);
  }

  private hasBlockingModalOpen(): boolean {
    if (this.uiState.isCreateModalOpen() || this.confirmDialog.activeDialog() !== null) {
      return true;
    }
    const openDialog = this.document.querySelector('[role="dialog"][aria-modal="true"]');
    return openDialog !== null && !openDialog.hasAttribute('data-command-palette-dialog');
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
      return false;
    }
    if (target.isContentEditable) {
      return true;
    }
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return true;
    }
    return target.closest('[contenteditable="true"]') !== null;
  }
}
