import { DOCUMENT, DestroyRef, Injectable, inject, signal } from '@angular/core';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { formatLocalIsoDate } from '@core/utils/date-formatter';
import { ReadingLog } from '@domain/books/models/book.model';
import { ReadingLogService } from '@domain/books/services/reading-log.service';

export interface AudiobookSessionLogSummary {
  bookId: string;
  date: string;
  timeSpentMinutes: number;
}

const CHECKPOINT_INTERVAL_MS = 60_000;
const MS_PER_MINUTE = 60_000;

/**
 * Builds a deterministic daily audiobook-session ReadingLog ID so multiple listening
 * bursts on the same book and day merge cleanly into a single row.
 */
export function formatAudiobookLogId(bookId: string, isoDate: string): string {
  return `audio-${bookId}-${isoDate}`.slice(0, 128);
}

/**
 * Tracks active audiobook listening duration (never counting paused time) and flushes
 * whole-minute `ReadingLog` entries on checkpoints, pauses, book switches, `closePlayer()`,
 * and `window` `pagehide` without double-counting.
 */
@Injectable({ providedIn: 'root' })
export class AudiobookSessionTrackerService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly readingLogService = inject(ReadingLogService);
  private readonly appPreferences = inject(AppPreferencesService);

  readonly isTracking = signal(false);
  readonly isPaused = signal(false);
  readonly lastLoggedSummary = signal<AudiobookSessionLogSummary | null>(null);

  private sessionToken = 0;
  private activeBookId: string | null = null;
  private totalActiveMs = 0;
  private unflushedActiveMs = 0;
  private resumedAtMs: number | null = null;
  private checkpointIntervalId: ReturnType<typeof setInterval> | null = null;
  private listenerAttached = false;
  private flushQueue: Promise<AudiobookSessionLogSummary | null> = Promise.resolve(null);

  private readonly onPageHide = (): void => {
    if (!this.isTracking()) {
      return;
    }
    void this.flush();
  };

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.cleanupTimersAndListeners();
    });
  }

  /**
   * Starts tracking (or resumes if already paused on the same book).
   * Switching to a different book flushes the previous book's pending minutes first.
   */
  startOrResume(bookId: string): void {
    const trimmed = bookId.trim();
    if (!trimmed) {
      return;
    }

    if (this.activeBookId && this.activeBookId !== trimmed) {
      const prevBookId = this.activeBookId;
      this.accumulateActiveElapsed();
      const pendingMs = this.unflushedActiveMs;
      this.unflushedActiveMs = 0;
      this.resumedAtMs = null;
      if (pendingMs >= MS_PER_MINUTE) {
        this.enqueueWrite(prevBookId, Math.floor(pendingMs / MS_PER_MINUTE));
      }
      this.resetCountersForBook(trimmed);
    } else if (!this.activeBookId) {
      this.resetCountersForBook(trimmed);
    } else if (this.resumedAtMs === null) {
      this.resumedAtMs = Date.now();
    }

    this.isTracking.set(true);
    this.isPaused.set(false);
    this.ensureTimersAndListeners();
  }

  /**
   * Pauses active time accumulation immediately and flushes any whole minutes accrued.
   */
  pause(): Promise<AudiobookSessionLogSummary | null> {
    if (!this.isTracking()) {
      return Promise.resolve(null);
    }
    this.accumulateActiveElapsed();
    this.resumedAtMs = null;
    this.isPaused.set(true);
    this.clearCheckpointInterval();
    return this.flush(this.sessionToken);
  }

  /**
   * Flushes any complete accrued minutes to today's `audio-<bookId>-<date>` ReadingLog row.
   * Sub-minute remainders are preserved while the session stays active so short bursts add up.
   */
  flush(expectedToken?: number): Promise<AudiobookSessionLogSummary | null> {
    this.flushQueue = this.flushQueue
      .catch(() => null)
      .then(() => this.performFlush(expectedToken));
    return this.flushQueue;
  }

  /**
   * Flushes remaining whole minutes, detaches timers/listeners, and clears tracking state.
   */
  async stop(): Promise<AudiobookSessionLogSummary | null> {
    if (!this.isTracking()) {
      return null;
    }
    const token = this.sessionToken;
    this.accumulateActiveElapsed();
    this.resumedAtMs = null;
    const summary = await this.flush(token);
    if (token !== this.sessionToken) {
      return summary;
    }

    this.cleanupTimersAndListeners();
    this.activeBookId = null;
    this.totalActiveMs = 0;
    this.unflushedActiveMs = 0;
    this.isTracking.set(false);
    this.isPaused.set(false);
    return summary;
  }

  getActiveSeconds(): number {
    const liveDelta =
      this.resumedAtMs !== null && !this.isPaused()
        ? Math.max(0, Date.now() - this.resumedAtMs)
        : 0;
    return Math.floor((this.totalActiveMs + liveDelta) / 1000);
  }

  private resetCountersForBook(bookId: string): void {
    this.sessionToken += 1;
    this.activeBookId = bookId;
    this.totalActiveMs = 0;
    this.unflushedActiveMs = 0;
    this.resumedAtMs = Date.now();
  }

  private accumulateActiveElapsed(): void {
    if (this.resumedAtMs === null) {
      return;
    }
    const now = Date.now();
    const elapsed = Math.max(0, now - this.resumedAtMs);
    this.totalActiveMs += elapsed;
    this.unflushedActiveMs += elapsed;
    this.resumedAtMs = now;
  }

  private async performFlush(expectedToken?: number): Promise<AudiobookSessionLogSummary | null> {
    if (expectedToken !== undefined && expectedToken !== this.sessionToken) {
      return null;
    }
    const bookId = this.activeBookId;
    if (!bookId) {
      return null;
    }

    this.accumulateActiveElapsed();

    if (
      !this.appPreferences.audiobookAutoLogSessions() ||
      !this.appPreferences.trackReadingTime()
    ) {
      this.unflushedActiveMs = 0;
      return null;
    }

    const wholeMinutes = Math.floor(this.unflushedActiveMs / MS_PER_MINUTE);
    if (wholeMinutes < 1) {
      return null;
    }

    // Consume whole minutes synchronously before async persistence to prevent double-counting.
    this.unflushedActiveMs -= wholeMinutes * MS_PER_MINUTE;
    return this.writeMinutesLog(bookId, wholeMinutes);
  }

  private enqueueWrite(bookId: string, minutes: number): void {
    if (
      !this.appPreferences.audiobookAutoLogSessions() ||
      !this.appPreferences.trackReadingTime()
    ) {
      return;
    }
    this.flushQueue = this.flushQueue
      .catch(() => null)
      .then(() => this.writeMinutesLog(bookId, minutes));
  }

  private async writeMinutesLog(
    bookId: string,
    minutesDelta: number
  ): Promise<AudiobookSessionLogSummary | null> {
    if (minutesDelta < 1) {
      return null;
    }

    const today = formatLocalIsoDate();
    const logId = formatAudiobookLogId(bookId, today);
    const existingLogs = await this.readingLogService.getByBookId(bookId);
    const existing = existingLogs.find((log) => log.id === logId);

    if (existing) {
      const updatedLog: ReadingLog = {
        ...existing,
        timeSpentMinutes: (existing.timeSpentMinutes ?? 0) + minutesDelta,
      };
      await this.readingLogService.update(existing.id, updatedLog, {
        skipBookProgressSync: true,
        skipUndo: true,
      });
    } else {
      const newLog: ReadingLog = {
        id: logId,
        bookId,
        date: today,
        pagesRead: 0,
        timeSpentMinutes: minutesDelta,
        createdAt: new Date().toISOString(),
      };
      await this.readingLogService.add(newLog, {
        skipBookProgressSync: true,
        skipUndo: true,
      });
    }

    const summary: AudiobookSessionLogSummary = {
      bookId,
      date: today,
      timeSpentMinutes: minutesDelta,
    };
    this.lastLoggedSummary.set(summary);
    return summary;
  }

  private ensureTimersAndListeners(): void {
    if (!this.listenerAttached) {
      this.document.defaultView?.addEventListener('pagehide', this.onPageHide);
      this.listenerAttached = true;
    }
    if (this.checkpointIntervalId === null) {
      this.checkpointIntervalId = setInterval(() => {
        if (!this.isTracking() || this.isPaused()) {
          return;
        }
        void this.flush(this.sessionToken);
      }, CHECKPOINT_INTERVAL_MS);
    }
  }

  private clearCheckpointInterval(): void {
    if (this.checkpointIntervalId !== null) {
      clearInterval(this.checkpointIntervalId);
      this.checkpointIntervalId = null;
    }
  }

  private cleanupTimersAndListeners(): void {
    this.clearCheckpointInterval();
    if (this.listenerAttached) {
      this.document.defaultView?.removeEventListener('pagehide', this.onPageHide);
      this.listenerAttached = false;
    }
  }
}
