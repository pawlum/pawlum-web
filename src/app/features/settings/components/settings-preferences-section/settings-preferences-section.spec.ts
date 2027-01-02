import { TestBed } from '@angular/core/testing';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { DockPositionService } from '../../../../core/services/dock-position.service';
import { ACCENT_PALETTES, ThemeService } from '../../../../core/services/theme.service';
import {
  SETTINGS_SEARCH_ENTRIES,
  filterSettingsSearchEntries,
} from '../../models/settings-navigation.model';
import { SettingsPreferencesSectionComponent } from './settings-preferences-section';

describe('SettingsPreferencesSectionComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    await TestBed.configureTestingModule({
      imports: [SettingsPreferencesSectionComponent],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('should render Spanish preferences copy by default and switch interface language dynamically', async () => {
    const fixture = TestBed.createComponent(SettingsPreferencesSectionComponent);
    const i18n = TestBed.inject(I18nService);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#settings-preferences-heading')?.textContent?.trim()).toBe(
      'Preferencias de interfaz'
    );

    const select = root.querySelector('#settings-language') as HTMLButtonElement;
    expect(select.getAttribute('data-value')).toBe('es');

    select.click();
    fixture.detectChanges();
    const enOpt = root.querySelector(
      '#settings-language-listbox [role="option"][data-value="en"]'
    ) as HTMLButtonElement;
    enOpt.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(i18n.locale()).toBe('en');
    });
    expect(root.querySelector('#settings-preferences-heading')?.textContent?.trim()).toBe(
      'Interface preferences'
    );
  });

  it('should toggle theme between light and dark with accessible aria-pressed state', () => {
    const fixture = TestBed.createComponent(SettingsPreferencesSectionComponent);
    const themeService = TestBed.inject(ThemeService);
    themeService.setTheme('light');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const lightBtn = root.querySelector('[data-testid="theme-light-btn"]') as HTMLButtonElement;
    const darkBtn = root.querySelector('[data-testid="theme-dark-btn"]') as HTMLButtonElement;

    expect(lightBtn.getAttribute('aria-pressed')).toBe('true');
    expect(darkBtn.getAttribute('aria-pressed')).toBe('false');

    darkBtn.click();
    fixture.detectChanges();

    expect(themeService.isDark()).toBe(true);
    expect(lightBtn.getAttribute('aria-pressed')).toBe('false');
    expect(darkBtn.getAttribute('aria-pressed')).toBe('true');

    lightBtn.click();
    fixture.detectChanges();

    expect(themeService.isDark()).toBe(false);
    expect(lightBtn.getAttribute('aria-pressed')).toBe('true');
    expect(darkBtn.getAttribute('aria-pressed')).toBe('false');
  });

  it('should toggle adaptive cover tinting and reduced motion preference via AppPreferencesService', () => {
    const fixture = TestBed.createComponent(SettingsPreferencesSectionComponent);
    const appPreferences = TestBed.inject(AppPreferencesService);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const tintSwitch = host.querySelector(
      '[data-testid="toggle-adaptive-tint"]'
    ) as HTMLButtonElement;
    expect(tintSwitch).not.toBeNull();
    expect(tintSwitch.getAttribute('role')).toBe('switch');
    expect(tintSwitch.getAttribute('aria-checked')).toBe('true');

    tintSwitch.click();
    fixture.detectChanges();
    expect(appPreferences.adaptiveCoverTint()).toBe(false);
    expect(tintSwitch.getAttribute('aria-checked')).toBe('false');

    const recallSwitch = host.querySelector(
      '[data-testid="toggle-dashboard-quote-recall"]'
    ) as HTMLButtonElement;
    expect(recallSwitch).not.toBeNull();
    expect(recallSwitch.getAttribute('role')).toBe('switch');
    expect(recallSwitch.getAttribute('aria-checked')).toBe('true');
    recallSwitch.click();
    fixture.detectChanges();
    expect(appPreferences.showDashboardQuoteRecall()).toBe(false);
    expect(recallSwitch.getAttribute('aria-checked')).toBe('false');

    const reduceBtn = host.querySelector(
      '[data-testid="reduced-motion-reduce-btn"]'
    ) as HTMLButtonElement;
    const systemBtn = host.querySelector(
      '[data-testid="reduced-motion-system-btn"]'
    ) as HTMLButtonElement;
    expect(systemBtn.getAttribute('aria-pressed')).toBe('true');

    reduceBtn.click();
    fixture.detectChanges();
    expect(appPreferences.reducedMotion()).toBe('reduce');
    expect(reduceBtn.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.getAttribute('data-reduced-motion')).toBe('reduce');
  });

  it('should render vertical editorial rows, equal-width theme controls, 5-column accent grid, and spacious dock selectors', () => {
    const fixture = TestBed.createComponent(SettingsPreferencesSectionComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.classList.contains('block')).toBe(true);

    const stack = host.querySelector('.divide-y.divide-subtle') as HTMLElement;
    expect(stack).toBeTruthy();

    const labels = Array.from(host.querySelectorAll('.field-label')) as HTMLElement[];
    expect(labels).toHaveLength(2);
    for (const label of labels) {
      expect(label.classList.contains('truncate')).toBe(true);
    }

    const languageSelect = host.querySelector('#settings-language') as HTMLButtonElement;
    const themeGroup = host.querySelector(
      '[role="group"][aria-labelledby="settings-theme-label"]'
    ) as HTMLElement;

    for (const control of [languageSelect]) {
      expect(control).toBeTruthy();
      expect(
        control.classList.contains('h-11') ||
          control.classList.contains('min-h-[44px]') ||
          control.classList.contains('min-h-[var(--control-height-md)]')
      ).toBe(true);
    }

    expect(themeGroup.classList.contains('sm:grid-cols-4')).toBe(true);
    const themeButtons = Array.from(themeGroup.querySelectorAll('button'));
    expect(themeButtons).toHaveLength(4);
    for (const btn of themeButtons) {
      expect(btn.classList.contains('min-w-0')).toBe(true);
      expect(btn.classList.contains('flex-1')).toBe(true);
      expect(btn.classList.contains('min-h-[44px]')).toBe(true);
    }

    const accentGroup = host.querySelector(
      '[role="group"][aria-labelledby="settings-accent-label"]'
    ) as HTMLElement;
    expect(accentGroup.classList.contains('lg:grid-cols-5')).toBe(true);
    const swatchIds = Array.from(accentGroup.querySelectorAll('button')).map((btn) =>
      btn.getAttribute('data-testid')
    );
    expect(swatchIds).toEqual([
      'accent-swatch-blue',
      'accent-swatch-indigo',
      'accent-swatch-emerald',
      'accent-swatch-amber',
      'accent-swatch-rose',
    ]);

    const desktopDockGroup = host.querySelector(
      '[role="group"][aria-labelledby="settings-desktop-dock-label"]'
    ) as HTMLElement;
    expect(desktopDockGroup.classList.contains('lg:grid-cols-4')).toBe(true);
    expect(desktopDockGroup.querySelectorAll('button')).toHaveLength(4);
  });

  it('should switch theme mode to system and update accent palette via ThemeService', () => {
    const fixture = TestBed.createComponent(SettingsPreferencesSectionComponent);
    const themeService = TestBed.inject(ThemeService);
    themeService.setTheme('dark');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const systemBtn = host.querySelector('[data-testid="theme-system-btn"]') as HTMLButtonElement;
    expect(systemBtn).not.toBeNull();

    systemBtn.click();
    fixture.detectChanges();
    expect(themeService.themeMode()).toBe('system');
    expect(systemBtn.getAttribute('aria-pressed')).toBe('true');

    for (const palette of ACCENT_PALETTES) {
      const swatchBtn = host.querySelector(
        `[data-testid="accent-swatch-${palette}"]`
      ) as HTMLButtonElement;
      expect(swatchBtn).not.toBeNull();
      swatchBtn.click();
      fixture.detectChanges();
      expect(themeService.accent()).toBe(palette);
      expect(swatchBtn.getAttribute('aria-pressed')).toBe('true');
      expect(document.documentElement.getAttribute('data-accent')).toBe(palette);
    }
  });

  it('should update desktop and mobile dock positions via DockPositionService', () => {
    const fixture = TestBed.createComponent(SettingsPreferencesSectionComponent);
    const dockService = TestBed.inject(DockPositionService);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    for (const pos of ['right', 'top', 'bottom', 'left'] as const) {
      const btn = host.querySelector(`[data-testid="dock-desktop-${pos}"]`) as HTMLButtonElement;
      expect(btn).not.toBeNull();
      btn.click();
      fixture.detectChanges();
      expect(dockService.desktopPosition()).toBe(pos);
      expect(btn.getAttribute('aria-pressed')).toBe('true');
    }

    for (const pos of ['top', 'bottom'] as const) {
      const btn = host.querySelector(`[data-testid="dock-mobile-${pos}"]`) as HTMLButtonElement;
      expect(btn).not.toBeNull();
      btn.click();
      fixture.detectChanges();
      expect(dockService.mobilePosition()).toBe(pos);
      expect(btn.getAttribute('aria-pressed')).toBe('true');
    }
  });

  it('should switch content width between standard, wide, and fluid via AppPreferencesService', () => {
    const fixture = TestBed.createComponent(SettingsPreferencesSectionComponent);
    const appPreferences = TestBed.inject(AppPreferencesService);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const standardBtn = host.querySelector(
      '[data-testid="content-width-standard-btn"]'
    ) as HTMLButtonElement;
    const wideBtn = host.querySelector(
      '[data-testid="content-width-wide-btn"]'
    ) as HTMLButtonElement;
    const fluidBtn = host.querySelector(
      '[data-testid="content-width-fluid-btn"]'
    ) as HTMLButtonElement;

    expect(standardBtn.getAttribute('aria-pressed')).toBe('true');
    expect(wideBtn.getAttribute('aria-pressed')).toBe('false');
    expect(fluidBtn.getAttribute('aria-pressed')).toBe('false');

    wideBtn.click();
    fixture.detectChanges();
    expect(appPreferences.contentWidth()).toBe('wide');
    expect(wideBtn.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.getAttribute('data-content-width')).toBe('wide');
    expect(document.documentElement.style.getPropertyValue('--page-max-width')).toBe('2048px');

    fluidBtn.click();
    fixture.detectChanges();
    expect(appPreferences.contentWidth()).toBe('fluid');
    expect(fluidBtn.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.getAttribute('data-content-width')).toBe('fluid');
    expect(document.documentElement.style.getPropertyValue('--page-max-width')).toBe('100%');
  });

  it('should render all 3 theme pack cards, switch themePack, and select Pure AMOLED mode', () => {
    const fixture = TestBed.createComponent(SettingsPreferencesSectionComponent);
    const themeService = TestBed.inject(ThemeService);
    themeService.reset();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const radioGroup = host.querySelector(
      '[role="radiogroup"][aria-labelledby="settings-theme-pack-label"]'
    ) as HTMLElement;
    expect(radioGroup).not.toBeNull();

    const editorialBtn = host.querySelector(
      '[data-testid="theme-pack-editorial-btn"]'
    ) as HTMLButtonElement;
    const minimalBtn = host.querySelector(
      '[data-testid="theme-pack-minimal-btn"]'
    ) as HTMLButtonElement;
    const felineBtn = host.querySelector(
      '[data-testid="theme-pack-feline-btn"]'
    ) as HTMLButtonElement;

    expect(felineBtn.getAttribute('aria-checked')).toBe('true');
    expect(editorialBtn.getAttribute('aria-checked')).toBe('false');
    expect(minimalBtn.getAttribute('aria-checked')).toBe('false');
    expect(host.querySelector('[data-testid="accent-default-dot-amber"]')).not.toBeNull();

    editorialBtn.click();
    fixture.detectChanges();
    expect(themeService.themePack()).toBe('editorial');
    expect(document.documentElement.getAttribute('data-theme-pack')).toBe('editorial');
    expect(editorialBtn.getAttribute('aria-checked')).toBe('true');
    expect(felineBtn.getAttribute('aria-checked')).toBe('false');
    expect(host.querySelector('[data-testid="accent-default-dot-blue"]')).not.toBeNull();

    minimalBtn.click();
    fixture.detectChanges();
    expect(themeService.themePack()).toBe('minimal');
    expect(document.documentElement.getAttribute('data-theme-pack')).toBe('minimal');
    expect(minimalBtn.getAttribute('aria-checked')).toBe('true');
    expect(host.querySelector('[data-testid="accent-default-dot-indigo"]')).not.toBeNull();

    const amoledBtn = host.querySelector('[data-testid="theme-amoled-btn"]') as HTMLButtonElement;
    expect(amoledBtn).not.toBeNull();
    amoledBtn.click();
    fixture.detectChanges();
    expect(themeService.themeMode()).toBe('amoled');
    expect(themeService.isAmoled()).toBe(true);
    expect(document.documentElement.getAttribute('data-color-mode')).toBe('amoled');
    expect(amoledBtn.getAttribute('aria-pressed')).toBe('true');
  });

  it('should match bilingual settings search queries for amoled, felino, minimal, and tema', () => {
    for (const query of ['amoled', 'felino', 'minimal', 'tema']) {
      const results = filterSettingsSearchEntries(SETTINGS_SEARCH_ENTRIES, query);
      expect(results.length).toBeGreaterThan(0);
    }

    const themePackIds = filterSettingsSearchEntries(SETTINGS_SEARCH_ENTRIES, 'felino').map(
      (entry) => entry.settingId
    );
    expect(themePackIds).toContain('pref-theme-pack');

    const amoledIds = filterSettingsSearchEntries(SETTINGS_SEARCH_ENTRIES, 'amoled').map(
      (entry) => entry.settingId
    );
    expect(amoledIds).toContain('pref-theme');

    const topHeaderIds = filterSettingsSearchEntries(SETTINGS_SEARCH_ENTRIES, 'barra superior').map(
      (entry) => entry.settingId
    );
    expect(topHeaderIds).toContain('pref-top-header');
  });

  it('should toggle showTopHeader preference via the settings switch', () => {
    const fixture = TestBed.createComponent(SettingsPreferencesSectionComponent);
    const appPreferences = TestBed.inject(AppPreferencesService);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const headerSwitch = host.querySelector(
      '[data-testid="toggle-top-header"]'
    ) as HTMLButtonElement;
    expect(headerSwitch).not.toBeNull();
    expect(headerSwitch.getAttribute('role')).toBe('switch');
    expect(headerSwitch.getAttribute('aria-checked')).toBe('true');

    headerSwitch.click();
    fixture.detectChanges();
    expect(appPreferences.showTopHeader()).toBe(false);
    expect(headerSwitch.getAttribute('aria-checked')).toBe('false');
  });

  it('should switch modalDrawerSide between auto, right, and left and match search entries', () => {
    const fixture = TestBed.createComponent(SettingsPreferencesSectionComponent);
    const appPreferences = TestBed.inject(AppPreferencesService);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const autoBtn = host.querySelector(
      '[data-testid="settings-drawer-side-auto"]'
    ) as HTMLButtonElement;
    const rightBtn = host.querySelector(
      '[data-testid="settings-drawer-side-right"]'
    ) as HTMLButtonElement;
    const leftBtn = host.querySelector(
      '[data-testid="settings-drawer-side-left"]'
    ) as HTMLButtonElement;

    expect(autoBtn).not.toBeNull();
    expect(rightBtn).not.toBeNull();
    expect(leftBtn).not.toBeNull();
    expect(autoBtn.classList.contains('min-h-[44px]')).toBe(true);
    expect(rightBtn.classList.contains('min-h-[44px]')).toBe(true);
    expect(leftBtn.classList.contains('min-h-[44px]')).toBe(true);

    expect(autoBtn.getAttribute('aria-pressed')).toBe('true');
    expect(rightBtn.getAttribute('aria-pressed')).toBe('false');
    expect(leftBtn.getAttribute('aria-pressed')).toBe('false');

    leftBtn.click();
    fixture.detectChanges();
    expect(appPreferences.modalDrawerSide()).toBe('left');
    expect(leftBtn.getAttribute('aria-pressed')).toBe('true');
    expect(autoBtn.getAttribute('aria-pressed')).toBe('false');

    rightBtn.click();
    fixture.detectChanges();
    expect(appPreferences.modalDrawerSide()).toBe('right');
    expect(rightBtn.getAttribute('aria-pressed')).toBe('true');
    expect(leftBtn.getAttribute('aria-pressed')).toBe('false');

    for (const query of ['drawer', 'panel lateral', 'modales', 'lado', 'sheet']) {
      const settingIds = filterSettingsSearchEntries(SETTINGS_SEARCH_ENTRIES, query).map(
        (entry) => entry.settingId
      );
      expect(settingIds).toContain('pref-modal-drawer-side');
    }
  });
});
