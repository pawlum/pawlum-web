import type { SettingsMetadataCacheI18n } from './settings-metadata-cache.i18n';

export const EN_SETTINGS_METADATA_CACHE: SettingsMetadataCacheI18n = {
  title: 'Metadata cache (books & sagas)',
  description:
    'Caches recent lookups in IndexedDB (7 days books, 14 days sagas, max 150 LRU entries) for instant repeat and offline hits.',
  countsLabel: 'Cached entries:',
  booksLabel: 'books',
  sagasLabel: 'sagas',
  clearAction: 'Clear cache',
  clearConfirmTitle: 'Clear metadata cache?',
  clearConfirmMessage:
    'All cached lookup responses in IndexedDB will be removed. Your books and sagas remain untouched.',
  clearConfirmAction: 'Yes, clear cache',
  clearSuccess: 'Metadata cache cleared successfully.',
};
