import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { formatLocalIsoDate } from '@core/utils/date-formatter';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import {
  AudiobookSessionTrackerService,
  formatAudiobookLogId,
} from './audiobook-session-tracker.service';

describe('AudiobookSessionTrackerService', () => {
  let tracker: AudiobookSessionTrackerService;
  let readingLogService: ReadingLogService;
  let appPreferences: AppPreferencesService;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date('2026-12-25T14:00:00.000Z'));

    TestBed.configureTestingModule({});
    readingLogService = TestBed.inject(ReadingLogService);
    appPreferences = TestBed.inject(AppPreferencesService);
    tracker = TestBed.inject(AudiobookSessionTrackerService);

    await readingLogService.clearAll();
    appPreferences.resetAudiobookPreferences();
    appPreferences.updatePreferences({ trackReadingTime: true });
  });

  afterEach(async () => {
    await tracker.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('logs active listening minutes on pause without counting paused time', async () => {
    tracker.startOrResume('book-audio-1');
    expect(tracker.isTracking()).toBe(true);
    expect(tracker.isPaused()).toBe(false);

    vi.advanceTimersByTime(125_000); // 2m 05s (2 checkpoints flushed + 5s remainder)
    await tracker.pause();
    expect(tracker.isPaused()).toBe(true);

    const afterPauseLogs = await readingLogService.getByBookId('book-audio-1');
    expect(afterPauseLogs).toHaveLength(1);
    expect(afterPauseLogs[0].timeSpentMinutes).toBe(2);

    // Paused for 10 minutes — must not count!
    vi.advanceTimersByTime(10 * 60_000);
    const pausedFlush = await tracker.flush();
    expect(pausedFlush).toBeNull();

    // Resume for 55s (total remainder 5s + 55s = 60s -> +1 minute merged into same daily row)
    tracker.startOrResume('book-audio-1');
    vi.advanceTimersByTime(55_000);
    const stopSummary = await tracker.stop();
    expect(stopSummary?.timeSpentMinutes).toBe(1);

    const today = formatLocalIsoDate(new Date('2026-12-25T14:00:00.000Z'));
    const logs = await readingLogService.getByBookId('book-audio-1');
    expect(logs).toHaveLength(1);
    expect(logs[0].id).toBe(formatAudiobookLogId('book-audio-1', today));
    expect(logs[0].pagesRead).toBe(0);
    expect(logs[0].timeSpentMinutes).toBe(3);
  });

  it('does not flush sessions under the 1-minute threshold but preserves sub-minute remainder', async () => {
    tracker.startOrResume('book-short-1');
    vi.advanceTimersByTime(35_000);
    expect(await tracker.pause()).toBeNull();
    expect(await readingLogService.getByBookId('book-short-1')).toHaveLength(0);

    // Second 30s burst completes 65s -> 1 minute logged
    tracker.startOrResume('book-short-1');
    vi.advanceTimersByTime(30_000);
    const summary = await tracker.pause();
    expect(summary?.timeSpentMinutes).toBe(1);
    const logs = await readingLogService.getByBookId('book-short-1');
    expect(logs).toHaveLength(1);
    expect(logs[0].timeSpentMinutes).toBe(1);
  });

  it('prevents double-counting when pause, flush, and pagehide fire back-to-back', async () => {
    tracker.startOrResume('book-dedup-1');
    vi.advanceTimersByTime(55_000);
    await tracker.pause(); // 55s remainder saved
    tracker.startOrResume('book-dedup-1');
    vi.advanceTimersByTime(15_000); // 70s total, before next 60s checkpoint tick

    const p1 = tracker.pause();
    window.dispatchEvent(new Event('pagehide'));
    const p2 = tracker.flush();
    const [r1, r2] = await Promise.all([p1, p2]);

    expect(r1?.timeSpentMinutes).toBe(1);
    expect(r2).toBeNull();

    const logs = await readingLogService.getByBookId('book-dedup-1');
    expect(logs).toHaveLength(1);
    expect(logs[0].timeSpentMinutes).toBe(1);
  });

  it('flushes previous book minutes when switching directly to another audiobook', async () => {
    tracker.startOrResume('book-a');
    vi.advanceTimersByTime(120_000); // 2 min

    tracker.startOrResume('book-b');
    vi.advanceTimersByTime(60_000); // 1 min
    await tracker.stop();

    const logsA = await readingLogService.getByBookId('book-a');
    const logsB = await readingLogService.getByBookId('book-b');
    expect(logsA).toHaveLength(1);
    expect(logsA[0].timeSpentMinutes).toBe(2);
    expect(logsB).toHaveLength(1);
    expect(logsB[0].timeSpentMinutes).toBe(1);
  });

  it('respects audiobookAutoLogSessions = false and trackReadingTime = false opt-outs', async () => {
    appPreferences.updatePreferences({ audiobookAutoLogSessions: false });
    tracker.startOrResume('book-optout-1');
    vi.advanceTimersByTime(5 * 60_000);
    expect(await tracker.stop()).toBeNull();
    expect(await readingLogService.getByBookId('book-optout-1')).toHaveLength(0);

    appPreferences.updatePreferences({ audiobookAutoLogSessions: true, trackReadingTime: false });
    tracker.startOrResume('book-optout-2');
    vi.advanceTimersByTime(5 * 60_000);
    expect(await tracker.stop()).toBeNull();
    expect(await readingLogService.getByBookId('book-optout-2')).toHaveLength(0);
  });

  it('auto-flushes checkpoints every 60 seconds during active playback', async () => {
    tracker.startOrResume('book-checkpoint-1');
    vi.advanceTimersByTime(60_000);

    await vi.waitFor(async () => {
      const logs = await readingLogService.getByBookId('book-checkpoint-1');
      expect(logs).toHaveLength(1);
      expect(logs[0].timeSpentMinutes).toBe(1);
      expect(logs[0].source).toBe('audiobook');
    });
  });

  it('tracks source: audiobook and accumulates progressPercentDelta without counting seeks', async () => {
    tracker.startOrResume('book-delta-1', { positionSeconds: 100, totalDurationSeconds: 1000 });
    tracker.updatePosition(160, 1000); // +6.00%
    vi.advanceTimersByTime(60_000);
    await tracker.pause();

    // Jump to 700s while paused/seeking — must NOT count +54%
    tracker.startOrResume('book-delta-1', { positionSeconds: 700, totalDurationSeconds: 1000 });
    tracker.syncPositionAnchor(700, 1000);
    tracker.updatePosition(725, 1000); // +2.50%
    vi.advanceTimersByTime(60_000);
    await tracker.stop();

    await vi.waitFor(async () => {
      const logs = await readingLogService.getByBookId('book-delta-1');
      expect(logs).toHaveLength(1);
      expect(logs[0].source).toBe('audiobook');
      expect(logs[0].pagesRead).toBe(0);
      expect(logs[0].timeSpentMinutes).toBe(2);
      expect(logs[0].progressPercentDelta).toBe(8.5);
      expect(logs[0].startFraction).toBe(0.1);
      expect(logs[0].endFraction).toBe(0.725);
    });
  });
});
