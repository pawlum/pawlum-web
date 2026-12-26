import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import {
  ANALYTICS_WIDGET_REGISTRY,
  AnalyticsBuiltinPresetId,
  AnalyticsWidgetId,
  AnalyticsWidgetSlot,
  AnalyticsWidgetSpan,
  getAnalyticsLayoutPreset,
} from '../models/analytics-layout.model';
import {
  AppPreferences,
  BackgroundTaskAutoDismiss,
  ConfigurableMetadataProvider,
  ContentWidthPreference,
  DEFAULT_APP_PREFERENCES,
  DEFAULT_AUDIOBOOK_AUTO_REWIND_SECONDS,
  DEFAULT_AUDIOBOOK_SPEED,
  DEFAULT_EBOOK_READER_PREFERENCES,
  DEFAULT_READING_SPEED_WPM,
  EbookReaderPreferences,
  FolderSyncFileStrategy,
  FolderSyncFrequency,
  MetadataAutoSyncFrequency,
  RatingReminderInterval,
} from '../models/app-preferences.model';
import {
  EffectiveKeyboardShortcuts,
  normalizeShortcutBinding,
  resolveEffectiveShortcuts,
  ShortcutActionId,
  ShortcutBinding,
} from '../models/keyboard-shortcuts.model';
import { parseAppPreferences } from '../schemas/app-preferences.schema';
import { StorageAdapterService } from './storage-adapter.service';
import { TabSyncService } from './tab-sync.service';

const BACKUP_OVERDUE_MS = 30 * 24 * 60 * 60 * 1000;

const CONTENT_WIDTH_MAX_MAP: Record<ContentWidthPreference, string> = {
  standard: '1720px',
  wide: '2048px',
  fluid: '100%',
};

