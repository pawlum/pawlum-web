import { Injectable, inject, computed, signal } from '@angular/core';
import {
  ReadingStats,
  BookStatus,
  Book,
  ReadingLog,
  ReadingGoals,
  StreakInfo,
  AnnualProgress,
  DayActivity,
} from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { parseStoredReadingGoals } from '@domain/books/schemas/reading-goals.schema';
import { computeAnnualHybridProgress } from '@domain/books/utils/hybrid-reading.utils';

function isSameDayActivityList(a: DayActivity[], b: DayActivity[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].date !== b[i].date || a[i].active !== b[i].active || a[i].isToday !== b[i].isToday) {
      return false;
    }
  }
  return true;
}

function isSameMonthlyPages(
  a: Array<{ month: string; pages: number }>,
  b: Array<{ month: string; pages: number }>
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].month !== b[i].month || a[i].pages !== b[i].pages) {
      return false;
    }
  }
  return true;
}

function isSameStatusDistribution(
  a: Array<{ status: BookStatus; count: number }>,
  b: Array<{ status: BookStatus; count: number }>
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].status !== b[i].status || a[i].count !== b[i].count) {
      return false;
    }
  }
  return true;
}

interface BookMetricsSummary {
  totalBooks: number;
  completedBooks: number;
  readingBooks: number;
  pendingBooks: number;
  totalPagesRead: number;
  earliestStartTimestamp: number;
  statusDistribution: Array<{ status: BookStatus; count: number }>;
}

interface LogMetricsSummary {
  totalTimeSpentMinutes: number;
  averageReadingSpeedPagesPerHour: number;
  monthlyPages: Array<{ month: string; pages: number }>;
  streakInfo: StreakInfo;
}

@Injectable({ providedIn: 'root' })
export class ReadingStatsService {
  private readonly booksService = inject(BooksService);
  private readonly readingLogService = inject(ReadingLogService);
  private readonly storageAdapter = inject(StorageAdapterService);

  readonly goals = signal<ReadingGoals>(
    parseStoredReadingGoals(this.storageAdapter.getReadingGoals())
  );

  private readonly bookMetrics = computed<BookMetricsSummary>(
    () => {
      const books = this.booksService.books();

      let totalBooks = 0;
      let completedBooks = 0;
      let readingBooks = 0;
      let pendingBooks = 0;
      let abandonedBooks = 0;
      let totalPagesRead = 0;
      let earliestStartTimestamp = Number.POSITIVE_INFINITY;

      for (const book of books) {
        if (book.status === 'discarded') {
          continue;
        }
        totalBooks += 1;
        switch (book.status) {
          case 'completed':
            completedBooks += 1;
            break;
          case 'reading':
            readingBooks += 1;
            break;
          case 'pending':
            pendingBooks += 1;
            break;
          case 'abandoned':
            abandonedBooks += 1;
            break;
        }

        totalPagesRead += Math.max(book.currentPage, 0);

        if (book.startDate) {
          const parsedTime = Date.parse(book.startDate);
          if (!Number.isNaN(parsedTime) && parsedTime < earliestStartTimestamp) {
            earliestStartTimestamp = parsedTime;
          }
        }
      }

      const statusDistribution: Array<{ status: BookStatus; count: number }> = [
        { status: 'pending', count: pendingBooks },
        { status: 'reading', count: readingBooks },
        { status: 'completed', count: completedBooks },
        { status: 'abandoned', count: abandonedBooks },
      ];

      return {
        totalBooks,
        completedBooks,
        readingBooks,
        pendingBooks,
        totalPagesRead,
        earliestStartTimestamp,
        statusDistribution,
      };
    },
    {
      equal: (a, b) =>
        a.totalBooks === b.totalBooks &&
        a.completedBooks === b.completedBooks &&
        a.readingBooks === b.readingBooks &&
        a.pendingBooks === b.pendingBooks &&
        a.totalPagesRead === b.totalPagesRead &&
        a.earliestStartTimestamp === b.earliestStartTimestamp &&
        isSameStatusDistribution(a.statusDistribution, b.statusDistribution),
    }
  );

