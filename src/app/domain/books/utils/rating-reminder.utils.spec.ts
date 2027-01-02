import { describe, expect, it } from 'vitest';
import { Book } from '../models/book.model';
import {
  findDueReminderBook,
  parseRatingReminders,
  pruneStaleReminders,
  ratingReminderIntervalToMs,
} from './rating-reminder.utils';

const book: Book = {
  id: 'b',
  title: 'Book',
  author: 'Author',
  totalPages: 100,
  currentPage: 100,
  status: 'completed',
  createdAt: '2025-01-01',
  updatedAt: '2025-01-01',
};

describe('rating reminders', () => {
  it('parses valid entries once and discards malformed records', () => {
    const entry = { bookId: 'b', remindAtIso: '2025-01-01', dismissed: false };
    expect(parseRatingReminders([entry, entry, { bookId: '', dismissed: false }, null])).toEqual([
      entry,
    ]);
    expect(parseRatingReminders(null)).toEqual([]);
  });
  it('honors snoozed and dismissed entries and eligibility', () => {
    const now = Date.parse('2025-01-03');
    const due = { bookId: 'b', remindAtIso: '2025-01-02', dismissed: false };
    expect(findDueReminderBook([due], [book], now)).toEqual(book);
    expect(findDueReminderBook([{ ...due, dismissed: true }], [book], now)).toBeNull();
    expect(findDueReminderBook([{ ...due, remindAtIso: '2025-01-04' }], [book], now)).toBeNull();
    expect(pruneStaleReminders([due], [{ ...book, rating: 5 }])).toEqual([]);
    expect(ratingReminderIntervalToMs('3d')).toBe(3 * 86400000);
    expect(ratingReminderIntervalToMs('off')).toBeNull();
  });
});

describe('rating reminder persistence', () => {
  it('persists snoozes and dismissals for rehydration', async () => {
    const { TestBed } = await import('@angular/core/testing');
    const { signal } = await import('@angular/core');
    const { BooksService } = await import('../services/books.service');
    const { AppPreferencesService } = await import('@core/services/app-preferences.service');
    const { RatingReminderService } = await import('../services/rating-reminder.service');
    const { RATING_REMINDERS_STORAGE_KEY } = await import('./rating-reminder.utils');
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        { provide: BooksService, useValue: { books: signal([book]), getAll: async () => [book] } },
        { provide: AppPreferencesService, useValue: { ratingReminderInterval: signal('3d') } },
      ],
    });
    const service = TestBed.inject(RatingReminderService);
    const now = Date.parse('2025-01-01T00:00:00Z');
    service.scheduleLater(book.id, now);
    const saved = JSON.parse(
      localStorage.getItem(RATING_REMINDERS_STORAGE_KEY) ?? 'null'
    ) as unknown;
    expect(parseRatingReminders(saved)).toEqual([
      { bookId: book.id, remindAtIso: '2025-01-04T00:00:00.000Z', dismissed: false },
    ]);
    service.refreshDueClock(now + 3 * 86400000);
    expect(service.dueReminderBook()).toEqual(book);
    service.dismissBook(book.id);
    service.rehydrateFromStorage();
    expect(service.entries()).toEqual([{ bookId: book.id, remindAtIso: null, dismissed: true }]);
    expect(service.dueReminderBook()).toBeNull();
    localStorage.clear();
  });
});
