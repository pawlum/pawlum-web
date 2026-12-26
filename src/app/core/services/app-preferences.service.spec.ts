import { TestBed } from '@angular/core/testing';
import { DEFAULT_APP_PREFERENCES } from '../models/app-preferences.model';
import { parseAppPreferences } from '../schemas/app-preferences.schema';
import { AppPreferencesService } from './app-preferences.service';
import { StorageAdapterService } from './storage-adapter.service';

describe('AppPreferencesService', () => {
  let service: AppPreferencesService;
  let storage: StorageAdapterService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    storage = TestBed.inject(StorageAdapterService);
    service = TestBed.inject(AppPreferencesService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('initializes with default preferences when storage is empty', () => {
    expect(service.preferences()).toEqual(DEFAULT_APP_PREFERENCES);
    expect(service.adaptiveCoverTint()).toBe(true);
    expect(service.reducedMotion()).toBe('system');
    expect(service.readingFamiliarMode()).toBe('auto');
    expect(service.readingFamiliarCollapsed()).toBe(false);
    expect(service.ratingReminderInterval()).toBe('1d');
    expect(service.enabledMetadataProviders()).toEqual([
      'googlebooks',
      'openlibrary',
      'applebooks',
      'wikidata',
      'archive',
    ]);
    expect(service.isBackupOverdue()).toBe(true);
  });

  it('persists and validates ratingReminderInterval', () => {
    service.setRatingReminderInterval('7d');
    expect(service.ratingReminderInterval()).toBe('7d');
    expect(parseAppPreferences({ ratingReminderInterval: 'invalid' }).ratingReminderInterval).toBe(
      '1d'
    );
  });

  it('persists updates to StorageAdapterService and hydrates on fresh service', () => {
    service.updatePreferences({
      adaptiveCoverTint: false,
      reducedMotion: 'reduce',
      offlineMode: true,
    });

    expect(service.adaptiveCoverTint()).toBe(false);
    expect(service.reducedMotion()).toBe('reduce');
    expect(service.offlineMode()).toBe(true);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const freshService = TestBed.inject(AppPreferencesService);
    expect(freshService.adaptiveCoverTint()).toBe(false);
    expect(freshService.reducedMotion()).toBe('reduce');
    expect(freshService.offlineMode()).toBe(true);
  });

  it('normalizes malformed storage payloads, clamps coverQuality, and completes providers', () => {
    const parsed = parseAppPreferences({
      coverQuality: 1.5,
      quickPageStep: 999,
      metadataProviders: [
        { id: 'wikidata', enabled: false },
        { id: 'wikidata', enabled: true },
        { id: 'invalid-provider', enabled: false },
      ],
    });

    expect(parsed.coverQuality).toBe(0.95);
    expect('quickPageStep' in parsed).toBe(false);
    expect(parsed.metadataProviders).toEqual([
      { id: 'wikidata', enabled: false },
      { id: 'googlebooks', enabled: true },
      { id: 'openlibrary', enabled: true },
      { id: 'applebooks', enabled: true },
      { id: 'archive', enabled: true },
    ]);

    expect(parseAppPreferences({ coverQuality: 0.1 }).coverQuality).toBe(0.5);
  });

  it('toggles and reorders metadata providers with boundary safety', () => {
    service.toggleMetadataProvider('openlibrary');
    expect(service.enabledMetadataProviders()).toEqual([
      'googlebooks',
      'applebooks',
      'wikidata',
      'archive',
    ]);

    service.moveMetadataProvider('googlebooks', 'up');
    expect(service.metadataProviders()[0].id).toBe('googlebooks');

    service.moveMetadataProvider('applebooks', 'up');
    expect(service.metadataProviders().map((p) => p.id)).toEqual([
      'googlebooks',
      'applebooks',
      'openlibrary',
      'wikidata',
      'archive',
    ]);

    service.moveMetadataProvider('archive', 'down');
    expect(service.metadataProviders()[4].id).toBe('archive');
  });

  it('computes isBackupOverdue accurately and updates on markBackupExported', () => {
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
    service.setPreference('lastBackupExportedAt', tenDaysAgo);
    expect(service.isBackupOverdue()).toBe(false);

    const thirtyOneDaysAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString();
    service.setPreference('lastBackupExportedAt', thirtyOneDaysAgo);
    expect(service.isBackupOverdue()).toBe(true);

    service.setPreference('lastBackupExportedAt', 'not-a-date');
    expect(service.isBackupOverdue()).toBe(true);

    service.markBackupExported();
    expect(service.isBackupOverdue()).toBe(false);
    expect(service.lastBackupExportedAt()).toBeTruthy();
  });

  it('supports snapshot export/restore and resetToDefaults', () => {
    service.updatePreferences({
      defaultBookFormat: 'ebook',
      coverMaxDimension: 600,
      trackReadingTime: false,
    });
    const snapshot = service.getSnapshot();

    service.resetToDefaults();
    expect(service.preferences()).toEqual(DEFAULT_APP_PREFERENCES);
    expect(localStorage.getItem(storage.appPreferencesKey)).toBeNull();

    service.restoreSnapshot(snapshot);
    expect(service.defaultBookFormat()).toBe('ebook');
    expect(service.coverMaxDimension()).toBe(600);
    expect(service.trackReadingTime()).toBe(false);
  });

  it('mutates analyticsLayout visibility, ordering, spans, presets, and reset cleanly', () => {
    expect(service.analyticsLayout().preset).toBe('editorial');
    expect(service.analyticsLayout().widgets).toHaveLength(17);

    service.setAnalyticsWidgetVisible('genre-distribution', false);
    expect(service.analyticsLayout().preset).toBe('custom');
    expect(
      service.analyticsLayout().widgets.find((w) => w.id === 'genre-distribution')?.visible
    ).toBe(false);

    // Boundary safety on move up/down
    const firstId = service.analyticsLayout().widgets[0].id;
    service.moveAnalyticsWidget(firstId, 'up');
    expect(service.analyticsLayout().widgets[0].id).toBe(firstId);

    const secondId = service.analyticsLayout().widgets[1].id;
    service.moveAnalyticsWidget(secondId, 'up');
    expect(service.analyticsLayout().widgets[0].id).toBe(secondId);

    service.moveAnalyticsWidget(secondId, 'down');
    expect(service.analyticsLayout().widgets[1].id).toBe(secondId);

    service.reorderAnalyticsWidgets(['personal-records', 'goal-projection']);
    expect(service.analyticsLayout().widgets[0].id).toBe('personal-records');
    expect(service.analyticsLayout().widgets[1].id).toBe('goal-projection');
    expect(service.analyticsLayout().widgets).toHaveLength(17);

    // Fixed-span widgets ignore span toggles, toggleable ones update
    service.setAnalyticsWidgetSpan('kpi-grid', 'compact');
    expect(service.analyticsLayout().widgets.find((w) => w.id === 'kpi-grid')?.span).toBe('full');

    service.setAnalyticsWidgetSpan('goal-projection', 'compact');
    expect(service.analyticsLayout().widgets.find((w) => w.id === 'goal-projection')?.span).toBe(
      'compact'
    );

    service.applyAnalyticsPreset('minimalist');
    expect(service.analyticsLayout().preset).toBe('minimalist');
    expect(service.analyticsLayout().widgets.filter((w) => w.visible)).toHaveLength(4);

    service.applyAnalyticsPreset('deep-data');
    expect(service.analyticsLayout().preset).toBe('deep-data');
    expect(service.analyticsLayout().widgets[1].id).toBe('genre-distribution');

    service.resetAnalyticsLayout();
    expect(service.analyticsLayout().preset).toBe('editorial');
    expect(service.analyticsLayout().widgets.every((w) => w.visible)).toBe(true);
  });

  it('persists eBook policies, clamps readerPreferences, and supports resetReaderPreferences', () => {
    expect(service.ebookMetadataMergePolicy()).toBe('ask');
    expect(service.ebookPreservePhysicalPages()).toBe(true);
    expect(service.ebookAutoLogSessions()).toBe(true);
    expect(service.readerPreferences()).toEqual(DEFAULT_APP_PREFERENCES.readerPreferences);

    service.updatePreferences({
      ebookMetadataMergePolicy: 'fill-empty',
      ebookPreservePhysicalPages: false,
      ebookAutoLogSessions: false,
    });
    expect(service.ebookMetadataMergePolicy()).toBe('fill-empty');
    expect(service.ebookPreservePhysicalPages()).toBe(false);
    expect(service.ebookAutoLogSessions()).toBe(false);

    service.updateReaderPreferences({
      theme: 'sepia',
      layout: 'scrolled',
      fontFamily: 'dyslexic',
      fontSizePx: 99,
      lineHeight: 0.5,
      marginPx: 200,
      textAlign: 'left',
      autoHideHud: false,
    });

    expect(service.readerPreferences()).toEqual({
      theme: 'sepia',
      layout: 'scrolled',
      fontFamily: 'dyslexic',
      fontSizePx: 32,
      lineHeight: 1.1,
      marginPx: 96,
      textAlign: 'left',
      autoHideHud: false,
    });

    service.resetReaderPreferences();
    expect(service.readerPreferences()).toEqual(DEFAULT_APP_PREFERENCES.readerPreferences);
  });

  it('defaults showDashboardQuoteRecall to true and persists updates', () => {
    expect(service.showDashboardQuoteRecall()).toBe(true);

    service.updatePreferences({ showDashboardQuoteRecall: false });
    expect(service.showDashboardQuoteRecall()).toBe(false);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const freshService = TestBed.inject(AppPreferencesService);
    expect(freshService.showDashboardQuoteRecall()).toBe(false);
    expect(
      parseAppPreferences({ showDashboardQuoteRecall: 'invalid' }).showDashboardQuoteRecall
    ).toBe(true);
  });

  it('defaults showDashboardDiscoveryShelf to true and persists updates', () => {
    expect(service.showDashboardDiscoveryShelf()).toBe(true);

    service.updatePreferences({ showDashboardDiscoveryShelf: false });
    expect(service.showDashboardDiscoveryShelf()).toBe(false);

    expect(
      parseAppPreferences({ showDashboardDiscoveryShelf: 'invalid' }).showDashboardDiscoveryShelf
    ).toBe(true);
  });

  it('defaults metadataAutoSyncFrequency to off and persists frequency + last run timestamp', () => {
    expect(service.metadataAutoSyncFrequency()).toBe('off');
    expect(service.lastMetadataAutoSyncAt()).toBeNull();

    service.setMetadataAutoSyncFrequency('daily');
    service.setLastMetadataAutoSyncAt('2026-12-10T08:30:00.000Z');
    expect(service.metadataAutoSyncFrequency()).toBe('daily');
    expect(service.lastMetadataAutoSyncAt()).toBe('2026-12-10T08:30:00.000Z');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const freshService = TestBed.inject(AppPreferencesService);
    expect(freshService.metadataAutoSyncFrequency()).toBe('daily');
    expect(freshService.lastMetadataAutoSyncAt()).toBe('2026-12-10T08:30:00.000Z');

    freshService.resetToDefaults();
    expect(freshService.metadataAutoSyncFrequency()).toBe('off');
    expect(freshService.lastMetadataAutoSyncAt()).toBeNull();
  });

  it('defaults readingSpeedWpm to 250, clamps bounds 80..1000, and resets cleanly', () => {
    expect(service.readingSpeedWpm()).toBe(250);
    expect(parseAppPreferences({ readingSpeedWpm: 20 }).readingSpeedWpm).toBe(80);
    expect(parseAppPreferences({ readingSpeedWpm: 2500 }).readingSpeedWpm).toBe(1000);
    expect(parseAppPreferences({ readingSpeedWpm: 'bad' }).readingSpeedWpm).toBe(250);

    service.setReadingSpeedWpm(320);
    expect(service.readingSpeedWpm()).toBe(320);

    service.setReadingSpeedWpm(5000);
    expect(service.readingSpeedWpm()).toBe(1000);

    service.resetReadingSpeedWpm();
    expect(service.readingSpeedWpm()).toBe(250);
  });

  it('defaults, validates, persists, and resets Explore discovery preferences', () => {
    expect(service.exploreRefreshFrequency()).toBe('daily');
    expect(service.exploreLanguageScope()).toBe('app');
    expect(service.exploreRecommendationsEnabled()).toBe(true);

    const invalid = parseAppPreferences({
      exploreRefreshFrequency: 'hourly',
      exploreLanguageScope: 'mars',
      exploreRecommendationsEnabled: 'yes',
    });
    expect(invalid.exploreRefreshFrequency).toBe('daily');
    expect(invalid.exploreLanguageScope).toBe('app');
    expect(invalid.exploreRecommendationsEnabled).toBe(true);

    service.updatePreferences({
      exploreRefreshFrequency: 'weekly',
      exploreLanguageScope: 'global',
      exploreRecommendationsEnabled: false,
    });
    expect(service.exploreRefreshFrequency()).toBe('weekly');
    expect(service.exploreLanguageScope()).toBe('global');
    expect(service.exploreRecommendationsEnabled()).toBe(false);

    service.resetToDefaults();
    expect(service.exploreRefreshFrequency()).toBe('daily');
    expect(service.exploreLanguageScope()).toBe('app');
    expect(service.exploreRecommendationsEnabled()).toBe(true);
  });

  it('defaults contentWidth to standard, syncs DOM attribute + CSS variable, and resets cleanly', () => {
    TestBed.flushEffects();
    expect(service.contentWidth()).toBe('standard');
    expect(document.documentElement.getAttribute('data-content-width')).toBe('standard');
    expect(document.documentElement.style.getPropertyValue('--page-max-width')).toBe('1720px');

    service.updatePreferences({ contentWidth: 'wide' });
    TestBed.flushEffects();
    expect(service.contentWidth()).toBe('wide');
    expect(document.documentElement.getAttribute('data-content-width')).toBe('wide');
    expect(document.documentElement.style.getPropertyValue('--page-max-width')).toBe('2048px');

    service.setPreference('contentWidth', 'fluid');
    TestBed.flushEffects();
    expect(service.contentWidth()).toBe('fluid');
    expect(document.documentElement.getAttribute('data-content-width')).toBe('fluid');
    expect(document.documentElement.style.getPropertyValue('--page-max-width')).toBe('100%');

    service.resetToDefaults();
    TestBed.flushEffects();
    expect(service.contentWidth()).toBe('standard');
    expect(document.documentElement.getAttribute('data-content-width')).toBe('standard');
    expect(document.documentElement.style.getPropertyValue('--page-max-width')).toBe('1720px');
  });

  it('defaults modalDrawerSide to auto, persists updates, and resets cleanly', () => {
    expect(service.modalDrawerSide()).toBe('auto');

    service.updatePreferences({ modalDrawerSide: 'left' });
    expect(service.modalDrawerSide()).toBe('left');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const freshService = TestBed.inject(AppPreferencesService);
    expect(freshService.modalDrawerSide()).toBe('left');

    freshService.setPreference('modalDrawerSide', 'right');
    expect(freshService.modalDrawerSide()).toBe('right');

    freshService.resetToDefaults();
    expect(freshService.modalDrawerSide()).toBe('auto');
  });

  it('defaults, updates, clamps, persists, and resets folder sync preferences', () => {
    expect(service.folderSyncFrequency()).toBe('off');
    expect(service.folderSyncFileStrategy()).toBe('rolling');
    expect(service.folderSyncMaxSnapshots()).toBe(5);
    expect(service.folderSyncIncludeEbooks()).toBe(false);
    expect(service.folderSyncEncryptBackups()).toBe(false);
    expect(service.lastFolderSyncAt()).toBeNull();

    service.setFolderSyncFrequency('daily');
    service.setFolderSyncFileStrategy('dated');
    service.setFolderSyncMaxSnapshots(100);
    service.setFolderSyncIncludeEbooks(true);
    service.setFolderSyncEncryptBackups(true);
    service.markFolderSyncNow('2026-12-24T10:00:00.000Z');

    expect(service.folderSyncFrequency()).toBe('daily');
    expect(service.folderSyncFileStrategy()).toBe('dated');
    expect(service.folderSyncMaxSnapshots()).toBe(30);
    expect(service.folderSyncIncludeEbooks()).toBe(true);
    expect(service.folderSyncEncryptBackups()).toBe(true);
    expect(service.lastFolderSyncAt()).toBe('2026-12-24T10:00:00.000Z');

    service.setFolderSyncMaxSnapshots(1);
    expect(service.folderSyncMaxSnapshots()).toBe(2);

    service.resetToDefaults();
    expect(service.folderSyncFrequency()).toBe('off');
    expect(service.folderSyncFileStrategy()).toBe('rolling');
    expect(service.folderSyncMaxSnapshots()).toBe(5);
    expect(service.folderSyncIncludeEbooks()).toBe(false);
    expect(service.folderSyncEncryptBackups()).toBe(false);
    expect(service.lastFolderSyncAt()).toBeNull();
  });

  it('defaults, validates, persists, and resets background task notification preferences', () => {
    expect(service.backgroundTaskAutoDismiss()).toBe('5s');
    expect(service.backgroundSystemNotifications()).toBe(false);

    const invalid = parseAppPreferences({
      backgroundTaskAutoDismiss: '30s',
      backgroundSystemNotifications: 'yes',
    });
    expect(invalid.backgroundTaskAutoDismiss).toBe('5s');
    expect(invalid.backgroundSystemNotifications).toBe(false);

    service.setBackgroundTaskAutoDismiss('10s');
    service.setBackgroundSystemNotifications(true);
    expect(service.backgroundTaskAutoDismiss()).toBe('10s');
    expect(service.backgroundSystemNotifications()).toBe(true);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const freshService = TestBed.inject(AppPreferencesService);
    expect(freshService.backgroundTaskAutoDismiss()).toBe('10s');
    expect(freshService.backgroundSystemNotifications()).toBe(true);

    freshService.setBackgroundTaskAutoDismiss('manual');
    expect(freshService.backgroundTaskAutoDismiss()).toBe('manual');

    freshService.resetToDefaults();
    expect(freshService.backgroundTaskAutoDismiss()).toBe('5s');
    expect(freshService.backgroundSystemNotifications()).toBe(false);
  });
});