@Injectable({
  providedIn: 'root',
})
export class AppPreferencesService {
  private readonly document = inject(DOCUMENT);
  private readonly storage = inject(StorageAdapterService);
  private readonly tabSync = inject(TabSyncService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _preferences = signal<AppPreferences>(
    typeof this.storage.loadAppPreferences === 'function'
      ? this.storage.loadAppPreferences()
      : parseAppPreferences(null)
  );
  readonly preferences = this._preferences.asReadonly();

  readonly themePack = computed(() => this._preferences().themePack);
  readonly adaptiveCoverTint = computed(() => this._preferences().adaptiveCoverTint);
  readonly keyboardShortcutsEnabled = computed(() => this._preferences().keyboardShortcutsEnabled);
  readonly customKeyboardShortcuts = computed(() => this._preferences().customKeyboardShortcuts);
  readonly effectiveKeyboardShortcuts = computed<EffectiveKeyboardShortcuts>(() =>
    resolveEffectiveShortcuts(this._preferences().customKeyboardShortcuts)
  );
  readonly reducedMotion = computed(() => this._preferences().reducedMotion);
  readonly contentWidth = computed(() => this._preferences().contentWidth);
  readonly modalDrawerSide = computed(() => this._preferences().modalDrawerSide);
  readonly defaultBookFormat = computed(() => this._preferences().defaultBookFormat);
  readonly defaultBookStatus = computed(() => this._preferences().defaultBookStatus);
  readonly ratingReminderInterval = computed(() => this._preferences().ratingReminderInterval);
  readonly defaultPurchaseCurrency = computed(() => this._preferences().defaultPurchaseCurrency);
  readonly showCardQuickActions = computed(() => this._preferences().showCardQuickActions);
  readonly showCardProgressBar = computed(() => this._preferences().showCardProgressBar);
  readonly showDashboardQuoteRecall = computed(() => this._preferences().showDashboardQuoteRecall);
  readonly showDashboardDiscoveryShelf = computed(
    () => this._preferences().showDashboardDiscoveryShelf
  );
  readonly showTopHeader = computed(() => this._preferences().showTopHeader);
  readonly readingFamiliarMode = computed(() => this._preferences().readingFamiliarMode);
  readonly readingFamiliarCollapsed = computed(() => this._preferences().readingFamiliarCollapsed);
  readonly trackReadingTime = computed(() => this._preferences().trackReadingTime);
  readonly readingSpeedWpm = computed(() => this._preferences().readingSpeedWpm);
  readonly offlineMode = computed(() => this._preferences().offlineMode);
  readonly metadataProviders = computed(() => this._preferences().metadataProviders);
  readonly enabledMetadataProviders = computed<ConfigurableMetadataProvider[]>(
    () =>
      this._preferences()
        .metadataProviders.filter((provider) => provider.enabled)
        .map((provider) => provider.id),
    {
      equal: (a, b) => a.length === b.length && a.every((id, index) => id === b[index]),
    }
  );
  readonly scannerPreferPhotoMode = computed(() => this._preferences().scannerPreferPhotoMode);
  readonly scannerAutoTorch = computed(() => this._preferences().scannerAutoTorch);
  readonly coverMaxDimension = computed(() => this._preferences().coverMaxDimension);
  readonly coverQuality = computed(() => this._preferences().coverQuality);
  readonly metadataSearchQuota = computed(() => this._preferences().metadataSearchQuota);
  readonly metadataAutoSyncFrequency = computed(
    () => this._preferences().metadataAutoSyncFrequency
  );
  readonly lastMetadataAutoSyncAt = computed(() => this._preferences().lastMetadataAutoSyncAt);
  readonly includePreferencesInBackup = computed(
    () => this._preferences().includePreferencesInBackup
  );
  readonly lastBackupExportedAt = computed(() => this._preferences().lastBackupExportedAt);
  readonly folderSyncFrequency = computed(() => this._preferences().folderSyncFrequency);
  readonly folderSyncFileStrategy = computed(() => this._preferences().folderSyncFileStrategy);
  readonly folderSyncMaxSnapshots = computed(() => this._preferences().folderSyncMaxSnapshots);
  readonly folderSyncIncludeEbooks = computed(() => this._preferences().folderSyncIncludeEbooks);
  readonly folderSyncIncludeAudiobooks = computed(
    () => this._preferences().folderSyncIncludeAudiobooks
  );
  readonly folderSyncEncryptBackups = computed(() => this._preferences().folderSyncEncryptBackups);
  readonly lastFolderSyncAt = computed(() => this._preferences().lastFolderSyncAt);
  readonly analyticsLayout = computed(() => this._preferences().analyticsLayout);
  readonly ebookMetadataMergePolicy = computed(() => this._preferences().ebookMetadataMergePolicy);
  readonly ebookPreservePhysicalPages = computed(
    () => this._preferences().ebookPreservePhysicalPages
  );
  readonly ebookAutoLogSessions = computed(() => this._preferences().ebookAutoLogSessions);
  readonly readerPreferences = computed(() => this._preferences().readerPreferences);
  readonly audiobookDefaultSpeed = computed(() => this._preferences().audiobookDefaultSpeed);
  readonly audiobookSkipBackwardSeconds = computed(
    () => this._preferences().audiobookSkipBackwardSeconds
  );
  readonly audiobookSkipForwardSeconds = computed(
    () => this._preferences().audiobookSkipForwardSeconds
  );
  readonly audiobookAutoRewindSeconds = computed(
    () => this._preferences().audiobookAutoRewindSeconds
  );
  readonly audiobookAutoLogSessions = computed(() => this._preferences().audiobookAutoLogSessions);
  readonly audiobookSyncWithEbook = computed(() => this._preferences().audiobookSyncWithEbook);
  readonly exploreRefreshFrequency = computed(() => this._preferences().exploreRefreshFrequency);
  readonly exploreLanguageScope = computed(() => this._preferences().exploreLanguageScope);
  readonly exploreRecommendationsEnabled = computed(
    () => this._preferences().exploreRecommendationsEnabled
  );
  readonly backgroundTaskAutoDismiss = computed(
    () => this._preferences().backgroundTaskAutoDismiss
  );
  readonly backgroundSystemNotifications = computed(
    () => this._preferences().backgroundSystemNotifications
  );

  readonly isBackupOverdue = computed(() => {
    const exportedAt = this._preferences().lastBackupExportedAt;
    if (!exportedAt) {
      return true;
    }
    const parsedTime = Date.parse(exportedAt);
    if (!Number.isFinite(parsedTime)) {
      return true;
    }
    return Date.now() - parsedTime > BACKUP_OVERDUE_MS;
  });

  constructor() {
    effect(() => {
      this.applyContentWidthToDocument(this.contentWidth());
    });
    this.tabSync.onRemoteChange(
      ['preferences', 'factoryReset'],
      () => this.rehydrateFromStorage(),
      {
        destroyRef: this.destroyRef,
      }
    );
  }

  private applyContentWidthToDocument(width: ContentWidthPreference): void {
    const root = this.document?.documentElement;
    if (!root) {
      return;
    }
    root.setAttribute('data-content-width', width);
    root.style.setProperty('--page-max-width', CONTENT_WIDTH_MAX_MAP[width]);
  }

  rehydrateFromStorage(): void {
    const loaded =
      typeof this.storage.loadAppPreferences === 'function'
        ? this.storage.loadAppPreferences()
        : parseAppPreferences(null);
    this._preferences.set(loaded);
  }

  updatePreferences(patch: Partial<AppPreferences>): void {
    const next = parseAppPreferences({
      ...this._preferences(),
      ...patch,
    });
    this._preferences.set(next);
    this.storage.saveAppPreferences(next);
    this.tabSync.notify('preferences');
  }

  setPreference<K extends keyof AppPreferences>(key: K, value: AppPreferences[K]): void {
    this.updatePreferences({ [key]: value } as Partial<AppPreferences>);
  }

  toggleMetadataProvider(id: ConfigurableMetadataProvider): void {
    const nextProviders = this._preferences().metadataProviders.map((provider) =>
      provider.id === id ? { ...provider, enabled: !provider.enabled } : provider
    );
    this.updatePreferences({ metadataProviders: nextProviders });
  }

  moveMetadataProvider(id: ConfigurableMetadataProvider, direction: 'up' | 'down'): void {
    const list = [...this._preferences().metadataProviders];
    const index = list.findIndex((provider) => provider.id === id);
    if (index === -1) {
      return;
    }
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= list.length) {
      return;
    }
    const [moved] = list.splice(index, 1);
    list.splice(targetIndex, 0, moved);
    this.updatePreferences({ metadataProviders: list });
  }

