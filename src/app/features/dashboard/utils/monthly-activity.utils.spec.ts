import { describe, expect, it } from 'vitest';
import type { Book, ReadingLog } from '@domain/books/models/book.model';
import { buildMonthlyActivitySummary, formatActivityDuration } from './monthly-activity.utils';

function makeLog(overrides: Partial<ReadingLog> = {}): ReadingLog {
  return {
    id: overrides.id ?? 'log-1',
    bookId: overrides.bookId ?? 'book-1',
    date: overrides.date ?? '2026-03-10T18:30',
    pagesRead: overrides.pagesRead ?? 20,
    timeSpentMinutes: overrides.timeSpentMinutes,
    createdAt: overrides.createdAt ?? '2026-03-10T18:30:00.000Z',
  };
}

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: overrides.id ?? 'book-1',
    title: overrides.title ?? 'Dune',
    author: overrides.author ?? 'Frank Herbert',
    totalPages: overrides.totalPages ?? 500,
    currentPage: overrides.currentPage ?? 500,
    status: overrides.status ?? 'completed',
    endDate: overrides.endDate,
    readHistory: overrides.readHistory,
    createdAt: overrides.createdAt ?? '2026-01-01T00:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-03-10T00:00:00.000Z',
  };
}

describe('monthly-activity.utils', () => {
  it('returns empty totals and Mon–Sun aligned grid when there are no logs', () => {
    const ref = new Date(2026, 2, 15); // Sunday 2026-03-15
    const summary = buildMonthlyActivitySummary([], [], ref, 30);

    expect(summary.windowDays).toBe(30);
    expect(summary.startIso).toBe('2026-02-14'); // Saturday
    expect(summary.endIso).toBe('2026-03-15'); // Sunday
    expect(summary.totalPages).toBe(0);
    expect(summary.totalMinutes).toBe(0);
    expect(summary.booksCompleted).toBe(0);
    expect(summary.activeDays).toBe(0);
    expect(summary.cells.length % 7).toBe(0);
    expect(summary.cells.filter((c) => c.inWindow)).toHaveLength(30);
    expect(summary.cells.every((c) => c.intensity === 0)).toBe(true);
    expect(summary.cells.find((c) => c.dateIso === '2026-03-15')?.isToday).toBe(true);
  });

  it('handles leap-year February boundaries correctly', () => {
    const ref = new Date(2024, 2, 5); // 2024-03-05 (leap year)
    const logs = [
      makeLog({ id: 'l1', date: '2024-02-29T10:00', pagesRead: 40, timeSpentMinutes: 50 }),
    ];

    const summary = buildMonthlyActivitySummary(logs, [], ref, 30);

    expect(summary.startIso).toBe('2024-02-05');
    expect(summary.totalPages).toBe(40);
    expect(summary.totalMinutes).toBe(50);
    expect(summary.cells.some((c) => c.dateIso === '2024-02-29' && c.inWindow)).toBe(true);
    expect(summary.cells.find((c) => c.dateIso === '2024-02-29')?.intensity).toBe(4);
  });

  it('aggregates multiple logs per day, excludes out-of-window logs, and scales 0..4 buckets', () => {
    const ref = new Date(2026, 2, 15);
    const logs = [
      makeLog({ id: 'old', date: '2026-02-13T10:00', pagesRead: 200, timeSpentMinutes: 180 }),
      makeLog({ id: 'd1a', date: '2026-03-10T09:00', pagesRead: 10, timeSpentMinutes: 15 }),
      makeLog({ id: 'd1b', date: '2026-03-10T21:00', pagesRead: 15, timeSpentMinutes: 20 }), // total 25 (<=25% of 100 -> 1)
      makeLog({ id: 'd2', date: '2026-03-11T10:00', pagesRead: 50, timeSpentMinutes: 45 }), // 50% -> 2
      makeLog({ id: 'd3', date: '2026-03-12T10:00', pagesRead: 75, timeSpentMinutes: 60 }), // 75% -> 3
      makeLog({ id: 'd4', date: '2026-03-13T10:00', pagesRead: 100, timeSpentMinutes: 90 }), // 100% -> 4
      makeLog({ id: 'future', date: '2026-03-16T10:00', pagesRead: 80, timeSpentMinutes: 60 }),
    ];

    const summary = buildMonthlyActivitySummary(logs, [], ref, 30);

    expect(summary.totalPages).toBe(250);
    expect(summary.totalMinutes).toBe(230);
    expect(summary.activeDays).toBe(4);
    expect(summary.cells.find((c) => c.dateIso === '2026-03-10')?.intensity).toBe(1);
    expect(summary.cells.find((c) => c.dateIso === '2026-03-11')?.intensity).toBe(2);
    expect(summary.cells.find((c) => c.dateIso === '2026-03-12')?.intensity).toBe(3);
    expect(summary.cells.find((c) => c.dateIso === '2026-03-13')?.intensity).toBe(4);
    expect(summary.cells.find((c) => c.dateIso === '2026-03-14')?.intensity).toBe(0);
  });

  it('scales intensity using minutes when all active logs have zero pages', () => {
    const ref = new Date(2026, 2, 15);
    const logs = [
      makeLog({ id: 'm1', date: '2026-03-14T10:00', pagesRead: 0, timeSpentMinutes: 20 }),
      makeLog({ id: 'm2', date: '2026-03-15T10:00', pagesRead: 0, timeSpentMinutes: 80 }),
    ];

    const summary = buildMonthlyActivitySummary(logs, [], ref, 30);

    expect(summary.totalPages).toBe(0);
    expect(summary.totalMinutes).toBe(100);
    expect(summary.activeDays).toBe(2);
    expect(summary.cells.find((c) => c.dateIso === '2026-03-14')?.intensity).toBe(1);
    expect(summary.cells.find((c) => c.dateIso === '2026-03-15')?.intensity).toBe(4);
  });

  it('counts completed books once inside the rolling 30-day window (endDate or readHistory)', () => {
    const ref = new Date(2026, 2, 15);
    const books = [
      makeBook({ id: 'b1', status: 'completed', endDate: '2026-03-01' }),
      makeBook({
        id: 'b2',
        status: 'completed',
        endDate: '2026-03-12',
        readHistory: [{ id: 's1', finishDate: '2026-03-12' }],
      }),
      makeBook({ id: 'b3', status: 'completed', endDate: '2026-01-10' }),
      makeBook({
        id: 'b4',
        status: 'reading',
        readHistory: [{ id: 's2', finishDate: '2026-03-05' }],
      }),
      makeBook({ id: 'b5', status: 'reading', endDate: '2026-03-14' }),
    ];

    const summary = buildMonthlyActivitySummary([], books, ref, 30);
    expect(summary.booksCompleted).toBe(3);
  });

  it('formats durations compactly', () => {
    expect(formatActivityDuration(0, 'h', 'min')).toBe('0 min');
    expect(formatActivityDuration(45, 'h', 'min')).toBe('45 min');
    expect(formatActivityDuration(120, 'h', 'min')).toBe('2 h');
    expect(formatActivityDuration(135, 'h', 'min')).toBe('2 h 15 min');
  });
});
