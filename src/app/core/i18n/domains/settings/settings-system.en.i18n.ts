import type { SettingsSystemI18n } from './settings-system.i18n';

export const EN_SETTINGS_SYSTEM: SettingsSystemI18n = {
  privacyScanner: {
    offlineCardTitle: '100% Offline Mode',
    offlineCardDescription:
      'Completely blocks all outbound network requests to public book catalogs and cover servers.',
    offlineToggleLabel: 'Enable 100% Offline Mode',
    offlineToggleDescription:
      'Only local features remain active: manual creation, local cover uploads, local ISBN scanning, IndexedDB, and backups.',
    offlineStatusActive: '100% Offline Active',
    offlineStatusOnline: 'Public Metadata Allowed',
    providersCardTitle: 'Public metadata providers (5 sources)',
    providersCardDescription:
      'Enable or disable individual public catalogs and reorder their priority when merging results and covers.',
    providersOfflineHint:
      '100% Offline Mode is active. Your provider preferences are preserved for when online lookups are re-enabled.',
    providersAllDisabledWarning:
      'All 5 providers are turned off. External lookups are skipped until at least one provider is enabled.',
    providersResetOrder: 'Reset default order',
    providerMoveUpAria: 'Move priority up for',
    providerMoveDownAria: 'Move priority down for',
    providerToggleAria: 'Toggle provider',
    providers: {
      googlebooks: {
        name: 'Google Books',
        description: 'Broad retail coverage, descriptions, and high-resolution covers.',
      },
      openlibrary: {
        name: 'Open Library',
        description: 'Open catalog with batch ISBN lookups, page counts, and work editions.',
      },
      applebooks: {
        name: 'Apple Books ES',
        description: 'Spanish retail editions with clean publisher cover art.',
      },
      wikidata: {
        name: 'Wikidata',
        description: 'Structured open knowledge graph with series and volume order.',
      },
      archive: {
        name: 'Internet Archive / Crossref',
        description: 'Historical archive, out-of-print editions, and academic works.',
      },
    },
    scannerCardTitle: 'Camera & ISBN scanner privacy',
    scannerCardDescription:
      'Manage local camera consent, remembered rear camera sensor, and default scanner startup behavior.',
    cameraConsentLabel: 'Local camera consent',
    cameraConsentGranted: 'Granted in this browser',
    cameraConsentNotGranted: 'No saved consent',
    cameraConsentRevoke: 'Revoke consent',
    cameraConsentRevokedDone: 'Camera consent reset',
    rememberedCameraLabel: 'Remembered rear camera sensor',
    rememberedCameraStored: 'Saved sensor:',
    rememberedCameraNone: 'No remembered rear camera',
    rememberedCameraForget: 'Forget remembered camera',
    rememberedCameraForgottenDone: 'Remembered camera cleared',
    preferPhotoModeLabel: 'Prefer photo upload mode',
    preferPhotoModeDescription:
      'Skips auto-starting the live camera viewfinder and highlights static barcode photo upload.',
    autoTorchLabel: 'Auto-enable flashlight (Torch)',
    autoTorchDescription:
      'Automatically turns on the LED torch when starting a rear camera that supports it.',
  },
  dangerZone: {
    sectionTitle: 'Danger zone',
    sectionDescription:
      'Irreversible destructive actions affecting data stored locally on this device.',
    clearLogsTitle: 'Clear reading sessions',
    clearLogsDescription:
      'Deletes all reading session history while keeping your book catalog intact.',
    clearLogsAction: 'Clear sessions',
    factoryResetTitle: 'Factory reset application',
    factoryResetDescription:
      'Deletes all books, covers, reading sessions, goals, and local preferences.',
    factoryResetAction: 'Reset everything',
    modalClearLogsTitle: 'Clear all reading sessions?',
    modalClearLogsMessage:
      'All recorded reading sessions and activity metrics will be deleted. Your book catalog will remain intact.',
    modalFactoryResetTitle: 'Factory reset Pawlum?',
    modalFactoryResetMessage:
      'This action will permanently delete all your books, covers, reading sessions, goals, and local settings.',
    modalBackupFirstAction: 'Download JSON backup first',
    modalBackupDownloaded: 'JSON backup downloaded',
    modalConfirmClearLogsAction: 'Yes, clear sessions',
    modalConfirmFactoryResetAction: 'Yes, reset everything',
    modalCancelAction: 'Cancel',
    clearLogsSuccess: 'Reading session history cleared.',
    factoryResetSuccess: 'Application reset to initial state.',
  },
  advanced: {
    compressionTitle: 'Cover optimization & compression',
    compressionDescription:
      'Tune maximum cover resolution and WebP/JPEG compression quality to balance sharpness against IndexedDB size.',
    maxDimensionLabel: 'Maximum resolution (longest edge)',
    maxDimensionUnit: 'px',
    qualityLabel: 'Compression quality',
    compressionHint:
      'New settings apply to newly uploaded or enriched covers; existing covers remain untouched.',
    quotaTitle: 'Metadata search quota',
    quotaDescription:
      'Limit how many results each lookup returns when adding books by ISBN or title.',
    quotaLabel: 'Results per search',
    quotaOptionSuffix: 'results',
    resetsTitle: 'Selective partial resets',
    resetsDescription:
      'Clear temporary caches or restore preferences without deleting any books, covers, or sagas.',
    clearColorCacheTitle: 'Clear cover color cache',
    clearColorCacheDescription:
      'Removes cached cover color palettes from localStorage; hues recompute lazily on next view.',
    clearColorCacheAction: 'Clear cache',
    clearColorCacheConfirmTitle: 'Clear cover color cache?',
    clearColorCacheConfirmMessage:
      'Extracted cover palettes in localStorage will be cleared. Your books and cover images remain untouched.',
    clearColorCacheConfirmAction: 'Yes, clear cache',
    clearColorCacheSuccess: 'Cover color cache cleared successfully.',
    clearLogsTitle: 'Clear reading session logs only',
    clearLogsDescription:
      'Deletes daily reading session records only while keeping all books, covers, and sagas intact.',
    clearLogsAction: 'Clear logs',
    clearLogsConfirmTitle: 'Clear all reading session logs?',
    clearLogsConfirmMessage:
      'All recorded reading sessions will be permanently deleted. Your books, covers, and sagas remain untouched.',
    clearLogsConfirmAction: 'Yes, clear logs',
    clearLogsSuccess: 'Reading session logs cleared.',
    resetPrefsTitle: 'Reset all preferences to defaults',
    resetPrefsDescription:
      'Restores theme, accent, dock position, catalog view, scanner, compression, and prompts to factory defaults.',
    resetPrefsAction: 'Reset preferences',
    resetPrefsConfirmTitle: 'Reset all app preferences?',
    resetPrefsConfirmMessage:
      'Visual, reading, privacy, and compression preferences will return to their default values. Your library stays untouched.',
    resetPrefsConfirmAction: 'Yes, reset',
    resetPrefsSuccess: 'All preferences have been reset to defaults.',
    cancelAction: 'Cancel',
    dismissStatusLabel: 'Dismiss notice',
    diagnosticsTitle: 'Technical diagnostic report',
    diagnosticsDescription:
      'Download a JSON snapshot with environment, storage, scanner, and preferences telemetry for debugging.',
    diagnosticsPrivacyNote:
      'Strictly anonymous: never includes book titles, authors, ISBNs, notes, or saga names.',
    diagnosticsAction: 'Export Diagnostic Report (.json)',
    diagnosticsExporting: 'Generating report...',
    diagnosticsSuccess: 'Technical diagnostic report downloaded successfully.',
    installTitle: 'Install Pawlum as an app',
    installDescription:
      'Install Pawlum on your device for standalone launch without browser chrome and native .epub / .cbz file opening.',
    installAction: 'Install Pawlum',
    installingAction: 'Installing...',
    installAccepted: 'Pawlum has been installed on your device.',
    installDismissed: 'Installation dismissed. You can try again anytime.',
  },
};
