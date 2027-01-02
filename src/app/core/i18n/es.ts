import { ES_BACKGROUND_TASKS } from './domains/background-tasks.i18n';
import { ES_DASHBOARD } from './domains/dashboard.i18n';
import { ES_ENTITY_SHARE } from './domains/entity-share.i18n';
import { ES_SHELL } from './domains/shell.i18n';
import { CoreTranslationDictionary } from './i18n.types';

export const ES_TRANSLATIONS: CoreTranslationDictionary = {
  ...ES_SHELL,
  ...ES_DASHBOARD,
  ...ES_ENTITY_SHARE,
  ...ES_BACKGROUND_TASKS,
};
