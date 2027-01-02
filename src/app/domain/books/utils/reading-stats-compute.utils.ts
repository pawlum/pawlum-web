import { DayActivity, ReadingLog, StreakInfo } from '@domain/books/models/book.model';

export function calculateStreakInfo(logs: ReadingLog[], referenceDate = new Date()): StreakInfo {
  const activeDatesSet = new Set<string>();

  for (const log of logs) {
    if (log.pagesRead <= 0 && (log.timeSpentMinutes ?? 0) <= 0) {
      continue;
    }
    const dateStr = extractIsoDate(log.date);
    if (dateStr) {
      activeDatesSet.add(dateStr);
    }
  }

  const todayStr = formatLocalDate(referenceDate);
  const hasReadToday = activeDatesSet.has(todayStr);

  const yesterday = new Date(referenceDate);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = formatLocalDate(yesterday);
  const hasReadYesterday = activeDatesSet.has(yesterdayStr);

  let currentStreak = 0;

  if (hasReadToday) {
    currentStreak = 1;
    const cursor = new Date(referenceDate);
    while (true) {
      cursor.setDate(cursor.getDate() - 1);
      const cursorStr = formatLocalDate(cursor);
      if (activeDatesSet.has(cursorStr)) {
        currentStreak++;
      } else {
        break;
      }
    }
  } else if (hasReadYesterday) {
    // Grace period: today has no logs yet, but streak from yesterday is active
    currentStreak = 1;
    const cursor = new Date(yesterday);
    while (true) {
      cursor.setDate(cursor.getDate() - 1);
      const cursorStr = formatLocalDate(cursor);
      if (activeDatesSet.has(cursorStr)) {
        currentStreak++;
      } else {
        break;
      }
    }
  } else {
    currentStreak = 0;
  }

  const longestStreak = calculateLongestStreak(activeDatesSet);
  const weeklyActivity = calculateWeeklyActivity(activeDatesSet, referenceDate, todayStr);

  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    hasReadToday,
    weeklyActivity,
  };
}

function calculateLongestStreak(datesSet: Set<string>): number {
  if (datesSet.size === 0) {
    return 0;
  }

  const sortedEpochDays = Array.from(datesSet, (dateStr) => toEpochDay(dateStr)).sort(
    (a, b) => a - b
  );
  let maxStreak = 1;
  let currentRun = 1;

  for (let i = 1; i < sortedEpochDays.length; i++) {
    const diffDays = sortedEpochDays[i] - sortedEpochDays[i - 1];

    if (diffDays === 1) {
      currentRun++;
      if (currentRun > maxStreak) {
        maxStreak = currentRun;
      }
    } else if (diffDays > 1) {
      currentRun = 1;
    }
  }

  return maxStreak;
}

function toEpochDay(isoDate: string): number {
  const year = Number(isoDate.slice(0, 4));
  const month = Number(isoDate.slice(5, 7));
  const day = Number(isoDate.slice(8, 10));
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function calculateWeeklyActivity(
  datesSet: Set<string>,
  referenceDate: Date,
  todayStr: string
): DayActivity[] {
  const dayOfWeek = referenceDate.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(referenceDate);
  monday.setDate(referenceDate.getDate() + diffToMonday);

  const dayKeys: DayActivity['dayKey'][] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

  return dayKeys.map((dayKey, index) => {
    const dayDate = new Date(monday);
    dayDate.setDate(monday.getDate() + index);
    const dateStr = formatLocalDate(dayDate);

    return {
      dayIndex: index,
      dayKey,
      date: dateStr,
      active: datesSet.has(dateStr),
      isToday: dateStr === todayStr,
    };
  });
}

export function calculateDaySpanFromTimestamp(earliestTimestamp: number): number {
  const msInDay = 24 * 60 * 60 * 1000;
  return Math.max(1, Math.round((Date.now() - earliestTimestamp) / msInDay));
}

export function calculateMonthlyPages(
  logs: Array<{ date: string; pagesRead: number }>
): Array<{ month: string; pages: number }> {
  const result = new Map<string, number>();

  for (const log of logs) {
    const monthKey = extractIsoDate(log.date)?.slice(0, 7);
    if (!monthKey) {
      continue;
    }

    result.set(monthKey, (result.get(monthKey) ?? 0) + log.pagesRead);
  }

  return Array.from(result.entries())
    .sort(([monthA], [monthB]) => (monthA < monthB ? -1 : monthA > monthB ? 1 : 0))
    .map(([month, pages]) => ({
      month,
      pages,
    }));
}

function extractIsoDate(rawDate?: string): string | null {
  if (!rawDate) {
    return null;
  }
  const match = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) {
    return match[1];
  }
  const parsed = new Date(rawDate);
  if (!Number.isNaN(parsed.getTime())) {
    return formatLocalDate(parsed);
  }
  return null;
}

function formatLocalDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
