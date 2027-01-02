import { EN_BACKGROUND_TASKS } from './domains/background-tasks.en.i18n';
import { EN_DASHBOARD } from './domains/dashboard.en.i18n';
import { EN_ENTITY_SHARE } from './domains/entity-share.en.i18n';
import { EN_SHELL } from './domains/shell.en.i18n';
import type { CoreTranslationDictionary } from './i18n.types';

export const EN_TRANSLATIONS: CoreTranslationDictionary = {
  ...EN_SHELL,
  ...EN_DASHBOARD,
  ...EN_ENTITY_SHARE,
  ...EN_BACKGROUND_TASKS,
};
