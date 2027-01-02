import {
  AUDIOBOOK_PLAYER_STATE_KEY,
  AUDIOBOOK_SESSION_CHANGE_EVENT,
} from '@core/utils/audiobook-session.utils';
import { DEFAULT_SAGA_SORT, DEFAULT_SAGA_VIEW_MODE } from '@core/models/series-preferences.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
import { CoverColorService } from '@core/services/cover-color.service';
import { DockPositionService } from '@core/services/dock-position.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { TabSyncService } from '@core/services/tab-sync.service';
import { ThemeService } from '@core/services/theme.service';
import { UiStateService } from '@core/services/ui-state.service';
import { I18nService } from '@core/i18n/i18n.service';
import { DEFAULT_READING_GOALS } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { ReadingStatsService } from '@domain/books/services/reading-stats.service';
import { SeriesService } from '@domain/series/services/series.service';
import {
  DEFAULT_CATALOG_SORT,
  DEFAULT_CATALOG_VIEW_MODE,
} from '../../books/models/catalog-filter.model';
import { BookMetadataService } from '../../books/services/book-metadata.service';
import { CatalogFilterService } from '../../books/services/catalog-filter.service';
import { ExploreDiscoveryService } from '../../explore/services/explore-discovery.service';
import { ExploreSagaService } from '../../explore/services/explore-saga.service';
import { LocalHeuristicRecommendationsProvider } from '../../explore/services/local-recommendations.provider';
import { BackupPreferences } from '../models/data-portability.model';
import { FAMILIAR_POSITION_STORAGE_KEY } from '@shared/components/reading-familiar/reading-familiar-drag.utils';
import { RATING_REMINDERS_STORAGE_KEY } from '@domain/books/utils/rating-reminder.utils';

export interface PreferenceStoreRefs {
  i18n: I18nService;
  themeService: ThemeService;
  dockPositionService: DockPositionService;
  catalogFilterService: CatalogFilterService;
  appPreferencesService: AppPreferencesService;
  confirmDialogService: ConfirmDialogService;
}

export interface FactoryResetRefs extends PreferenceStoreRefs {
  document: Document;
  backgroundTaskService?: { clearFinished(): void };
  booksService: BooksService;
  audiobookStorageService?: { clearAll(): Promise<void> };
  readingLogService: ReadingLogService;
  readingAnnotationsService: ReadingAnnotationsService;
  seriesService: SeriesService;
  readingStatsService: ReadingStatsService;
  coverColorService: CoverColorService;
  bookMetadataService: BookMetadataService;
  metadataCacheService: MetadataCacheService;
  exploreDiscoveryService?: ExploreDiscoveryService;
  exploreSagaService?: ExploreSagaService;
  localRecommendationsProvider?: LocalHeuristicRecommendationsProvider;
  localFolderSyncService?: { resetMemoryState(): void };
  ratingReminderService?: { clearAll(): void };
  uiStateService: UiStateService;
  storageAdapter: StorageAdapterService;
  tabSync: TabSyncService;
}

export function captureBackupPreferences(refs: PreferenceStoreRefs): BackupPreferences {
  return {
    locale: refs.i18n.locale(),
    theme: refs.themeService.themeMode(),
    themePack: refs.themeService.themePack(),
    accent: refs.themeService.accent(),
    desktopDockPosition: refs.dockPositionService.desktopPosition(),
    mobileDockPosition: refs.dockPositionService.mobilePosition(),
    catalogViewMode: refs.catalogFilterService.viewMode(),
    catalogSort: refs.catalogFilterService.sortOption(),
    appPreferences: { ...refs.appPreferencesService.preferences() },
    confirmSuppressions: [...refs.confirmDialogService.suppressedKeys()],
  };
}

