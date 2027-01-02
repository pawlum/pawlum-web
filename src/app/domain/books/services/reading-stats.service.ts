import {
  calculateStreakInfo,
  calculateMonthlyPages,
  calculateDaySpanFromTimestamp,
} from '@domain/books/utils/reading-stats-compute.utils';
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
        monthlyPages: calculateMonthlyPages(logs),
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
        ? Math.max(1, calculateDaySpanFromTimestamp(bookSummary.earliestStartTimestamp))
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
    return calculateStreakInfo(logs, referenceDate);
  }

  calculateAnnualProgress(
    books: Book[],
    logs: ReadingLog[],
    referenceDate = new Date()
  ): AnnualProgress {
    return computeAnnualHybridProgress(books, logs, referenceDate);
  }
}
