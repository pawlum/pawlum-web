import { ES_SETTINGS_SHORTCUTS } from './settings/settings-shortcuts.i18n';
import { ES_SETTINGS_SHELL, SettingsShellI18n } from './settings/settings-shell.i18n';
import { ES_SETTINGS_CATALOG, SettingsCatalogI18n } from './settings/settings-catalog.i18n';
import { ES_SETTINGS_STORAGE, SettingsStorageI18n } from './settings/settings-storage.i18n';
import {
  ES_SETTINGS_EREADER_IMPORT,
  SettingsEreaderImportI18n,
} from './settings/settings-ereader-import.i18n';
import {
  ES_SETTINGS_PORTABILITY,
  SettingsPortabilityI18n,
} from './settings/settings-portability.i18n';
import {
  ES_SETTINGS_FOLDER_SYNC,
  SettingsFolderSyncI18n,
} from './settings/settings-folder-sync.i18n';
import {
  ES_SETTINGS_MAINTENANCE,
  SettingsMaintenanceI18n,
} from './settings/settings-maintenance.i18n';
import { ES_SETTINGS_SYSTEM, SettingsSystemI18n } from './settings/settings-system.i18n';

export interface SettingsI18n {
  settings: {
    shortcutsCopy: import('./settings/settings-shortcuts.i18n').SettingsShortcutsCopy;
  } & SettingsShellI18n &
    SettingsCatalogI18n &
    SettingsStorageI18n &
    SettingsPortabilityI18n &
    SettingsFolderSyncI18n &
    SettingsEreaderImportI18n &
    SettingsMaintenanceI18n &
    SettingsSystemI18n;
}

export const ES_SETTINGS: SettingsI18n = {
  settings: {
    shortcutsCopy: ES_SETTINGS_SHORTCUTS,
    ...ES_SETTINGS_SHELL,
    ...ES_SETTINGS_CATALOG,
    ...ES_SETTINGS_STORAGE,
    ...ES_SETTINGS_PORTABILITY,
    ...ES_SETTINGS_FOLDER_SYNC,
    ...ES_SETTINGS_EREADER_IMPORT,
    ...ES_SETTINGS_MAINTENANCE,
    ...ES_SETTINGS_SYSTEM,
  },
};