  private readonly logMetrics = computed<LogMetricsSummary>(
    () => {
      const logs = this.readingLogService.readingLogs();
      const now = new Date();

      let totalTimeSpentMinutes = 0;
      let totalPagesLogged = 0;

      for (const log of logs) {
        totalPagesLogged += log.pagesRead;
        totalTimeSpentMinutes += log.timeSpentMinutes ?? 0;
      }

      const averageReadingSpeedPagesPerHour =
        totalTimeSpentMinutes > 0 ? Math.round((totalPagesLogged / totalTimeSpentMinutes) * 60) : 0;

      return {
        totalTimeSpentMinutes,
        averageReadingSpeedPagesPerHour,
        monthlyPages: this.calculateMonthlyPages(logs),
        streakInfo: this.calculateStreakInfo(logs, now),
      };
    },
    {
      equal: (a, b) =>
        a.totalTimeSpentMinutes === b.totalTimeSpentMinutes &&
        a.averageReadingSpeedPagesPerHour === b.averageReadingSpeedPagesPerHour &&
        a.streakInfo.currentStreak === b.streakInfo.currentStreak &&
        a.streakInfo.longestStreak === b.streakInfo.longestStreak &&
        a.streakInfo.hasReadToday === b.streakInfo.hasReadToday &&
        isSameDayActivityList(a.streakInfo.weeklyActivity, b.streakInfo.weeklyActivity) &&
        isSameMonthlyPages(a.monthlyPages, b.monthlyPages),
    }
  );

  private readonly annualProgressSummary = computed<AnnualProgress>(
    () =>
      computeAnnualHybridProgress(this.booksService.books(), this.readingLogService.readingLogs()),
    {
      equal: (a, b) =>
        a.year === b.year && a.completedBooks === b.completedBooks && a.pagesRead === b.pagesRead,
    }
  );

  readonly stats = computed<ReadingStats>(
    () => {
      const bookSummary = this.bookMetrics();
      const logSummary = this.logMetrics();
      const annualProgress = this.annualProgressSummary();

      const daysFromStart = Number.isFinite(bookSummary.earliestStartTimestamp)
        ? Math.max(1, this.calculateDaySpanFromTimestamp(bookSummary.earliestStartTimestamp))
        : 1;

      const averagePagesPerDay = Math.round(bookSummary.totalPagesRead / daysFromStart);

      return {
        totalBooks: bookSummary.totalBooks,
        completedBooks: bookSummary.completedBooks,
        readingBooks: bookSummary.readingBooks,
        pendingBooks: bookSummary.pendingBooks,
        totalPagesRead: bookSummary.totalPagesRead,
        totalTimeSpentMinutes: logSummary.totalTimeSpentMinutes,
        averagePagesPerDay,
        averageReadingSpeedPagesPerHour: logSummary.averageReadingSpeedPagesPerHour,
        monthlyPages: logSummary.monthlyPages,
        statusDistribution: bookSummary.statusDistribution,
        streakInfo: logSummary.streakInfo,
        annualProgress,
      };
    },
    {
      equal: (a, b) =>
        a.totalBooks === b.totalBooks &&
        a.completedBooks === b.completedBooks &&
        a.readingBooks === b.readingBooks &&
        a.pendingBooks === b.pendingBooks &&
        a.totalPagesRead === b.totalPagesRead &&
        a.totalTimeSpentMinutes === b.totalTimeSpentMinutes &&
        a.averagePagesPerDay === b.averagePagesPerDay &&
        a.averageReadingSpeedPagesPerHour === b.averageReadingSpeedPagesPerHour &&
        a.annualProgress.year === b.annualProgress.year &&
        a.annualProgress.completedBooks === b.annualProgress.completedBooks &&
        a.annualProgress.pagesRead === b.annualProgress.pagesRead &&
        a.streakInfo.currentStreak === b.streakInfo.currentStreak &&
        a.streakInfo.longestStreak === b.streakInfo.longestStreak &&
        a.streakInfo.hasReadToday === b.streakInfo.hasReadToday &&
        isSameDayActivityList(a.streakInfo.weeklyActivity, b.streakInfo.weeklyActivity) &&
        isSameMonthlyPages(a.monthlyPages, b.monthlyPages) &&
        isSameStatusDistribution(a.statusDistribution, b.statusDistribution),
    }
  );

