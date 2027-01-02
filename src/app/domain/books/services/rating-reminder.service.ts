import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { Book, BookStatus } from '../models/book.model';
import { BooksService } from './books.service';
import {
  MAX_RATING_REMINDER_ENTRIES,
  RATING_REMINDERS_STORAGE_KEY,
  RatingReminderEntry,
  findDueReminderBook,
  isEligibleForRatingReminder,
  parseRatingReminders,
  pruneStaleReminders,
  ratingReminderIntervalToMs,
} from '../utils/rating-reminder.utils';

@Injectable({
  providedIn: 'root',
})
export class RatingReminderService {
  private readonly document = inject(DOCUMENT);
  private readonly booksService = inject(BooksService);
  private readonly appPreferences = inject(AppPreferencesService);

  private readonly _booksReady = signal(false);
  private readonly _clockMs = signal(Date.now());
  private readonly _entries = signal<RatingReminderEntry[]>(this.loadFromStorage());

  readonly entries = this._entries.asReadonly();
  readonly activePromptBookId = signal<string | null>(null);

  readonly activePromptBook = computed<Book | null>(() => {
    const id = this.activePromptBookId();
    if (!id) {
      return null;
    }
    return this.booksService.books().find((book) => book.id === id) ?? null;
  });

  readonly dueReminderBook = computed<Book | null>(() => {
    if (this.appPreferences.ratingReminderInterval() === 'off') {
      return null;
    }
    return findDueReminderBook(this._entries(), this.booksService.books(), this._clockMs());
  });

  constructor() {
    if (typeof this.booksService.getAll === 'function') {
      void this.booksService.getAll().then(() => {
        this._booksReady.set(true);
      });
    } else {
      this._booksReady.set(true);
    }

    effect(() => {
      if (!this._booksReady() || typeof this.booksService.books !== 'function') {
        return;
      }
      const books = this.booksService.books();
      untracked(() => {
        const current = this._entries();
        if (current.length === 0) {
          return;
        }
        const pruned = pruneStaleReminders(current, books);
        if (pruned.length !== current.length) {
          this.persistEntries(pruned);
        }
      });
    });
  }

  notifyBookCompleted(book: Book, previousStatus?: BookStatus): void {
    if (previousStatus === 'completed' || !isEligibleForRatingReminder(book)) {
      return;
    }
    if (this.appPreferences.ratingReminderInterval() === 'off') {
      return;
    }
    const existing = this._entries().find((entry) => entry.bookId === book.id);
    if (existing?.dismissed) {
      return;
    }
    this.activePromptBookId.set(book.id);
  }

  openPrompt(bookId: string): void {
    if (!bookId.trim()) {
      return;
    }
    this.activePromptBookId.set(bookId);
  }

  closePrompt(): void {
    this.activePromptBookId.set(null);
  }

  scheduleLater(bookId: string, nowMs: number = Date.now()): void {
    const intervalMs = ratingReminderIntervalToMs(this.appPreferences.ratingReminderInterval());
    if (intervalMs === null) {
      this.dismissBook(bookId);
      return;
    }

    const remindAtIso = new Date(nowMs + intervalMs).toISOString();
    const next = this._entries().filter((entry) => entry.bookId !== bookId);
    next.push({
      bookId,
      remindAtIso,
      dismissed: false,
    });
    this.persistEntries(next.slice(-MAX_RATING_REMINDER_ENTRIES));
    this._clockMs.set(nowMs);
    if (this.activePromptBookId() === bookId) {
      this.activePromptBookId.set(null);
    }
  }

  dismissBook(bookId: string): void {
    const next = this._entries().filter((entry) => entry.bookId !== bookId);
    next.push({
      bookId,
      remindAtIso: null,
      dismissed: true,
    });
    this.persistEntries(next.slice(-MAX_RATING_REMINDER_ENTRIES));
    if (this.activePromptBookId() === bookId) {
      this.activePromptBookId.set(null);
    }
  }

  clearForBook(bookId: string): void {
    const current = this._entries();
    const next = current.filter((entry) => entry.bookId !== bookId);
    if (next.length !== current.length) {
      this.persistEntries(next);
    }
    if (this.activePromptBookId() === bookId) {
      this.activePromptBookId.set(null);
    }
  }

  clearAll(): void {
    this._entries.set([]);
    this.activePromptBookId.set(null);
    try {
      this.document.defaultView?.localStorage?.removeItem(RATING_REMINDERS_STORAGE_KEY);
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }

  refreshDueClock(nowMs: number = Date.now()): void {
    this._clockMs.set(nowMs);
  }

  rehydrateFromStorage(): void {
    this._entries.set(this.loadFromStorage());
  }

  private loadFromStorage(): RatingReminderEntry[] {
    try {
      const raw = this.document.defaultView?.localStorage?.getItem(RATING_REMINDERS_STORAGE_KEY);
      if (!raw) {
        return [];
      }
      const parsedJson: unknown = JSON.parse(raw);
      return parseRatingReminders(parsedJson);
    } catch {
      return [];
    }
  }

  private persistEntries(entries: RatingReminderEntry[]): void {
    const bounded = entries.slice(-MAX_RATING_REMINDER_ENTRIES);
    this._entries.set(bounded);
    try {
      const ls = this.document.defaultView?.localStorage;
      if (bounded.length === 0) {
        ls?.removeItem(RATING_REMINDERS_STORAGE_KEY);
      } else {
        ls?.setItem(RATING_REMINDERS_STORAGE_KEY, JSON.stringify(bounded));
      }
    } catch {
      // Ignore quota/storage access errors in restricted environments
    }
  }
}
