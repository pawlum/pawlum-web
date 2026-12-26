import { EN_ANALYTICS } from './domains/analytics.en.i18n';
import { EN_BACKGROUND_TASKS } from './domains/background-tasks.en.i18n';
import { EN_BOOKS } from './domains/books.en.i18n';
import { EN_DASHBOARD } from './domains/dashboard.en.i18n';
import { EN_ENTITY_SHARE } from './domains/entity-share.en.i18n';
import { EN_EXPLORE } from './domains/explore.en.i18n';
import { EN_READER } from './domains/reader.en.i18n';
import { EN_SERIES } from './domains/series.en.i18n';
import { EN_SETTINGS } from './domains/settings.en.i18n';
import { EN_SHELL } from './domains/shell.en.i18n';
import type { TranslationDictionary } from './i18n.types';

export const EN_TRANSLATIONS: TranslationDictionary = {
  ...EN_SHELL,
  ...EN_DASHBOARD,
  ...EN_BOOKS,
  ...EN_ANALYTICS,
  ...EN_SERIES,
  ...EN_SETTINGS,
  ...EN_READER,
  ...EN_ENTITY_SHARE,
  ...EN_EXPLORE,
  ...EN_BACKGROUND_TASKS,
};
