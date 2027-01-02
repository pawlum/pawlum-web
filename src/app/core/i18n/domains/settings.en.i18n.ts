import { EN_SETTINGS_SHORTCUTS } from './settings/settings-shortcuts.en.i18n';
import type { SettingsI18n } from './settings.i18n';
import { EN_SETTINGS_SHELL } from './settings/settings-shell.en.i18n';
import { EN_SETTINGS_CATALOG } from './settings/settings-catalog.en.i18n';
import { EN_SETTINGS_STORAGE } from './settings/settings-storage.en.i18n';
import { EN_SETTINGS_EREADER_IMPORT } from './settings/settings-ereader-import.en.i18n';
import { EN_SETTINGS_PORTABILITY } from './settings/settings-portability.en.i18n';
import { EN_SETTINGS_FOLDER_SYNC } from './settings/settings-folder-sync.en.i18n';
import { EN_SETTINGS_MAINTENANCE } from './settings/settings-maintenance.en.i18n';
import { EN_SETTINGS_SYSTEM } from './settings/settings-system.en.i18n';

export const EN_SETTINGS: SettingsI18n = {
  settings: {
    shortcutsCopy: EN_SETTINGS_SHORTCUTS,
    ...EN_SETTINGS_SHELL,
    ...EN_SETTINGS_CATALOG,
    ...EN_SETTINGS_STORAGE,
    ...EN_SETTINGS_PORTABILITY,
    ...EN_SETTINGS_FOLDER_SYNC,
    ...EN_SETTINGS_EREADER_IMPORT,
    ...EN_SETTINGS_MAINTENANCE,
    ...EN_SETTINGS_SYSTEM,
  },
};
