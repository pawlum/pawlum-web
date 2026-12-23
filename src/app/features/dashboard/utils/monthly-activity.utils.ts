import { formatLocalIsoDate } from '@core/utils/date-formatter';
import type { Book, ReadingLog } from '@domain/books/models/book.model';

export type ActivityIntensityLevel = 0 | 1 | 2 | 3 | 4;

export interface MonthlyActivityDay {
  /** YYYY-MM-DD local ISO date key. */
  dateIso: string;
  /** Day of month (1..31). */
  dayNumber: number;
  /** Total pages logged on this date. */
  pagesRead: number;
  /** Total reading minutes logged on this date. */
  minutesRead: number;
  /** 5-level intensity stop (0 = none, 1..4 = low to peak). */
  intensity: ActivityIntensityLevel;
  /** True when the cell belongs to the rolling window (not Mon–Sun padding). */
  inWindow: boolean;
  /** True when the cell represents the reference day (today). */
  isToday: boolean;
  /** True when the cell is after the reference day (trailing week padding). */
  isFuture: boolean;
}

export interface MonthlyActivitySummary {
  windowDays: number;
  startIso: string;
  endIso: string;
  totalPages: number;
  totalMinutes: number;
  booksCompleted: number;
  activeDays: number;
  cells: MonthlyActivityDay[];
}

const DEFAULT_WINDOW_DAYS = 30;
const ISO_DATE_PREFIX_RE = /^(\d{4}-\d{2}-\d{2})/;

function extractDateKey(value: string | undefined | null): string | null {
  if (!value) {
    return null;
  }
  const match = ISO_DATE_PREFIX_RE.exec(value);
  return match ? match[1] : null;
}

function normalizeLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(base: Date, days: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
}

/**
 * Returns the Monday-based weekday offset (0 = Mon .. 6 = Sun).
 */
function getMondayWeekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

function computeIntensity(value: number, maxValue: number): ActivityIntensityLevel {
  if (value <= 0 || maxValue <= 0) {
    return 0;
  }
  const bucket = Math.ceil((value / maxValue) * 4);
  if (bucket <= 1) {
    return 1;
  }
  if (bucket === 2) {
    return 2;
  }
  if (bucket === 3) {
    return 3;
  }
  return 4;
}

function countBooksCompletedInWindow(
  books: readonly Book[],
  startIso: string,
  endIso: string
): number {
  let count = 0;
  for (const book of books) {
    const endKey = extractDateKey(book.endDate);
    if (book.status === 'completed' && endKey && endKey >= startIso && endKey <= endIso) {
      count += 1;
      continue;
    }

    if (book.readHistory && book.readHistory.length > 0) {
      const completedInHistory = book.readHistory.some((session) => {
        const finishKey = extractDateKey(session.finishDate);
        return finishKey !== null && finishKey >= startIso && finishKey <= endIso;
      });
      if (completedInHistory) {
        count += 1;
      }
    }
  }
  return count;
}

/**
 * Computes a deterministic Mon–Sun aligned calendar grid and totals for the
 * rolling last N days (default 30) ending on `referenceDate`.
 */
export function buildMonthlyActivitySummary(
  logs: readonly ReadingLog[],
  books: readonly Book[],
  referenceDate: Date = new Date(),
  windowDays: number = DEFAULT_WINDOW_DAYS
): MonthlyActivitySummary {
  const safeWindowDays = Math.max(1, Math.floor(windowDays));
  const today = normalizeLocalDay(referenceDate);
  const startDate = addDays(today, -(safeWindowDays - 1));

  const todayIso = formatLocalIsoDate(today);
  const startIso = formatLocalIsoDate(startDate);

  const pagesByDate = new Map<string, number>();
  const minutesByDate = new Map<string, number>();

  for (const log of logs) {
    const key = extractDateKey(log.date);
    if (!key || key < startIso || key > todayIso) {
      continue;
    }
    const pages = Number.isFinite(log.pagesRead) && log.pagesRead > 0 ? log.pagesRead : 0;
    const minutes =
      log.timeSpentMinutes !== undefined &&
      Number.isFinite(log.timeSpentMinutes) &&
      log.timeSpentMinutes > 0
        ? log.timeSpentMinutes
        : 0;

    if (pages > 0) {
      pagesByDate.set(key, (pagesByDate.get(key) ?? 0) + pages);
    }
    if (minutes > 0) {
      minutesByDate.set(key, (minutesByDate.get(key) ?? 0) + minutes);
    }
  }

  let totalPages = 0;
  let totalMinutes = 0;
  let maxPages = 0;
  let maxMinutes = 0;
  let activeDays = 0;

  for (let i = 0; i < safeWindowDays; i += 1) {
    const iso = formatLocalIsoDate(addDays(startDate, i));
    const pages = pagesByDate.get(iso) ?? 0;
    const minutes = minutesByDate.get(iso) ?? 0;
    totalPages += pages;
    totalMinutes += minutes;
    if (pages > maxPages) {
      maxPages = pages;
    }
    if (minutes > maxMinutes) {
      maxMinutes = minutes;
    }
    if (pages > 0 || minutes > 0) {
      activeDays += 1;
    }
  }

  const usePagesForScale = maxPages > 0;
  const scaleMax = usePagesForScale ? maxPages : maxMinutes;

  const gridStart = addDays(startDate, -getMondayWeekdayIndex(startDate));
  const gridEnd = addDays(today, 6 - getMondayWeekdayIndex(today));

  const cells: MonthlyActivityDay[] = [];
  let cursor = gridStart;
  while (cursor.getTime() <= gridEnd.getTime()) {
    const dateIso = formatLocalIsoDate(cursor);
    const inWindow = dateIso >= startIso && dateIso <= todayIso;
    const isToday = dateIso === todayIso;
    const isFuture = dateIso > todayIso;
    const pagesRead = inWindow ? (pagesByDate.get(dateIso) ?? 0) : 0;
    const minutesRead = inWindow ? (minutesByDate.get(dateIso) ?? 0) : 0;
    const intensityValue = usePagesForScale ? pagesRead : minutesRead;

    cells.push({
      dateIso,
      dayNumber: cursor.getDate(),
      pagesRead,
      minutesRead,
      intensity: inWindow ? computeIntensity(intensityValue, scaleMax) : 0,
      inWindow,
      isToday,
      isFuture,
    });

    cursor = addDays(cursor, 1);
  }

  return {
    windowDays: safeWindowDays,
    startIso,
    endIso: todayIso,
    totalPages,
    totalMinutes,
    booksCompleted: countBooksCompletedInWindow(books, startIso, todayIso),
    activeDays,
    cells,
  };
}

/**
 * Formats total minutes into a compact localized duration string (e.g. `2 h 15 min` or `45 min`).
 */
export function formatActivityDuration(
  totalMinutes: number,
  hoursShort: string,
  minutesShort: string
): string {
  const safeMinutes = Math.max(0, Math.round(totalMinutes));
  if (safeMinutes < 60) {
    return `${safeMinutes} ${minutesShort}`;
  }
  const hours = Math.floor(safeMinutes / 60);
  const remainder = safeMinutes % 60;
  if (remainder === 0) {
    return `${hours} ${hoursShort}`;
  }
  return `${hours} ${hoursShort} ${remainder} ${minutesShort}`;
}
