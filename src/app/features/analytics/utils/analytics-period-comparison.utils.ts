import { AnalyticsPeriodMode } from '../models/analytics.model';
import { formatLocalIsoDate } from './analytics-metrics.utils';

import { formatMonthKey, inclusiveDaysBetween, PeriodWindow } from './analytics-period.utils';

export function computePreviousPeriodWindow(
  mode: AnalyticsPeriodMode,
  selectedYear: number,
  refDate: Date
): PeriodWindow | null {
  if (mode === 'all-time') return null;
  const refYear = refDate.getFullYear();

  if (mode === 'current-year') {
    const prevYear = refYear - 1;
    const lastDayOfMonth = new Date(prevYear, refDate.getMonth() + 1, 0).getDate();
    const prevEquivalentEnd = new Date(
      prevYear,
      refDate.getMonth(),
      Math.min(refDate.getDate(), lastDayOfMonth)
    );
    return {
      mode: 'specific-year',
      targetYear: prevYear,
      startMonthKey: `${prevYear}-01`,
      endMonthKey: formatMonthKey(prevEquivalentEnd),
      startIsoDate: `${prevYear}-01-01`,
      endIsoDate: formatLocalIsoDate(prevEquivalentEnd),
      rollingMonths: [],
      spanDays: inclusiveDaysBetween(new Date(prevYear, 0, 1), prevEquivalentEnd),
    };
  }

  if (mode === 'specific-year') {
    const prevYear = selectedYear - 1;
    return {
      mode: 'specific-year',
      targetYear: prevYear,
      startMonthKey: `${prevYear}-01`,
      endMonthKey: `${prevYear}-12`,
      startIsoDate: `${prevYear}-01-01`,
      endIsoDate: `${prevYear}-12-31`,
      rollingMonths: [],
      spanDays: inclusiveDaysBetween(new Date(prevYear, 0, 1), new Date(prevYear, 11, 31)),
    };
  }

  const rollingMonths: string[] = [];
  const startMonthDate = new Date(refYear, refDate.getMonth() - 23, 1);
  const endMonthDate = new Date(refYear, refDate.getMonth() - 11, 0);
  for (let offset = 23; offset >= 12; offset--) {
    rollingMonths.push(formatMonthKey(new Date(refYear, refDate.getMonth() - offset, 1)));
  }

  return {
    mode: 'last-12-months',
    targetYear: refYear - 1,
    startMonthKey: rollingMonths[0],
    endMonthKey: rollingMonths[rollingMonths.length - 1],
    startIsoDate: formatLocalIsoDate(startMonthDate),
    endIsoDate: formatLocalIsoDate(endMonthDate),
    rollingMonths,
    spanDays: inclusiveDaysBetween(startMonthDate, endMonthDate),
  };
}
