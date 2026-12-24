import { TestBed } from '@angular/core/testing';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { Book } from '../models/book.model';
import { BooksService } from './books.service';
import { RatingReminderService } from './rating-reminder.service';
import {
  RATING_REMINDERS_STORAGE_KEY,
  parseRatingReminders,
  ratingReminderIntervalToMs,
} from '../utils/rating-reminder.utils';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: overrides.id ?? 'book-1',
    title: overrides.title ?? 'Dune',
    author: overrides.author ?? 'Frank Herbert',
    status: overrides.status ?? 'completed',
    totalPages: overrides.totalPages ?? 500,
    currentPage: overrides.currentPage ?? 500,
    format: overrides.format ?? { id: 'fmt-physical', name: 'Physical' },
    createdAt: overrides.createdAt ?? '2026-01-01T00:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

describe('RatingReminderService', () => {
  let service: RatingReminderService;
  let booksService: BooksService;
  let appPreferences: AppPreferencesService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    booksService = TestBed.inject(BooksService);
    appPreferences = TestBed.inject(AppPreferencesService);
    service = TestBed.inject(RatingReminderService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('converts reminder intervals to milliseconds accurately', () => {
    expect(ratingReminderIntervalToMs('off')).toBeNull();
    expect(ratingReminderIntervalToMs('1d')).toBe(86_400_000);
    expect(ratingReminderIntervalToMs('3d')).toBe(259_200_000);
    expect(ratingReminderIntervalToMs('7d')).toBe(604_800_000);
  });

  it('sanitizes and deduplicates malformed stored reminder entries', () => {
    const parsed = parseRatingReminders([
      { bookId: 'b1', remindAtIso: '2026-05-01T00:00:00.000Z', dismissed: false },
      { bookId: 'b1', remindAtIso: '2026-05-02T00:00:00.000Z', dismissed: true },
      { bookId: '', remindAtIso: '2026-05-01T00:00:00.000Z', dismissed: false },
      { wrong: true },
    ]);

    expect(parsed).toEqual([
      { bookId: 'b1', remindAtIso: '2026-05-01T00:00:00.000Z', dismissed: false },
    ]);
  });

  it('opens prompt only when book transitions to completed without a rating', () => {
    const book = makeBook({ id: 'b-unrated', status: 'completed', rating: undefined });

    service.notifyBookCompleted(book, 'reading');
    expect(service.activePromptBookId()).toBe('b-unrated');

    service.closePrompt();
    expect(service.activePromptBookId()).toBeNull();

    // Rating 0 (default unrated value from BookEditModal form) is still eligible
    service.notifyBookCompleted(makeBook({ id: 'b-zero', rating: 0 }), 'reading');
    expect(service.activePromptBookId()).toBe('b-zero');
    service.closePrompt();

    // Already completed -> should not re-open
    service.notifyBookCompleted(book, 'completed');
    expect(service.activePromptBookId()).toBeNull();

    // Already rated -> should not open
    service.notifyBookCompleted(makeBook({ id: 'b-rated', rating: 4 }), 'reading');
    expect(service.activePromptBookId()).toBeNull();

    // Interval off -> should not open
    appPreferences.setRatingReminderInterval('off');
    service.notifyBookCompleted(book, 'reading');
    expect(service.activePromptBookId()).toBeNull();
  });

  it('schedules a future reminder and surfaces dueReminderBook once time passes', () => {
    const book = makeBook({ id: 'b-due', status: 'completed', rating: undefined });
    booksService.books.set([book]);
    appPreferences.setRatingReminderInterval('3d');

    const baseMs = Date.parse('2026-06-01T12:00:00.000Z');
    service.openPrompt(book.id);
    service.scheduleLater(book.id, baseMs);

    expect(service.activePromptBookId()).toBeNull();
    expect(service.dueReminderBook()).toBeNull();

    // Before 3 days have elapsed
    service.refreshDueClock(baseMs + 2 * 86_400_000);
    expect(service.dueReminderBook()).toBeNull();

    // After 3 days have elapsed
    service.refreshDueClock(baseMs + 3 * 86_400_000);
    expect(service.dueReminderBook()?.id).toBe('b-due');

    // Hydrates from localStorage
    const raw = localStorage.getItem(RATING_REMINDERS_STORAGE_KEY);
    expect(raw).toBeTruthy();
  });

  it('dismisses a book permanently so it will not prompt again', () => {
    const book = makeBook({ id: 'b-dismiss', status: 'completed', rating: undefined });
    booksService.books.set([book]);

    service.dismissBook(book.id);
    service.notifyBookCompleted(book, 'reading');

    expect(service.activePromptBookId()).toBeNull();
    expect(service.dueReminderBook()).toBeNull();
  });

  it('automatically prunes entries when books are rated, deleted, or moved out of completed', async () => {
    const book = makeBook({ id: 'b-prune', status: 'completed', rating: undefined });
    booksService.books.set([book]);
    service.scheduleLater(book.id, Date.parse('2026-01-01T00:00:00.000Z'));
    expect(service.entries()).toHaveLength(1);

    await booksService.getAll();
    booksService.books.set([{ ...book, rating: 5 }]);
    TestBed.flushEffects();

    expect(service.entries()).toHaveLength(0);
    expect(localStorage.getItem(RATING_REMINDERS_STORAGE_KEY)).toBeNull();
  });

  it('clears all persisted entries on clearAll()', () => {
    service.scheduleLater('b-1');
    service.dismissBook('b-2');
    expect(service.entries()).toHaveLength(2);

    service.clearAll();
    expect(service.entries()).toHaveLength(0);
    expect(service.activePromptBookId()).toBeNull();
    expect(localStorage.getItem(RATING_REMINDERS_STORAGE_KEY)).toBeNull();
  });
});
