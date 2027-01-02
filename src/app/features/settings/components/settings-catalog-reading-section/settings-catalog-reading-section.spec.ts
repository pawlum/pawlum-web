import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { ConfirmDialogService } from '../../../../core/services/confirm-dialog.service';
import { StorageAdapterService } from '../../../../core/services/storage-adapter.service';
import { CatalogFilterService } from '../../../books/services/catalog-filter.service';
import { ReadingStatsService } from '@domain/books/services/reading-stats.service';
import {
  SETTINGS_SEARCH_ENTRIES,
  filterSettingsSearchEntries,
} from '../../models/settings-navigation.model';
import { SettingsCatalogReadingSectionComponent } from './settings-catalog-reading-section';

describe('SettingsCatalogReadingSectionComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [SettingsCatalogReadingSectionComponent],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should update default catalog view mode and sort order via CatalogFilterService', () => {
    const fixture = TestBed.createComponent(SettingsCatalogReadingSectionComponent);
    const catalogFilter = TestBed.inject(CatalogFilterService);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const viewSelect = root.querySelector('#settings-default-view') as HTMLButtonElement;
    viewSelect.click();
    fixture.detectChanges();
    (
      root.querySelector(
        '#settings-default-view-listbox [role="option"][data-value="compact"]'
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(catalogFilter.viewMode()).toBe('compact');

    const sortSelect = root.querySelector('#settings-default-sort') as HTMLButtonElement;
    sortSelect.click();
    fixture.detectChanges();
    (
      root.querySelector(
        '#settings-default-sort-listbox [role="option"][data-value="rating-desc"]'
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(catalogFilter.sortOption()).toBe('rating-desc');
  });

  it('should toggle card visibility, book defaults, and reading time tracking without retired quickPageStep control', () => {
    const fixture = TestBed.createComponent(SettingsCatalogReadingSectionComponent);
    const appPreferences = TestBed.inject(AppPreferencesService);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-setting-id="pref-quick-page-step"]')).toBeNull();

    const actionsSwitch = root.querySelector(
      '[data-testid="toggle-card-actions"]'
    ) as HTMLButtonElement;
    expect(actionsSwitch.getAttribute('role')).toBe('switch');
    expect(actionsSwitch.getAttribute('aria-checked')).toBe('true');
    actionsSwitch.click();
    fixture.detectChanges();
    expect(appPreferences.showCardQuickActions()).toBe(false);
    expect(actionsSwitch.getAttribute('aria-checked')).toBe('false');

    const progressSwitch = root.querySelector(
      '[data-testid="toggle-card-progress"]'
    ) as HTMLButtonElement;
    progressSwitch.click();
    fixture.detectChanges();
    expect(appPreferences.showCardProgressBar()).toBe(false);

    const formatSelect = root.querySelector('#settings-default-format') as HTMLButtonElement;
    formatSelect.click();
    fixture.detectChanges();
    (
      root.querySelector(
        '#settings-default-format-listbox [role="option"][data-value="ebook"]'
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(appPreferences.defaultBookFormat()).toBe('ebook');

    const statusSelect = root.querySelector('#settings-default-status') as HTMLButtonElement;
    statusSelect.click();
    fixture.detectChanges();
    (
      root.querySelector(
        '#settings-default-status-listbox [role="option"][data-value="reading"]'
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(appPreferences.defaultBookStatus()).toBe('reading');

    const trackTimeSwitch = root.querySelector(
      '[data-testid="toggle-track-reading-time"]'
    ) as HTMLButtonElement;
    trackTimeSwitch.click();
    fixture.detectChanges();
    expect(appPreferences.trackReadingTime()).toBe(false);
  });

  it('should toggle individual confirmation prompts and restore all suppressed confirmations', () => {
    const storage = TestBed.inject(StorageAdapterService);
    storage.setConfirmSuppressed('deleteReadingLog', true);

    const fixture = TestBed.createComponent(SettingsCatalogReadingSectionComponent);
    const confirmDialogService = TestBed.inject(ConfirmDialogService);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const deleteToggle = root.querySelector(
      '[data-testid="toggle-confirm-deleteReadingLog"]'
    ) as HTMLButtonElement;
    const unlinkToggle = root.querySelector(
      '[data-testid="toggle-confirm-unlinkSagaBook"]'
    ) as HTMLButtonElement;

    expect(deleteToggle.getAttribute('aria-checked')).toBe('false');
    expect(unlinkToggle.getAttribute('aria-checked')).toBe('true');

    unlinkToggle.click();
    fixture.detectChanges();
    expect(confirmDialogService.isSuppressed('unlinkSagaBook')).toBe(true);

    const resetBtn = root.querySelector(
      '[data-testid="reset-suppressed-confirms-btn"]'
    ) as HTMLButtonElement;
    expect(resetBtn).not.toBeNull();
    resetBtn.click();
    fixture.detectChanges();

    expect(confirmDialogService.suppressedKeys()).toEqual([]);
    expect(root.querySelector('[data-testid="reset-suppressed-confirms-btn"]')).toBeNull();
  });

  it('should switch analytics layout presets and reset to editorial default', () => {
    const fixture = TestBed.createComponent(SettingsCatalogReadingSectionComponent);
    const appPreferences = TestBed.inject(AppPreferencesService);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const presetSelect = root.querySelector(
      '[data-testid="analytics-preset-select"]'
    ) as HTMLButtonElement;

    expect(presetSelect.getAttribute('data-value')).toBe('editorial');
    expect(root.querySelector('[data-testid="reset-analytics-layout-btn"]')).toBeNull();

    presetSelect.click();
    fixture.detectChanges();
    (
      root.querySelector(
        '#settings-analytics-preset-listbox [role="option"][data-value="minimalist"]'
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(appPreferences.analyticsLayout().preset).toBe('minimalist');
    const resetBtn = root.querySelector(
      '[data-testid="reset-analytics-layout-btn"]'
    ) as HTMLButtonElement;
    expect(resetBtn).not.toBeNull();

    resetBtn.click();
    fixture.detectChanges();

    expect(appPreferences.analyticsLayout().preset).toBe('editorial');
    expect(root.querySelector('[data-testid="reset-analytics-layout-btn"]')).toBeNull();
  });

  it('should update eBook policies and default reader appearance controls', () => {
    const fixture = TestBed.createComponent(SettingsCatalogReadingSectionComponent);
    const appPreferences = TestBed.inject(AppPreferencesService);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    const mergeSelect = root.querySelector(
      '[data-testid="ebook-merge-policy-select"]'
    ) as HTMLButtonElement;
    mergeSelect.click();
    fixture.detectChanges();
    (
      root.querySelector(
        '#settings-ebook-merge-policy-listbox [role="option"][data-value="never"]'
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(appPreferences.ebookMetadataMergePolicy()).toBe('never');

    const preservePagesBtn = root.querySelector(
      '[data-testid="toggle-ebook-preserve-physical-pages"]'
    ) as HTMLButtonElement;
    preservePagesBtn.click();
    fixture.detectChanges();
    expect(appPreferences.ebookPreservePhysicalPages()).toBe(false);

    const autoLogBtn = root.querySelector(
      '[data-testid="toggle-ebook-auto-log-sessions"]'
    ) as HTMLButtonElement;
    autoLogBtn.click();
    fixture.detectChanges();
    expect(appPreferences.ebookAutoLogSessions()).toBe(false);

    const themeSelect = root.querySelector(
      '[data-testid="reader-theme-select"]'
    ) as HTMLButtonElement;
    themeSelect.click();
    fixture.detectChanges();
    (
      root.querySelector(
        '#settings-reader-theme-listbox [role="option"][data-value="night"]'
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(appPreferences.readerPreferences().theme).toBe('night');

    const fontSizeInput = root.querySelector(
      '[data-testid="reader-font-size-range"]'
    ) as HTMLInputElement;
    fontSizeInput.value = '22';
    fontSizeInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(appPreferences.readerPreferences().fontSizePx).toBe(22);

    const resetReaderBtn = root.querySelector(
      '[data-testid="reset-reader-preferences-btn"]'
    ) as HTMLButtonElement;
    resetReaderBtn.click();
    fixture.detectChanges();
    expect(appPreferences.readerPreferences().theme).toBe('paper');
    expect(appPreferences.readerPreferences().fontSizePx).toBe(18);
  });

  it('should apply semantic CSS design tokens for section rhythm, card padding, and select label gaps', () => {
    const fixture = TestBed.createComponent(SettingsCatalogReadingSectionComponent);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.classList.contains('gap-[var(--space-section-gap)]')).toBe(true);

    const sections = Array.from(root.querySelectorAll('section'));
    expect(sections.length).toBeGreaterThan(0);
    for (const section of sections) {
      expect(section.classList.contains('p-[var(--space-card-padding)]')).toBe(true);
      expect(section.classList.contains('rounded-[var(--radius-card)]')).toBe(true);
      expect(section.classList.contains('gap-[var(--space-group-gap)]')).toBe(true);
    }

    const themeLabel = root.querySelector('#settings-reader-theme-label') as HTMLElement;
    expect(themeLabel.parentElement?.classList.contains('gap-[var(--space-field-gap)]')).toBe(true);
  });

  it('should load, validate, and persist inline annual reading goals via ReadingStatsService', () => {
    const fixture = TestBed.createComponent(SettingsCatalogReadingSectionComponent);
    const readingStats = TestBed.inject(ReadingStatsService);
    const initialGoals = readingStats.goals();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const booksInput = root.querySelector(
      '[data-testid="settings-goal-books-input"]'
    ) as HTMLInputElement;
    const pagesInput = root.querySelector(
      '[data-testid="settings-goal-pages-input"]'
    ) as HTMLInputElement;
    const saveBtn = root.querySelector(
      '[data-testid="settings-goal-save-btn"]'
    ) as HTMLButtonElement;

    expect(booksInput.value).toBe(String(initialGoals.targetBooks));
    expect(pagesInput.value).toBe(String(initialGoals.targetPages));
    expect(saveBtn.disabled).toBe(true);

    // Out-of-bounds value disables save
    booksInput.value = '0';
    booksInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(booksInput.getAttribute('aria-invalid')).toBe('true');
    expect(saveBtn.disabled).toBe(true);

    // Valid updated values enable save and persist on click
    booksInput.value = '40';
    booksInput.dispatchEvent(new Event('input'));
    pagesInput.value = '12.500';
    pagesInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(saveBtn.disabled).toBe(false);

    saveBtn.click();
    fixture.detectChanges();

    expect(readingStats.goals().targetBooks).toBe(40);
    expect(readingStats.goals().targetPages).toBe(12500);
    expect(saveBtn.disabled).toBe(true);
  });

  it('should resolve annual reading goals section in SETTINGS_SEARCH_ENTRIES for Spanish and English queries', () => {
    const esMatches = filterSettingsSearchEntries(SETTINGS_SEARCH_ENTRIES, 'metas');
    const enMatches = filterSettingsSearchEntries(SETTINGS_SEARCH_ENTRIES, 'goals');

    expect(
      esMatches.some((e) => e.settingId === 'settings-section-annual-goals' && e.tab === 'catalog')
    ).toBe(true);
    expect(
      enMatches.some((e) => e.settingId === 'settings-section-annual-goals' && e.tab === 'catalog')
    ).toBe(true);
  });

  it('should render Explore controls, persist toggles, and match SETTINGS_SEARCH_ENTRIES', () => {
    const appPreferences = TestBed.inject(AppPreferencesService);
    const fixture = TestBed.createComponent(SettingsCatalogReadingSectionComponent);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const toggleBtn = root.querySelector(
      '[data-testid="toggle-explore-recommendations"]'
    ) as HTMLButtonElement;
    const clearBtn = root.querySelector(
      '[data-testid="explore-clear-cache-btn"]'
    ) as HTMLButtonElement;
    expect(toggleBtn).not.toBeNull();
    expect(clearBtn).not.toBeNull();
    expect(appPreferences.exploreRecommendationsEnabled()).toBe(true);

    toggleBtn.click();
    fixture.detectChanges();
    expect(appPreferences.exploreRecommendationsEnabled()).toBe(false);

    for (const query of [
      'explore',
      'explorar',
      'descubrir',
      'recommendations',
      'recomendaciones',
      'trending',
      'novedades',
    ]) {
      const matches = filterSettingsSearchEntries(SETTINGS_SEARCH_ENTRIES, query);
      expect(
        matches.some((entry) => entry.tab === 'catalog' && entry.id.startsWith('explore'))
      ).toBe(true);
    }
  });

  it('should render Audiobook playback preferences, persist updates, reset defaults, and match SETTINGS_SEARCH_ENTRIES', () => {
    const appPreferences = TestBed.inject(AppPreferencesService);
    const fixture = TestBed.createComponent(SettingsCatalogReadingSectionComponent);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const section = root.querySelector('[data-setting-id="pref-audiobook-playback"]');
    expect(section).not.toBeNull();

    const speedInput = root.querySelector(
      '[data-testid="audiobook-default-speed-range"]'
    ) as HTMLInputElement;
    speedInput.value = '1.5';
    speedInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(appPreferences.audiobookDefaultSpeed()).toBe(1.5);

    const rewindInput = root.querySelector(
      '[data-testid="audiobook-auto-rewind-range"]'
    ) as HTMLInputElement;
    rewindInput.value = '10';
    rewindInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(appPreferences.audiobookAutoRewindSeconds()).toBe(10);

    const skipBackSelect = root.querySelector(
      '[data-testid="audiobook-skip-backward-select"]'
    ) as HTMLButtonElement;
    skipBackSelect.click();
    fixture.detectChanges();
    (
      root.querySelector(
        '#settings-audiobook-skip-backward-listbox [role="option"][data-value="30"]'
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(appPreferences.audiobookSkipBackwardSeconds()).toBe(30);

    const autoLogSwitch = root.querySelector(
      '[data-testid="toggle-audiobook-auto-log-sessions"]'
    ) as HTMLButtonElement;
    autoLogSwitch.click();
    fixture.detectChanges();
    expect(appPreferences.audiobookAutoLogSessions()).toBe(false);

    const syncSwitch = root.querySelector(
      '[data-testid="toggle-audiobook-sync-with-ebook"]'
    ) as HTMLButtonElement;
    syncSwitch.click();
    fixture.detectChanges();
    expect(appPreferences.audiobookSyncWithEbook()).toBe(false);

    const resetBtn = root.querySelector(
      '[data-testid="reset-audiobook-preferences-btn"]'
    ) as HTMLButtonElement;
    resetBtn.click();
    fixture.detectChanges();
    expect(appPreferences.audiobookDefaultSpeed()).toBe(1.0);
    expect(appPreferences.audiobookSkipBackwardSeconds()).toBe(15);
    expect(appPreferences.audiobookSkipForwardSeconds()).toBe(30);
    expect(appPreferences.audiobookAutoRewindSeconds()).toBe(5);
    expect(appPreferences.audiobookAutoLogSessions()).toBe(true);
    expect(appPreferences.audiobookSyncWithEbook()).toBe(true);

    for (const query of [
      'audiobook',
      'audiolibro',
      'sleep timer',
      'playback speed',
      'media session',
    ]) {
      const matches = filterSettingsSearchEntries(SETTINGS_SEARCH_ENTRIES, query);
      expect(
        matches.some((entry) => entry.tab === 'catalog' && entry.id === 'audiobook-playback')
      ).toBe(true);
    }
  });
});
