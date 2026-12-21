import type { AnalyticsI18n } from './analytics.i18n';
import { EN_ANALYTICS_SHELL } from './analytics/analytics-shell.en.i18n';
import { EN_ANALYTICS_CHARTS } from './analytics/analytics-charts.en.i18n';
import { EN_ANALYTICS_INSIGHTS } from './analytics/analytics-insights.en.i18n';

export const EN_ANALYTICS: AnalyticsI18n = {
  stats: {
    ...EN_ANALYTICS_SHELL,
    ...EN_ANALYTICS_CHARTS,
    ...EN_ANALYTICS_INSIGHTS,
  },
};