export function applyBackupPreferences(
  refs: PreferenceStoreRefs,
  preferences: BackupPreferences
): void {
  if (preferences.locale) refs.i18n.setLocale(preferences.locale);
  if (preferences.theme) refs.themeService.setTheme(preferences.theme);
  if (preferences.themePack) refs.themeService.setThemePack(preferences.themePack);
  if (preferences.accent) refs.themeService.setAccent(preferences.accent);
  if (preferences.desktopDockPosition) {
    refs.dockPositionService.setDesktopPosition(preferences.desktopDockPosition);
  }
  if (preferences.mobileDockPosition) {
    refs.dockPositionService.setMobilePosition(preferences.mobileDockPosition);
  }
  if (preferences.catalogViewMode) {
    refs.catalogFilterService.setViewMode(preferences.catalogViewMode);
  }
  if (preferences.catalogSort) refs.catalogFilterService.setSortOption(preferences.catalogSort);
  if (preferences.appPreferences) {
    refs.appPreferencesService.updatePreferences(preferences.appPreferences);
  }
  if (preferences.confirmSuppressions) {
    refs.confirmDialogService.setSuppressedKeys(preferences.confirmSuppressions);
  }
}

export function readCoverTintsBytes(doc: Document): number {
  try {
    const raw = doc.defaultView?.localStorage?.getItem('bookstack_cover_tints_v1');
    return raw ? new TextEncoder().encode(raw).byteLength : 0;
  } catch {
    return 0;
  }
}

export function notifyLibraryTabSync(tabSync: TabSyncService, includePreferences: boolean): void {
  tabSync.notify('books');
  tabSync.notify('readingLogs');
  tabSync.notify('annotations');
  tabSync.notify('seriesMetadata');
  if (includePreferences) tabSync.notify('preferences');
}

export async function executeFactoryReset(refs: FactoryResetRefs): Promise<void> {
  refs.backgroundTaskService?.clearFinished();
  await refs.booksService.clearAll();
  await refs.audiobookStorageService?.clearAll();
  await refs.readingLogService.clearAll();
  await refs.readingAnnotationsService.clearAll();
  await refs.seriesService.clearAllMetadata();
  refs.readingStatsService.saveGoals({
    ...DEFAULT_READING_GOALS,
    year: new Date().getFullYear(),
  });
  refs.appPreferencesService.resetToDefaults();
  refs.themeService.reset();
  refs.dockPositionService.reset();
  refs.confirmDialogService.resetSuppressed();
  refs.coverColorService.clearCache();
  refs.bookMetadataService.clearSessionCache();
  refs.exploreDiscoveryService?.clearSessionCache();
  refs.exploreSagaService?.clearSessionCache();
  refs.localRecommendationsProvider?.clearSessionCache();
  await refs.metadataCacheService.clearAll();
  await refs.storageAdapter.clearSettingsHandles();
  refs.localFolderSyncService?.resetMemoryState();
  refs.ratingReminderService?.clearAll();
  refs.uiStateService.resetSidebarPreference();
  try {
    const ls = refs.document.defaultView?.localStorage;
    ls?.removeItem(AUDIOBOOK_PLAYER_STATE_KEY);
    ls?.removeItem('bookstack:reader-tap-hint-seen');
    ls?.removeItem(FAMILIAR_POSITION_STORAGE_KEY);
    ls?.removeItem(RATING_REMINDERS_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted environments
  }
  refs.document.defaultView?.dispatchEvent(new Event(AUDIOBOOK_SESSION_CHANGE_EVENT));
  refs.i18n.setLocale('es');
  refs.catalogFilterService.setViewMode(DEFAULT_CATALOG_VIEW_MODE);
  refs.catalogFilterService.setSortOption(DEFAULT_CATALOG_SORT);
  refs.seriesService.setSortOption(DEFAULT_SAGA_SORT);
  refs.storageAdapter.clearSagaSort();
  refs.seriesService.setViewMode(DEFAULT_SAGA_VIEW_MODE);
  refs.storageAdapter.clearSagaViewMode();
  refs.tabSync.notify('factoryReset');
}
