import { describe, expect, it, vi } from 'vitest';
import {
  AUDIOBOOK_PLAYER_STATE_KEY,
  AUDIOBOOK_SESSION_CHANGE_EVENT,
} from '@core/utils/audiobook-session.utils';
import { executeFactoryReset, FactoryResetRefs } from './data-portability-reset.utils';

describe('executeFactoryReset', () => {
  it('clears player state, persistent data and in-memory caches and broadcasts reset', async () => {
    const clearAll = vi.fn();
    const clearSessionCache = vi.fn();
    const clearFinished = vi.fn();
    const notify = vi.fn();
    const listener = vi.fn();
    window.addEventListener(AUDIOBOOK_SESSION_CHANGE_EVENT, listener);
    const removedKeys = [
      AUDIOBOOK_PLAYER_STATE_KEY,
      'bookstack:reader-tap-hint-seen',
      'pawlum_familiar_position',
      'pawlum_rating_reminders',
    ];
    for (const key of removedKeys) localStorage.setItem(key, '{}');
    const noop = vi.fn();
    const refs = {
      document,
      backgroundTaskService: { clearFinished },
      booksService: { clearAll },
      audiobookStorageService: { clearAll },
      readingLogService: { clearAll },
      readingAnnotationsService: { clearAll },
      seriesService: { clearAllMetadata: clearAll, setSortOption: noop, setViewMode: noop },
      readingStatsService: { saveGoals: noop },
      appPreferencesService: { resetToDefaults: noop },
      themeService: { reset: noop },
      dockPositionService: { reset: noop },
      confirmDialogService: { resetSuppressed: noop },
      coverColorService: { clearCache: noop },
      bookMetadataService: { clearSessionCache },
      exploreDiscoveryService: { clearSessionCache },
      exploreSagaService: { clearSessionCache },
      localRecommendationsProvider: { clearSessionCache },
      metadataCacheService: { clearAll },
      storageAdapter: { clearSettingsHandles: noop, clearSagaSort: noop, clearSagaViewMode: noop },
      localFolderSyncService: { resetMemoryState: noop },
      ratingReminderService: { clearAll },
      uiStateService: { resetSidebarPreference: noop },
      i18n: { setLocale: noop },
      catalogFilterService: { setViewMode: noop, setSortOption: noop },
      tabSync: { notify },
    } as unknown as FactoryResetRefs;
    try {
      await executeFactoryReset(refs);
      for (const key of removedKeys) expect(localStorage.getItem(key)).toBeNull();
      expect(listener).toHaveBeenCalledOnce();
      expect(clearAll).toHaveBeenCalledTimes(7);
      expect(clearSessionCache).toHaveBeenCalledTimes(4);
      expect(clearFinished).toHaveBeenCalledOnce();
      expect(notify).toHaveBeenCalledWith('factoryReset');
    } finally {
      window.removeEventListener(AUDIOBOOK_SESSION_CHANGE_EVENT, listener);
      localStorage.clear();
    }
  });
});
