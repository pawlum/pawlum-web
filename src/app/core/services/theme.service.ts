import { DOCUMENT, DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { ReducedMotionPreference } from '../models/app-preferences.model';
import {
  ACCENT_PALETTES,
  AccentPalette,
  DEFAULT_THEME_PACK,
  getThemePackDefinition,
  isThemePackId,
  ThemePackId,
} from '../models/theme-pack.model';
import { AppPreferencesService } from './app-preferences.service';

export type { AccentPalette, ThemePackId } from '../models/theme-pack.model';
export { ACCENT_PALETTES } from '../models/theme-pack.model';

export type ThemeMode = 'light' | 'dark' | 'amoled' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export type ResolvedColorMode = 'light' | 'dark' | 'amoled';

const THEME_STORAGE_KEY = 'bookstack_theme_v1';
const ACCENT_STORAGE_KEY = 'bookstack_accent_v1';
const THEME_PACK_STORAGE_KEY = 'bookstack_theme_pack_v1';

const VALID_THEME_MODES = new Set<string>(['light', 'dark', 'amoled', 'system']);
const VALID_ACCENTS = new Set<string>(ACCENT_PALETTES);

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly preferences = inject(AppPreferencesService);

  private readonly _themeMode = signal<ThemeMode>('system');
  private readonly _themePack = signal<ThemePackId>(DEFAULT_THEME_PACK);
  private readonly _systemPrefersDark = signal<boolean>(false);
  private readonly _accent = signal<AccentPalette>('blue');

  readonly themeMode = this._themeMode.asReadonly();
  readonly themePack = this._themePack.asReadonly();
  readonly accent = this._accent.asReadonly();
  readonly isAmoled = computed(() => this._themeMode() === 'amoled');
  readonly isDark = computed(() => {
    const mode = this._themeMode();
    return mode === 'system' ? this._systemPrefersDark() : mode === 'dark' || mode === 'amoled';
  });
  readonly resolvedColorMode = computed<ResolvedColorMode>(() => {
    if (this.isAmoled()) {
      return 'amoled';
    }
    return this.isDark() ? 'dark' : 'light';
  });

  constructor() {
    this.initializeMediaQuery();
    this.initializeTheme();
    this.initializeThemePack();
    this.initializeAccent();
    this.setupEffects();
  }

  private initializeMediaQuery(): void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    this._systemPrefersDark.set(mediaQuery.matches);

    const handleChange = (event: MediaQueryListEvent): void => {
      this._systemPrefersDark.set(event.matches);
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      this.destroyRef.onDestroy(() => {
        mediaQuery.removeEventListener('change', handleChange);
      });
    }
  }

  private initializeTheme(): void {
    const savedTheme = this.getSavedTheme();
    const initialMode: ThemeMode = savedTheme ?? 'system';
    this._themeMode.set(initialMode);
    this.applyColorMode(this.isDark(), this.resolvedColorMode());
  }

  private initializeThemePack(): void {
    const savedPack = this.getSavedThemePack();
    const prefPack = this.preferences.themePack();
    const initialPack: ThemePackId =
      savedPack ?? (isThemePackId(prefPack) ? prefPack : DEFAULT_THEME_PACK);
    this._themePack.set(initialPack);
    this.applyThemePackAttribute(initialPack);
  }

  private initializeAccent(): void {
    const savedAccent = this.getSavedAccent();
    const initialAccent: AccentPalette = savedAccent ?? 'blue';
    this._accent.set(initialAccent);
    this.applyAccentAttribute(initialAccent);
  }

  private setupEffects(): void {
    effect(() => {
      const dark = this.isDark();
      const mode = this._themeMode();
      const resolved = this.resolvedColorMode();
      this.applyColorMode(dark, resolved);
      this.persistValue(THEME_STORAGE_KEY, mode, 'theme');
    });

    effect(() => {
      const pack = this._themePack();
      this.applyThemePackAttribute(pack);
      this.persistValue(THEME_PACK_STORAGE_KEY, pack, 'theme pack');
    });

    effect(() => {
      const currentAccent = this._accent();
      this.applyAccentAttribute(currentAccent);
      this.persistValue(ACCENT_STORAGE_KEY, currentAccent, 'accent');
    });

    effect(() => {
      this.applyReducedMotionAttribute(this.preferences.reducedMotion());
    });
  }

  toggleTheme(): void {
    this._themeMode.set(this.isDark() ? 'light' : 'dark');
  }

  setTheme(theme: ThemeMode): void {
    if (!VALID_THEME_MODES.has(theme)) {
      return;
    }
    this._themeMode.set(theme);
  }

  setThemePack(packId: ThemePackId, applyRecommendedAccent = false): void {
    if (!isThemePackId(packId)) {
      return;
    }
    this._themePack.set(packId);
    if (this.preferences.themePack() !== packId) {
      this.preferences.setPreference('themePack', packId);
    }
    if (applyRecommendedAccent) {
      const definition = getThemePackDefinition(packId);
      this._accent.set(definition.defaultAccent);
    }
  }

  getTheme(): ResolvedTheme {
    return this.isDark() ? 'dark' : 'light';
  }

  setAccent(accent: AccentPalette): void {
    if (!VALID_ACCENTS.has(accent)) {
      return;
    }
    this._accent.set(accent);
  }

  reset(): void {
    this._themeMode.set('system');
    this._themePack.set(DEFAULT_THEME_PACK);
    this._accent.set('blue');
    if (this.preferences.themePack() !== DEFAULT_THEME_PACK) {
      this.preferences.setPreference('themePack', DEFAULT_THEME_PACK);
    }
  }

  private applyColorMode(dark: boolean, resolvedMode: ResolvedColorMode): void {
    const htmlElement = this.document.documentElement;
    if (dark) {
      htmlElement.classList.add('dark');
    } else {
      htmlElement.classList.remove('dark');
    }
    htmlElement.setAttribute('data-color-mode', resolvedMode);
    htmlElement.style.colorScheme = dark ? 'dark' : 'light';
  }

  private applyThemePackAttribute(pack: ThemePackId): void {
    this.document.documentElement.setAttribute('data-theme-pack', pack);
  }

  private applyAccentAttribute(accent: AccentPalette): void {
    this.document.documentElement.setAttribute('data-accent', accent);
  }

  private applyReducedMotionAttribute(mode: ReducedMotionPreference): void {
    const htmlElement = this.document.documentElement;
    if (mode === 'reduce') {
      htmlElement.setAttribute('data-reduced-motion', 'reduce');
    } else {
      htmlElement.removeAttribute('data-reduced-motion');
    }
  }

  private persistValue(key: string, value: string, label: string): void {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      console.warn(`[ThemeService] Failed to persist ${label} to localStorage:`, error);
    }
  }

  private getSavedTheme(): ThemeMode | null {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved && VALID_THEME_MODES.has(saved) ? (saved as ThemeMode) : null;
    } catch (error) {
      console.warn('[ThemeService] Failed to retrieve theme from localStorage:', error);
      return null;
    }
  }

  private getSavedThemePack(): ThemePackId | null {
    try {
      const saved = localStorage.getItem(THEME_PACK_STORAGE_KEY);
      return isThemePackId(saved) ? saved : null;
    } catch (error) {
      console.warn('[ThemeService] Failed to retrieve theme pack from localStorage:', error);
      return null;
    }
  }

  private getSavedAccent(): AccentPalette | null {
    try {
      const saved = localStorage.getItem(ACCENT_STORAGE_KEY);
      return saved && VALID_ACCENTS.has(saved) ? (saved as AccentPalette) : null;
    } catch (error) {
      console.warn('[ThemeService] Failed to retrieve accent from localStorage:', error);
      return null;
    }
  }
}