  markBackupExported(isoTimestamp: string = new Date().toISOString()): void {
    this.updatePreferences({ lastBackupExportedAt: isoTimestamp });
  }

  setFolderSyncFrequency(frequency: FolderSyncFrequency): void {
    this.updatePreferences({ folderSyncFrequency: frequency });
  }

  setRatingReminderInterval(interval: RatingReminderInterval): void {
    this.updatePreferences({ ratingReminderInterval: interval });
  }

  setBackgroundTaskAutoDismiss(mode: BackgroundTaskAutoDismiss): void {
    this.updatePreferences({ backgroundTaskAutoDismiss: mode });
  }

  setBackgroundSystemNotifications(enabled: boolean): void {
    this.updatePreferences({ backgroundSystemNotifications: enabled });
  }

  setFolderSyncFileStrategy(strategy: FolderSyncFileStrategy): void {
    this.updatePreferences({ folderSyncFileStrategy: strategy });
  }

  setFolderSyncMaxSnapshots(maxSnapshots: number): void {
    this.updatePreferences({ folderSyncMaxSnapshots: Math.round(maxSnapshots) });
  }

  setFolderSyncIncludeEbooks(include: boolean): void {
    this.updatePreferences({ folderSyncIncludeEbooks: include });
  }

  setFolderSyncIncludeAudiobooks(include: boolean): void {
    this.updatePreferences({ folderSyncIncludeAudiobooks: include });
  }

  setFolderSyncEncryptBackups(encrypt: boolean): void {
    this.updatePreferences({ folderSyncEncryptBackups: encrypt });
  }

  markFolderSyncNow(isoTimestamp: string = new Date().toISOString()): void {
    this.updatePreferences({ lastFolderSyncAt: isoTimestamp });
  }

  setMetadataAutoSyncFrequency(frequency: MetadataAutoSyncFrequency): void {
    this.updatePreferences({ metadataAutoSyncFrequency: frequency });
  }

  setLastMetadataAutoSyncAt(isoTimestamp: string | null = new Date().toISOString()): void {
    this.updatePreferences({ lastMetadataAutoSyncAt: isoTimestamp });
  }

  setAnalyticsWidgetVisible(id: AnalyticsWidgetId, visible: boolean): void {
    const nextWidgets = this._preferences().analyticsLayout.widgets.map((slot) =>
      slot.id === id ? { ...slot, visible } : slot
    );
    this.updatePreferences({
      analyticsLayout: {
        preset: 'custom',
        widgets: nextWidgets,
      },
    });
  }

