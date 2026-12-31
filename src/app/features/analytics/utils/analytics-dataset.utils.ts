import { Book, ReadingLog, StreakInfo } from '@domain/books/models/book.model';
import { isValidReadingActivityYear } from '../../books/utils/temporal-bounds.utils';
import {
  buildHybridReadingEntries,
  HybridReadingEntry,
  ParsedReadingLogEntry,
} from './hybrid-distribution.utils';

import {
  BaseHybridData,
  CompletedBookEntry,
  extractIsoDate,
  extractYearFromIso,
  filterBooksForWindow,
  HybridDataset,
  inclusiveDaysBetween,
  isIsoDateInWindow,
  PeriodWindow,
} from './analytics-period.utils';

const EMPTY_STREAK_INFO: StreakInfo = {
  currentStreak: 0,
  longestStreak: 0,
  hasReadToday: false,
  weeklyActivity: [],
};

export function buildBaseHybridData(
  books: readonly Book[],
  logs: readonly ReadingLog[],
  refDate: Date,
  calculateStreakInfo: (logs: ReadingLog[], refDate: Date) => StreakInfo = () => EMPTY_STREAK_INFO
): BaseHybridData {
  const { parsedLogs, entries: allHybridEntries } = buildHybridReadingEntries(books, logs, refDate);
  const inferredLogsForStreaks: ReadingLog[] = [];
  for (let i = 0; i < allHybridEntries.length; i++) {
    const entry = allHybridEntries[i];
    if (entry.isInferred && entry.countsAsSession && entry.pages > 0) {
      inferredLogsForStreaks.push({
        id: `inferred-${entry.bookId}-${entry.date}-${i}`,
        bookId: entry.bookId,
        date: entry.date,
        pagesRead: entry.pages,
        createdAt: `${entry.date}T12:00:00Z`,
      });
    }
  }
  const hybridLogsForStreaks =
    inferredLogsForStreaks.length > 0 ? [...logs, ...inferredLogsForStreaks] : [...logs];

  const allCompletedBooks: CompletedBookEntry[] = [];
  for (const book of books) {
    if (book.status === 'discarded') continue;
    if (book.status === 'completed') {
      const completionIso = extractIsoDate(book.endDate || book.updatedAt || book.createdAt);
      if (completionIso) {
        allCompletedBooks.push({
          book,
          completionIso,
          monthKey: completionIso.slice(0, 7),
          year: extractYearFromIso(completionIso),
        });
      }
    }
    if (book.readHistory?.length) {
      for (const session of book.readHistory) {
        const sessionIso = extractIsoDate(session.finishDate);
        if (!sessionIso) continue;
        allCompletedBooks.push({
          book,
          completionIso: sessionIso,
          monthKey: sessionIso.slice(0, 7),
          year: extractYearFromIso(sessionIso),
        });
      }
    }
  }

  return {
    allBooks: books,
    allLogs: hybridLogsForStreaks,
    parsedLogs,
    allHybridEntries,
    allCompletedBooks,
    streakInfo: calculateStreakInfo(hybridLogsForStreaks, refDate),
  };
}

export function buildPeriodDataset(
  base: BaseHybridData,
  window: PeriodWindow,
  refDate: Date
): HybridDataset {
  const { allBooks, parsedLogs, allHybridEntries, allCompletedBooks } = base;

  const periodEntries: HybridReadingEntry[] = [];
  const pagesByBookInPeriod = new Map<string, number>();
  const booksWithPeriodEntries = new Set<string>();
  for (const entry of allHybridEntries) {
    if (!isIsoDateInWindow(entry.date, entry.monthKey, entry.year, window)) continue;
    periodEntries.push(entry);
    booksWithPeriodEntries.add(entry.bookId);
    pagesByBookInPeriod.set(
      entry.bookId,
      (pagesByBookInPeriod.get(entry.bookId) ?? 0) + entry.pages
    );
  }

  const periodLogs: ParsedReadingLogEntry[] = [];
  for (const entry of parsedLogs) {
    if (isIsoDateInWindow(entry.isoDate, entry.monthKey, entry.year, window)) {
      periodLogs.push(entry);
    }
  }

  const completedBooksInPeriod: CompletedBookEntry[] = [];
  for (const item of allCompletedBooks) {
    if (isIsoDateInWindow(item.completionIso, item.monthKey, item.year, window)) {
      completedBooksInPeriod.push(item);
    }
  }

  const periodBooks = filterBooksForWindow(allBooks, booksWithPeriodEntries, window);

  let effectiveSpanDays = window.spanDays;
  if (window.mode === 'all-time') {
    let earliestDate = '';
    for (const entry of allHybridEntries) {
      if (
        isValidReadingActivityYear(entry.year, refDate) &&
        (!earliestDate || entry.date < earliestDate)
      ) {
        earliestDate = entry.date;
      }
    }
    for (const book of allBooks) {
      if (book.status === 'discarded') continue;
      const anchor = extractIsoDate(book.startDate || book.createdAt || book.updatedAt);
      if (anchor) {
        const anchorYear = extractYearFromIso(anchor);
        if (
          isValidReadingActivityYear(anchorYear, refDate) &&
          (!earliestDate || anchor < earliestDate)
        ) {
          earliestDate = anchor;
        }
      }
    }
    if (earliestDate) {
      effectiveSpanDays = inclusiveDaysBetween(new Date(`${earliestDate}T00:00:00`), refDate);
    }
  }

  return {
    ...base,
    periodEntries,
    periodLogs,
    completedBooksInPeriod,
    periodBooks,
    pagesByBookInPeriod,
    effectiveSpanDays,
  };
}

export function buildHybridDataset(
  books: readonly Book[],
  logs: readonly ReadingLog[],
  window: PeriodWindow,
  refDate: Date,
  calculateStreakInfo?: (logs: ReadingLog[], refDate: Date) => StreakInfo
): HybridDataset {
  const base = buildBaseHybridData(books, logs, refDate, calculateStreakInfo);
  return buildPeriodDataset(base, window, refDate);
}
