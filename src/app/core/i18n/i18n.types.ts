import { AnalyticsI18n } from './domains/analytics.i18n';
import { BackgroundTasksI18n } from './domains/background-tasks.i18n';
import { BooksI18n } from './domains/books.i18n';
import { DashboardI18n } from './domains/dashboard.i18n';
import { EntityShareI18n } from './domains/entity-share.i18n';
import { ExploreI18n } from './domains/explore.i18n';
import { ReaderI18n } from './domains/reader.i18n';
import { SeriesI18n } from './domains/series.i18n';
import { SettingsI18n } from './domains/settings.i18n';
import { ShellI18n } from './domains/shell.i18n';

export type SupportedLocale = 'es' | 'en';

export interface TranslationDictionary
  extends
    ShellI18n,
    DashboardI18n,
    BooksI18n,
    AnalyticsI18n,
    SeriesI18n,
    SettingsI18n,
    ReaderI18n,
    EntityShareI18n,
    ExploreI18n,
    BackgroundTasksI18n {}

export type CoreTranslationDictionary = ShellI18n &
  DashboardI18n &
  EntityShareI18n &
  BackgroundTasksI18n;
