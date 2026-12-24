import * as z from 'zod';
import { RatingReminderInterval } from '@core/models/app-preferences.model';
import { Book } from '../models/book.model';

export const RATING_REMINDERS_STORAGE_KEY = 'pawlum_rating_reminders';
export const MAX_RATING_REMINDER_ENTRIES = 500;

export const RatingReminderEntrySchema = z.object({
  bookId: z.string().min(1).max(128),
  remindAtIso: z.string().min(1).max(64).nullable(),
  dismissed: z.boolean(),
});

export const RatingReminderListSchema = z
  .array(RatingReminderEntrySchema)
  .max(MAX_RATING_REMINDER_ENTRIES);

export type RatingReminderEntry = z.infer<typeof RatingReminderEntrySchema>;

const MS_PER_DAY = 86_400_000;

export function ratingReminderIntervalToMs(interval: RatingReminderInterval): number | null {
  switch (interval) {
    case '1d':
      return MS_PER_DAY;
    case '3d':
      return 3 * MS_PER_DAY;
    case '7d':
      return 7 * MS_PER_DAY;
    case 'off':
      return null;
  }
}

export function parseRatingReminders(raw: unknown): RatingReminderEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const seen = new Set<string>();
  const result: RatingReminderEntry[] = [];

  for (const item of raw) {
    if (result.length >= MAX_RATING_REMINDER_ENTRIES) {
      break;
    }
    const parsed = RatingReminderEntrySchema.safeParse(item);
    if (!parsed.success || seen.has(parsed.data.bookId)) {
      continue;
    }
    seen.add(parsed.data.bookId);
    result.push(parsed.data);
  }

  return result;
}

export function isEligibleForRatingReminder(book: Book): boolean {
  return book.status === 'completed' && (book.rating == null || book.rating <= 0);
}

export function pruneStaleReminders(
  entries: readonly RatingReminderEntry[],
  books: readonly Book[]
): RatingReminderEntry[] {
  if (entries.length === 0) {
    return [];
  }

  const bookMap = new Map<string, Book>();
  for (const book of books) {
    bookMap.set(book.id, book);
  }

  return entries.filter((entry) => {
    const book = bookMap.get(entry.bookId);
    return book !== undefined && isEligibleForRatingReminder(book);
  });
}

export function findDueReminderBook(
  entries: readonly RatingReminderEntry[],
  books: readonly Book[],
  nowMs: number
): Book | null {
  if (entries.length === 0 || books.length === 0) {
    return null;
  }

  const bookMap = new Map<string, Book>();
  for (const book of books) {
    bookMap.set(book.id, book);
  }

  let earliestBook: Book | null = null;
  let earliestMs = Number.POSITIVE_INFINITY;

  for (const entry of entries) {
    if (entry.dismissed || !entry.remindAtIso) {
      continue;
    }
    const remindAtMs = Date.parse(entry.remindAtIso);
    if (!Number.isFinite(remindAtMs) || remindAtMs > nowMs) {
      continue;
    }
    const book = bookMap.get(entry.bookId);
    if (!book || !isEligibleForRatingReminder(book)) {
      continue;
    }
    if (remindAtMs < earliestMs) {
      earliestMs = remindAtMs;
      earliestBook = book;
    }
  }

  return earliestBook;
}
