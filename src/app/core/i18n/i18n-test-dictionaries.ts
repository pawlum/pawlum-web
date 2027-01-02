import { ES_BOOKS } from './domains/books.i18n';
import { EN_BOOKS } from './domains/books.en.i18n';
import { ES_TRANSLATIONS as ES_CORE } from './es';
import { EN_TRANSLATIONS as EN_CORE } from './en';
import { ES_ANALYTICS } from './domains/analytics.i18n';
import { EN_ANALYTICS } from './domains/analytics.en.i18n';
import { ES_EXPLORE } from './domains/explore.i18n';
import { EN_EXPLORE } from './domains/explore.en.i18n';
import { ES_READER } from './domains/reader.i18n';
import { EN_READER } from './domains/reader.en.i18n';
import { ES_SERIES } from './domains/series.i18n';
import { EN_SERIES } from './domains/series.en.i18n';
import { ES_SETTINGS } from './domains/settings.i18n';
import { EN_SETTINGS } from './domains/settings.en.i18n';

export const ES_TRANSLATIONS = {
  ...ES_CORE,
  ...ES_BOOKS,
  ...ES_ANALYTICS,
  ...ES_EXPLORE,
  ...ES_READER,
  ...ES_SERIES,
  ...ES_SETTINGS,
};
export const EN_TRANSLATIONS = {
  ...EN_CORE,
  ...EN_BOOKS,
  ...EN_ANALYTICS,
  ...EN_EXPLORE,
  ...EN_READER,
  ...EN_SERIES,
  ...EN_SETTINGS,
};