  moveAnalyticsWidget(id: AnalyticsWidgetId, direction: 'up' | 'down'): void {
    const list = [...this._preferences().analyticsLayout.widgets];
    const index = list.findIndex((slot) => slot.id === id);
    if (index === -1) {
      return;
    }
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= list.length) {
      return;
    }
    const [moved] = list.splice(index, 1);
    list.splice(targetIndex, 0, moved);
    this.updatePreferences({
      analyticsLayout: {
        preset: 'custom',
        widgets: list,
      },
    });
  }

  reorderAnalyticsWidgets(orderedIds: readonly AnalyticsWidgetId[]): void {
    const currentWidgets = this._preferences().analyticsLayout.widgets;
    const slotMap = new Map<AnalyticsWidgetId, AnalyticsWidgetSlot>(
      currentWidgets.map((slot) => [slot.id, slot])
    );
    const seen = new Set<AnalyticsWidgetId>();
    const reordered: AnalyticsWidgetSlot[] = [];

    for (const id of orderedIds) {
      const slot = slotMap.get(id);
      if (slot && !seen.has(id)) {
        seen.add(id);
        reordered.push(slot);
      }
    }

    for (const slot of currentWidgets) {
      if (!seen.has(slot.id)) {
        reordered.push(slot);
      }
    }

    this.updatePreferences({
      analyticsLayout: {
        preset: 'custom',
        widgets: reordered,
      },
    });
  }

  setAnalyticsWidgetSpan(id: AnalyticsWidgetId, span: AnalyticsWidgetSpan): void {
    if (!ANALYTICS_WIDGET_REGISTRY[id].allowSpanToggle) {
      return;
    }
    const nextWidgets = this._preferences().analyticsLayout.widgets.map((slot) =>
      slot.id === id ? { ...slot, span } : slot
    );
    this.updatePreferences({
      analyticsLayout: {
        preset: 'custom',
        widgets: nextWidgets,
      },
    });
  }

  applyAnalyticsPreset(preset: AnalyticsBuiltinPresetId): void {
    this.updatePreferences({
      analyticsLayout: getAnalyticsLayoutPreset(preset),
    });
  }

  resetAnalyticsLayout(): void {
    this.applyAnalyticsPreset('editorial');
  }

  updateReaderPreferences(patch: Partial<EbookReaderPreferences>): void {
    this.updatePreferences({
      readerPreferences: {
        ...this._preferences().readerPreferences,
        ...patch,
      },
    });
  }

  resetReaderPreferences(): void {
    this.updatePreferences({
      readerPreferences: { ...DEFAULT_EBOOK_READER_PREFERENCES },
    });
  }

  resetAudiobookPreferences(): void {
    this.updatePreferences({
      audiobookDefaultSpeed: DEFAULT_AUDIOBOOK_SPEED,
      audiobookSkipBackwardSeconds: 15,
      audiobookSkipForwardSeconds: 30,
      audiobookAutoRewindSeconds: DEFAULT_AUDIOBOOK_AUTO_REWIND_SECONDS,
      audiobookAutoLogSessions: true,
      audiobookSyncWithEbook: true,
    });
  }

  setReadingSpeedWpm(wpm: number): void {
    this.updatePreferences({ readingSpeedWpm: Math.round(wpm) });
  }

  resetReadingSpeedWpm(): void {
    this.updatePreferences({ readingSpeedWpm: DEFAULT_READING_SPEED_WPM });
  }

  setKeyboardShortcut(actionId: ShortcutActionId, binding: ShortcutBinding): void {
    const next = { ...this._preferences().customKeyboardShortcuts };
    next[actionId] = normalizeShortcutBinding(binding);
    this.updatePreferences({ customKeyboardShortcuts: next });
  }

  resetKeyboardShortcut(actionId: ShortcutActionId): void {
    const next = { ...this._preferences().customKeyboardShortcuts };
    delete next[actionId];
    this.updatePreferences({ customKeyboardShortcuts: next });
  }

  resetAllKeyboardShortcuts(): void {
    this.updatePreferences({ customKeyboardShortcuts: {} });
  }

  resetToDefaults(): void {
    const defaults = parseAppPreferences(DEFAULT_APP_PREFERENCES);
    this._preferences.set(defaults);
    if (typeof this.storage.clearAppPreferences === 'function') {
      this.storage.clearAppPreferences();
    }
    this.tabSync.notify('preferences');
  }

  getSnapshot(): AppPreferences {
    return parseAppPreferences(this._preferences());
  }

  restoreSnapshot(raw: unknown): AppPreferences {
    const restored = parseAppPreferences(raw);
    this._preferences.set(restored);
    if (typeof this.storage.saveAppPreferences === 'function') {
      this.storage.saveAppPreferences(restored);
    }
    this.tabSync.notify('preferences');
    return restored;
  }
}
