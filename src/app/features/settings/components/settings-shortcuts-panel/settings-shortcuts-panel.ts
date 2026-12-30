import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { I18nService } from '../../../../core/i18n/i18n.service';
import {
  LucideChevronDown,
  LucideChevronUp,
  LucideDynamicIcon,
  LucideKeyboard,
  LucideRotateCcw,
  LucideX,
} from '../../../../core/icons/lucide-icons';
import {
  DEFAULT_SHORTCUT_BINDINGS,
  ShortcutActionId,
} from '../../../../core/models/keyboard-shortcuts.model';
import {
  GLOBAL_SHORTCUT_ACTION_IDS,
  READER_SHORTCUT_ACTION_IDS,
  areShortcutBindingsEqual,
  findShortcutConflict,
  formatShortcutBinding,
  normalizeKeyEventToBinding,
} from '../../../../core/models/keyboard-shortcuts-capture.utils';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';

@Component({
  selector: 'app-settings-shortcuts-panel',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './settings-shortcuts-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
})
export class SettingsShortcutsPanelComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly appPreferences = inject(AppPreferencesService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly KeyboardIcon = LucideKeyboard;
  protected readonly RotateCcwIcon = LucideRotateCcw;
  protected readonly ChevronDownIcon = LucideChevronDown;
  protected readonly ChevronUpIcon = LucideChevronUp;
  protected readonly CloseIcon = LucideX;

  protected readonly globalActions = GLOBAL_SHORTCUT_ACTION_IDS;
  protected readonly readerActions = READER_SHORTCUT_ACTION_IDS;

  protected readonly isExpanded = signal(false);
  protected readonly capturingAction = signal<ShortcutActionId | null>(null);
  protected readonly feedbackMessage = signal<string | null>(null);
  protected readonly feedbackTone = signal<'error' | 'hint'>('error');

  protected readonly copy = computed(() => this.i18n.t().settings.shortcutsCopy);
  protected readonly effectiveBindings = computed(() =>
    this.appPreferences.effectiveKeyboardShortcuts()
  );
  protected readonly customCount = computed(
    () => Object.keys(this.appPreferences.customKeyboardShortcuts()).length
  );

  private activeKeydownListener: ((event: KeyboardEvent) => void) | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.detachCaptureListener();
    });
  }

  protected toggleExpanded(): void {
    const next = !this.isExpanded();
    this.isExpanded.set(next);
    if (!next) {
      this.cancelCapture();
    }
  }

  protected startCapture(actionId: ShortcutActionId): void {
    if (this.capturingAction() === actionId) {
      this.cancelCapture();
      return;
    }
    this.detachCaptureListener();
    this.capturingAction.set(actionId);
    this.feedbackMessage.set(null);

    const listener = (event: KeyboardEvent) => this.handleCaptureKeydown(actionId, event);
    this.activeKeydownListener = listener;
    window.addEventListener('keydown', listener, true);
  }

  protected cancelCapture(): void {
    this.capturingAction.set(null);
    this.feedbackMessage.set(null);
    this.detachCaptureListener();
  }

  protected resetOne(actionId: ShortcutActionId): void {
    if (this.capturingAction() === actionId) {
      this.cancelCapture();
    }
    this.appPreferences.resetKeyboardShortcut(actionId);
    this.feedbackMessage.set(null);
  }

  protected resetAll(): void {
    this.cancelCapture();
    this.appPreferences.resetAllKeyboardShortcuts();
  }

  protected isCustomized(actionId: ShortcutActionId): boolean {
    const effective = this.effectiveBindings()[actionId];
    return !areShortcutBindingsEqual(effective, DEFAULT_SHORTCUT_BINDINGS[actionId]);
  }

  protected formatBinding(actionId: ShortcutActionId): string {
    return formatShortcutBinding(this.effectiveBindings()[actionId]);
  }

  protected getActionLabel(actionId: ShortcutActionId): string {
    return this.copy().actions[actionId];
  }

  private handleCaptureKeydown(actionId: ShortcutActionId, event: KeyboardEvent): void {
    event.preventDefault();
    event.stopPropagation();

    if (event.key === 'Escape') {
      this.cancelCapture();
      return;
    }

    const result = normalizeKeyEventToBinding(event);
    if (result.error === 'modifier') {
      this.feedbackTone.set('hint');
      this.feedbackMessage.set(this.copy().pressModifierPrompt);
      return;
    }

    if (result.error === 'reserved' || !result.binding) {
      this.feedbackTone.set('error');
      this.feedbackMessage.set(this.copy().reservedKeyError);
      return;
    }

    const conflictId = findShortcutConflict(actionId, result.binding, this.effectiveBindings());
    if (conflictId) {
      const c = this.copy();
      this.feedbackTone.set('error');
      this.feedbackMessage.set(
        `${c.conflictErrorPrefix} "${c.actions[conflictId]}". ${c.conflictErrorSuffix}`
      );
      return;
    }

    this.appPreferences.setKeyboardShortcut(actionId, result.binding);
    this.cancelCapture();
  }

  private detachCaptureListener(): void {
    if (this.activeKeydownListener) {
      window.removeEventListener('keydown', this.activeKeydownListener, true);
      this.activeKeydownListener = null;
    }
  }
}