  getStats(): ReadingStats {
    return this.stats();
  }

  saveGoals(newGoals: ReadingGoals): boolean {
    const parsed = parseStoredReadingGoals(newGoals, newGoals.year);
    const success = this.storageAdapter.saveReadingGoals(parsed);
    if (success) {
      this.goals.set(parsed);
    }
    return success;
  }

  calculateStreakInfo(logs: ReadingLog[], referenceDate = new Date()): StreakInfo {
    const activeDatesSet = new Set<string>();

    for (const log of logs) {
      if (log.pagesRead <= 0 && (log.timeSpentMinutes ?? 0) <= 0) {
        continue;
      }
      const dateStr = this.extractIsoDate(log.date);
      if (dateStr) {
        activeDatesSet.add(dateStr);
      }
    }

    const todayStr = this.formatLocalDate(referenceDate);
    const hasReadToday = activeDatesSet.has(todayStr);

    const yesterday = new Date(referenceDate);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = this.formatLocalDate(yesterday);
    const hasReadYesterday = activeDatesSet.has(yesterdayStr);

    let currentStreak = 0;

    if (hasReadToday) {
      currentStreak = 1;
      const cursor = new Date(referenceDate);
      while (true) {
        cursor.setDate(cursor.getDate() - 1);
        const cursorStr = this.formatLocalDate(cursor);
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
        const cursorStr = this.formatLocalDate(cursor);
        if (activeDatesSet.has(cursorStr)) {
          currentStreak++;
        } else {
          break;
        }
      }
    } else {
      currentStreak = 0;
    }

    const longestStreak = this.calculateLongestStreak(activeDatesSet);
    const weeklyActivity = this.calculateWeeklyActivity(activeDatesSet, referenceDate, todayStr);

    return {
      currentStreak,
      longestStreak: Math.max(longestStreak, currentStreak),
      hasReadToday,
      weeklyActivity,
    };
  }

  calculateAnnualProgress(
    books: Book[],
    logs: ReadingLog[],
    referenceDate = new Date()
  ): AnnualProgress {
    return computeAnnualHybridProgress(books, logs, referenceDate);
  }

  private calculateLongestStreak(datesSet: Set<string>): number {
    if (datesSet.size === 0) {
      return 0;
    }

    const sortedEpochDays = Array.from(datesSet, (dateStr) => this.toEpochDay(dateStr)).sort(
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

  private toEpochDay(isoDate: string): number {
    const year = Number(isoDate.slice(0, 4));
    const month = Number(isoDate.slice(5, 7));
    const day = Number(isoDate.slice(8, 10));
    return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
  }

  private calculateWeeklyActivity(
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
      const dateStr = this.formatLocalDate(dayDate);

      return {
        dayIndex: index,
        dayKey,
        date: dateStr,
        active: datesSet.has(dateStr),
        isToday: dateStr === todayStr,
      };
    });
  }

  private calculateDaySpanFromTimestamp(earliestTimestamp: number): number {
    const msInDay = 24 * 60 * 60 * 1000;
    return Math.max(1, Math.round((Date.now() - earliestTimestamp) / msInDay));
  }

  private calculateMonthlyPages(
    logs: Array<{ date: string; pagesRead: number }>
  ): Array<{ month: string; pages: number }> {
    const result = new Map<string, number>();

    for (const log of logs) {
      const monthKey = this.extractIsoDate(log.date)?.slice(0, 7);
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

  private extractIsoDate(rawDate?: string): string | null {
    if (!rawDate) {
      return null;
    }
    const match = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) {
      return match[1];
    }
    const parsed = new Date(rawDate);
    if (!Number.isNaN(parsed.getTime())) {
      return this.formatLocalDate(parsed);
    }
    return null;
  }

  private extractYear(rawDate?: string): number | null {
    if (!rawDate) {
      return null;
    }
    const match = rawDate.match(/^(\d{4})/);
    if (match) {
      return parseInt(match[1], 10);
    }
    const parsed = new Date(rawDate);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.getFullYear();
    }
    return null;
  }

  private formatLocalDate(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
