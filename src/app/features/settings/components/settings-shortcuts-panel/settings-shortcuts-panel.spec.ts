import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EN_TRANSLATIONS } from '../../../../core/i18n/i18n-test-dictionaries';
import { I18nService } from '../../../../core/i18n/i18n.service';
import {
  CustomKeyboardShortcuts,
  ShortcutActionId,
  ShortcutBinding,
  resolveEffectiveShortcuts,
} from '../../../../core/models/keyboard-shortcuts.model';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { SettingsShortcutsPanelComponent } from './settings-shortcuts-panel';

describe('SettingsShortcutsPanelComponent', () => {
  let fixture: ComponentFixture<SettingsShortcutsPanelComponent>;
  let customShortcuts: ReturnType<typeof signal<CustomKeyboardShortcuts>>;
  let setShortcutMock: ReturnType<typeof vi.fn>;
  let resetShortcutMock: ReturnType<typeof vi.fn>;
  let resetAllMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    customShortcuts = signal<CustomKeyboardShortcuts>({});
    setShortcutMock = vi.fn((actionId: ShortcutActionId, binding: ShortcutBinding) => {
      customShortcuts.update((prev) => ({ ...prev, [actionId]: binding }));
    });
    resetShortcutMock = vi.fn((actionId: ShortcutActionId) => {
      customShortcuts.update((prev) => {
        const next = { ...prev };
        delete next[actionId];
        return next;
      });
    });
    resetAllMock = vi.fn(() => {
      customShortcuts.set({});
    });

    await TestBed.configureTestingModule({
      imports: [SettingsShortcutsPanelComponent],
      providers: [
        {
          provide: I18nService,
          useValue: {
            locale: signal<'es' | 'en'>('en').asReadonly(),
            t: signal(EN_TRANSLATIONS).asReadonly(),
          },
        },
        {
          provide: AppPreferencesService,
          useValue: {
            customKeyboardShortcuts: customShortcuts.asReadonly(),
            effectiveKeyboardShortcuts: computed(() =>
              resolveEffectiveShortcuts(customShortcuts())
            ),
            setKeyboardShortcut: setShortcutMock,
            resetKeyboardShortcut: resetShortcutMock,
            resetAllKeyboardShortcuts: resetAllMock,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SettingsShortcutsPanelComponent);
    fixture.detectChanges();
  });

  function expandPanel(): void {
    const toggle = fixture.nativeElement.querySelector(
      '[data-testid="toggle-custom-shortcuts-panel"]'
    ) as HTMLButtonElement;
    toggle.click();
    fixture.detectChanges();
  }

  it('expands, captures a valid key, and saves the custom binding', () => {
    expandPanel();

    const captureBtn = fixture.nativeElement.querySelector(
      '[data-testid="shortcut-capture-newBook"]'
    ) as HTMLButtonElement;
    captureBtn.click();
    fixture.detectChanges();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'B', altKey: true }));
    fixture.detectChanges();

    expect(setShortcutMock).toHaveBeenCalledWith('newBook', { key: 'b', alt: true });
    expect(captureBtn.textContent?.trim()).toBe('Alt + B');
  });

  it('rejects reserved keys and shows an inline error message', () => {
    expandPanel();

    const captureBtn = fixture.nativeElement.querySelector(
      '[data-testid="shortcut-capture-newBook"]'
    ) as HTMLButtonElement;
    captureBtn.click();
    fixture.detectChanges();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    fixture.detectChanges();

    expect(setShortcutMock).not.toHaveBeenCalled();
    const feedback = fixture.nativeElement.querySelector(
      '[data-testid="shortcuts-feedback"]'
    ) as HTMLElement;
    expect(feedback.textContent).toContain('reserved');
  });

  it('detects per-scope conflicts and blocks saving', () => {
    expandPanel();

    const captureBtn = fixture.nativeElement.querySelector(
      '[data-testid="shortcut-capture-newBook"]'
    ) as HTMLButtonElement;
    captureBtn.click();
    fixture.detectChanges();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '/' }));
    fixture.detectChanges();

    expect(setShortcutMock).not.toHaveBeenCalled();
    const feedback = fixture.nativeElement.querySelector(
      '[data-testid="shortcuts-feedback"]'
    ) as HTMLElement;
    expect(feedback.textContent).toContain('Focus catalog search');
  });

  it('cancels capture on Escape without saving', () => {
    expandPanel();

    const captureBtn = fixture.nativeElement.querySelector(
      '[data-testid="shortcut-capture-newBook"]'
    ) as HTMLButtonElement;
    captureBtn.click();
    fixture.detectChanges();
    expect(captureBtn.getAttribute('aria-pressed')).toBe('true');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(captureBtn.getAttribute('aria-pressed')).toBe('false');
    expect(setShortcutMock).not.toHaveBeenCalled();
  });

  it('supports per-binding reset and reset all', () => {
    customShortcuts.set({
      newBook: { key: 'b', alt: true },
      readerToggleHud: { key: 'h' },
    });
    expandPanel();

    const resetOneBtn = fixture.nativeElement.querySelector(
      '[data-testid="shortcut-reset-newBook"]'
    ) as HTMLButtonElement;
    resetOneBtn.click();
    fixture.detectChanges();
    expect(resetShortcutMock).toHaveBeenCalledWith('newBook');

    const resetAllBtn = fixture.nativeElement.querySelector(
      '[data-testid="reset-all-shortcuts-btn"]'
    ) as HTMLButtonElement;
    resetAllBtn.click();
    fixture.detectChanges();
    expect(resetAllMock).toHaveBeenCalledTimes(1);
  });
});
