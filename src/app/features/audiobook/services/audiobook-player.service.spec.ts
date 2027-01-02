import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { CoverBlobService } from '@core/services/cover-blob.service';
import {
  AudiobookMetadataRecord,
  AudiobookTrackRecord,
} from '@domain/books/models/audiobook.model';
import { Book } from '@domain/books/models/book.model';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { BooksService } from '@domain/books/services/books.service';
import { RatingReminderService } from '@domain/books/services/rating-reminder.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { PLAYER_STATE_STORAGE_KEY } from '@features/audiobook/models/audiobook-player.model';
import { AudiobookPlayerService } from './audiobook-player.service';

class MockAudioElement {
  preload = '';
  src = '';
  currentTime = 0;
  volume = 1;
  playbackRate = 1;
  paused = true;
  preservesPitch = false;
  webkitPreservesPitch = false;
  mozPreservesPitch = false;
  private readonly listeners = new Map<string, Set<EventListener>>();

  addEventListener(type: string, listener: EventListener): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: EventListener): void {
    this.listeners.get(type)?.delete(listener);
  }

  removeAttribute(name: string): void {
    if (name === 'src') {
      this.src = '';
    }
  }

  load(): void {
    // No-op in mock
  }

  play = vi.fn(async () => {
    this.paused = false;
    this.dispatch('play');
  });

  pause = vi.fn(() => {
    this.paused = true;
    this.dispatch('pause');
  });

  dispatch(type: string): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(new Event(type));
    }
  }
}

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'Mistborn',
    author: 'Brandon Sanderson',
    series: { id: 'saga-1', name: 'Mistborn Era 1', volumeNumber: 1 },
    totalPages: 541,
    currentPage: 0,
    status: 'reading',
    coverUrl: 'idb-cover://book-1',
    createdAt: '2026-12-25T10:00:00.000Z',
    updatedAt: '2026-12-25T10:00:00.000Z',
    ...overrides,
  };
}

function makeBundle(
  bookId: string,
  durations: number[] = [100, 120]
): { tracks: AudiobookTrackRecord[]; metadata: AudiobookMetadataRecord } {
  let cursor = 0;
  const tracks: AudiobookTrackRecord[] = durations.map((duration, idx) => {
    const blob = new Blob([`audio-${bookId}-${idx}`], { type: 'audio/mpeg' });
    return {
      id: `${bookId}::t-${idx}`,
      bookId,
      trackIndex: idx,
      title: `Track ${idx + 1}`,
      fileName: `track-${idx + 1}.mp3`,
      mimeType: 'audio/mpeg',
      format: 'mp3',
      durationSeconds: duration,
      sizeBytes: blob.size,
      uploadedAt: '2026-12-25T10:00:00.000Z',
      blob,
    };
  });

  const chapters = tracks.map((t, idx) => {
    const startSeconds = cursor;
    cursor += t.durationSeconds;
    return {
      id: `${bookId}::ch-${idx}`,
      title: `Chapter ${idx + 1}`,
      startSeconds,
      endSeconds: cursor,
      trackIndex: idx,
    };
  });

  const metadata: AudiobookMetadataRecord = {
    bookId,
    format: 'mp3',
    narrator: 'Michael Kramer',
    totalDurationSeconds: cursor,
    totalSizeBytes: tracks.reduce((sum, t) => sum + t.sizeBytes, 0),
    trackCount: tracks.length,
    tracks: tracks.map(({ blob: _blob, ...info }) => info),
    chapters,
    positionSeconds: 0,
    bookmarks: [],
    uploadedAt: '2026-12-25T10:00:00.000Z',
    updatedAt: '2026-12-25T10:00:00.000Z',
  };

  return { tracks, metadata };
}

describe('AudiobookPlayerService', () => {
  const originalAudio = (window as { Audio?: unknown }).Audio;
  const originalMediaSessionDescriptor = Object.getOwnPropertyDescriptor(navigator, 'mediaSession');
  const originalMediaMetadata = (globalThis as { MediaMetadata?: unknown }).MediaMetadata;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  let audioInstances: MockAudioElement[];
  let createdUrls: string[];
  let revokedUrls: string[];
  let mediaSessionHandlers: Map<string, (details: MediaSessionActionDetails) => void>;
  let mockMediaSession: {
    metadata: unknown;
    playbackState: MediaSessionPlaybackState;
    setActionHandler: ReturnType<typeof vi.fn>;
    setPositionState: ReturnType<typeof vi.fn>;
  };

  let player: AudiobookPlayerService;
  let booksService: BooksService;
  let audiobookStorage: AudiobookStorageService;
  let appPreferences: AppPreferencesService;
  let coverBlob: CoverBlobService;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    localStorage.clear();
    audioInstances = [];
    createdUrls = [];
    revokedUrls = [];
    mediaSessionHandlers = new Map();

    (window as { Audio?: unknown }).Audio = class extends MockAudioElement {
      constructor() {
        super();
        audioInstances.push(this);
      }
    };

    URL.createObjectURL = vi.fn(() => {
      const url = `blob:mock/${createdUrls.length + 1}`;
      createdUrls.push(url);
      return url;
    });
    URL.revokeObjectURL = vi.fn((url: string) => {
      revokedUrls.push(url);
    });

    mockMediaSession = {
      metadata: null,
      playbackState: 'none',
      setActionHandler: vi.fn(
        (action: string, handler: ((details: MediaSessionActionDetails) => void) | null) => {
          if (handler) mediaSessionHandlers.set(action, handler);
          else mediaSessionHandlers.delete(action);
        }
      ),
      setPositionState: vi.fn(),
    };
    Object.defineProperty(navigator, 'mediaSession', {
      configurable: true,
      value: mockMediaSession,
    });
    (globalThis as { MediaMetadata?: unknown }).MediaMetadata = class {
      constructor(readonly init: MediaMetadataInit) {}
    };

    TestBed.configureTestingModule({});
    booksService = TestBed.inject(BooksService);
    audiobookStorage = TestBed.inject(AudiobookStorageService);
    appPreferences = TestBed.inject(AppPreferencesService);
    coverBlob = TestBed.inject(CoverBlobService);
    vi.spyOn(coverBlob, 'getObjectUrl').mockResolvedValue('blob:mock/cover-1');
    vi.spyOn(coverBlob, 'retainCover');
    vi.spyOn(coverBlob, 'releaseCover');

    player = TestBed.inject(AudiobookPlayerService);
    await booksService.clearAll();
    await audiobookStorage.clearAll();
    appPreferences.resetAudiobookPreferences();
  });

  afterEach(() => {
    player.closePlayer();
    vi.useRealTimers();
    (window as { Audio?: unknown }).Audio = originalAudio;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    if (originalMediaSessionDescriptor) {
      Object.defineProperty(navigator, 'mediaSession', originalMediaSessionDescriptor);
    } else {
      delete (navigator as { mediaSession?: unknown }).mediaSession;
    }
    (globalThis as { MediaMetadata?: unknown }).MediaMetadata = originalMediaMetadata;
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function seedBookAndBundle(
    bookOverrides: Partial<Book> = {},
    durations: number[] = [100, 120]
  ) {
    const book = makeBook(bookOverrides);
    const bundle = makeBundle(book.id, durations);
    await booksService.add(book);
    await audiobookStorage.saveBundle(bundle.tracks, bundle.metadata);
    return { book, bundle };
  }

  it('loads a book, preserves pitch, registers Media Session, and persists localStorage snapshot', async () => {
    appPreferences.updatePreferences({ audiobookDefaultSpeed: 1.5 });
    await seedBookAndBundle();

    const loaded = await player.loadBook('book-1', false);
    expect(loaded).toBe(true);
    expect(player.hasActiveBook()).toBe(true);
    expect(player.playbackState()).toBe('paused');
    expect(player.playbackRate()).toBe(1.5);
    expect(player.activeChapter()?.title).toBe('Chapter 1');
    expect(player.activeCoverUrl()).toBe('blob:mock/cover-1');
    expect(coverBlob.retainCover).toHaveBeenCalledWith('book-1');

    const audio = audioInstances[0];
    expect(audio.preservesPitch).toBe(true);
    expect(audio.playbackRate).toBe(1.5);
    expect(mockMediaSession.setPositionState).toHaveBeenCalledWith({
      duration: 220,
      position: 0,
      playbackRate: 1.5,
    });
    expect(mediaSessionHandlers.has('play')).toBe(true);
    expect(mediaSessionHandlers.has('seekto')).toBe(true);

    const saved = player.getLastPlayedState();
    expect(saved?.bookId).toBe('book-1');
    expect(saved?.playbackRate).toBe(1.5);
  });

  it('reports errors cleanly when book or tracks are missing', async () => {
    expect(await player.loadBook('missing-book')).toBe(false);
    expect(player.playbackState()).toBe('error');
    expect(player.error()?.code).toBe('NOT_FOUND');

    const book = makeBook({ id: 'empty-book' });
    const emptyMeta: AudiobookMetadataRecord = {
      ...makeBundle('empty-book', []).metadata,
      tracks: [],
      trackCount: 0,
      totalDurationSeconds: 0,
    };
    await booksService.add(book);
    await audiobookStorage.saveBundle([], emptyMeta);

    expect(await player.loadBook('empty-book')).toBe(false);
    expect(player.error()?.code).toBe('NO_TRACKS');
  });

  it('auto-advances across multiple tracks, revokes old ObjectURLs, and marks ended on last track', async () => {
    await seedBookAndBundle();
    await player.loadBook('book-1', true);
    const audio = audioInstances[0];
    const firstUrl = createdUrls[0];

    expect(player.isPlaying()).toBe(true);
    expect(player.currentTrackIndex()).toBe(0);

    audio.dispatch('ended');
    await vi.waitFor(() => {
      expect(player.currentTrackIndex()).toBe(1);
      expect(revokedUrls).toContain(firstUrl);
    });
    expect(player.activeChapter()?.title).toBe('Chapter 2');
    expect(player.isPlaying()).toBe(true);

    audio.dispatch('ended');
    await vi.waitFor(() => {
      expect(player.playbackState()).toBe('ended');
    });
    expect(player.currentGlobalSeconds()).toBe(220);
    expect(mockMediaSession.playbackState).toBe('paused');
  });

  it('auto-rewinds when resuming after a pause longer than 2 minutes', async () => {
    appPreferences.updatePreferences({ audiobookAutoRewindSeconds: 10 });
    await seedBookAndBundle();
    await player.loadBook('book-1', true);
    const audio = audioInstances[0];

    audio.currentTime = 50;
    audio.dispatch('timeupdate');
    expect(player.currentGlobalSeconds()).toBe(50);

    player.pause();
    vi.advanceTimersByTime(60_000);
    await player.play();
    expect(player.currentGlobalSeconds()).toBe(50);

    player.pause();
    vi.advanceTimersByTime(125_000);
    await player.play();
    expect(player.currentGlobalSeconds()).toBe(40);
    expect(audio.currentTime).toBe(40);
  });

  it('runs fixed-duration sleep timer with 10s fade-out and restores volume on completion and cancel', async () => {
    await seedBookAndBundle();
    await player.loadBook('book-1', true);
    const audio = audioInstances[0];
    player.setVolume(0.8);

    player.startSleepTimer(1, true);
    expect(player.sleepTimer().mode).toBe('minutes');

    vi.advanceTimersByTime(55_000);
    expect(player.sleepTimer().isFadingOut).toBe(true);
    expect(audio.volume).toBeCloseTo(0.4, 2);

    vi.advanceTimersByTime(5_000);
    expect(player.sleepTimer().mode).toBe('off');
    expect(player.isPlaying()).toBe(false);
    expect(audio.volume).toBe(0.8);

    await player.play();
    player.startSleepTimer(1, true);
    vi.advanceTimersByTime(55_000);
    expect(audio.volume).toBeCloseTo(0.4, 2);
    player.cancelSleepTimer();
    expect(player.sleepTimer().mode).toBe('off');
    expect(audio.volume).toBe(0.8);
  });

  it('stops at chapter boundary when end-of-chapter sleep timer is active', async () => {
    await seedBookAndBundle();
    await player.loadBook('book-1', true);
    const audio = audioInstances[0];

    player.startEndOfChapterSleepTimer(true);
    expect(player.sleepTimer().mode).toBe('end-of-chapter');
    expect(player.sleepTimer().targetChapterId).toBe('book-1::ch-0');

    audio.dispatch('ended');
    await vi.waitFor(() => {
      expect(player.isPlaying()).toBe(false);
    });
    expect(player.currentTrackIndex()).toBe(0);
    expect(player.sleepTimer().mode).toBe('off');
  });

  it('supports bookmarks CRUD persisted into audiobookMetadata and Book.audiobook', async () => {
    await seedBookAndBundle();
    await player.loadBook('book-1', false);
    await player.seekToGlobalSeconds(130);

    const added = await player.addBookmark('Key reveal', 'Remember this scene');
    expect(added).not.toBeNull();
    expect(added?.label).toBe('Key reveal');
    expect(added?.note).toBe('Remember this scene');
    expect(player.bookmarks()).toHaveLength(1);

    expect(audiobookStorage.getMetadata('book-1')?.bookmarks).toHaveLength(1);
    expect((await booksService.getById('book-1'))?.audiobook?.bookmarksCount).toBe(1);

    await player.seekToGlobalSeconds(0);
    expect(await player.jumpToBookmark(added!.id)).toBe(true);
    expect(player.currentGlobalSeconds()).toBe(130);

    expect(await player.removeBookmark(added!.id)).toBe(true);
    expect(player.bookmarks()).toHaveLength(0);
    expect((await booksService.getById('book-1'))?.audiobook?.bookmarksCount).toBe(0);
  });

  it('throttles persistence during playback, flushes on pagehide, and cleans up on closePlayer', async () => {
    const updateMetaSpy = vi.spyOn(audiobookStorage, 'updateMetadata');
    await seedBookAndBundle();
    await player.loadBook('book-1', true);
    const audio = audioInstances[0];
    updateMetaSpy.mockClear();

    audio.currentTime = 15;
    audio.dispatch('timeupdate');
    expect(updateMetaSpy).toHaveBeenCalledTimes(1);

    audio.currentTime = 20;
    audio.dispatch('timeupdate');
    expect(updateMetaSpy).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(10_000);
    audio.currentTime = 30;
    audio.dispatch('timeupdate');
    expect(updateMetaSpy).toHaveBeenCalledTimes(2);

    audio.currentTime = 45;
    audio.dispatch('timeupdate');
    window.dispatchEvent(new Event('pagehide'));
    expect(updateMetaSpy).toHaveBeenCalledTimes(3);

    const trackUrl = createdUrls[0];
    player.closePlayer();
    expect(player.hasActiveBook()).toBe(false);
    expect(player.playbackState()).toBe('idle');
    expect(revokedUrls).toContain(trackUrl);
    expect(coverBlob.releaseCover).toHaveBeenCalledWith('book-1');
    expect(localStorage.getItem(PLAYER_STATE_STORAGE_KEY)).toBeNull();
    expect(mockMediaSession.playbackState).toBe('none');
  });

  it('handles Media Session skip and seekto handlers and respects offlineMode for remote covers', async () => {
    appPreferences.updatePreferences({
      offlineMode: true,
      audiobookSkipBackwardSeconds: 10,
      audiobookSkipForwardSeconds: 30,
    });
    await seedBookAndBundle({ coverUrl: 'https://example.com/remote-cover.jpg' });
    await player.loadBook('book-1', false);

    expect(player.activeCoverUrl()).toBe('');

    mediaSessionHandlers.get('seekto')?.({ action: 'seekto', seekTime: 40 });
    await vi.waitFor(() => expect(player.currentGlobalSeconds()).toBe(40));

    mediaSessionHandlers.get('seekforward')?.({ action: 'seekforward' });
    await vi.waitFor(() => expect(player.currentGlobalSeconds()).toBe(70));

    mediaSessionHandlers.get('seekbackward')?.({ action: 'seekbackward' });
    await vi.waitFor(() => expect(player.currentGlobalSeconds()).toBe(60));
  });

  it('transitions pending -> reading on play, syncs eBook progress without altering totalPages, and triggers RatingReminderService on end', async () => {
    const ratingReminder = TestBed.inject(RatingReminderService);
    const notifySpy = vi.spyOn(ratingReminder, 'notifyBookCompleted');
    const readingLogService = TestBed.inject(ReadingLogService);
    await readingLogService.clearAll();

    appPreferences.updatePreferences({
      audiobookSyncWithEbook: true,
      audiobookAutoLogSessions: true,
      trackReadingTime: true,
    });

    await seedBookAndBundle({
      status: 'pending',
      totalPages: 500,
      currentPage: 0,
      ebook: {
        format: 'epub',
        fileName: 'mistborn.epub',
        sizeBytes: 4096,
        uploadedAt: '2026-12-25T10:00:00.000Z',
        lastCfi: 'epubcfi(/6/4)',
        progressFraction: 0.5,
      },
    });

    await player.loadBook('book-1', false);
    expect(player.formatSyncPrompt()).toEqual({
      source: 'ebook',
      fraction: 0.5,
      percent: 50,
      targetSeconds: 110,
      currentSeconds: 0,
      currentPercent: 0,
    });
    expect((await booksService.getById('book-1'))?.status).toBe('pending');

    await player.syncFromReferencePosition();
    await vi.waitFor(async () => {
      expect(player.currentGlobalSeconds()).toBe(110);
      expect(player.formatSyncPrompt()).toBeNull();
      expect(player.previousPositionSeconds()).toBe(0);
      expect(audiobookStorage.getMetadata('book-1')?.previousPositionSeconds).toBe(0);
      expect((await booksService.getById('book-1'))?.audiobook?.previousPositionSeconds).toBe(0);
    });

    await player.play();
    vi.advanceTimersByTime(120_000);
    player.pause();

    await vi.waitFor(async () => {
      const updated = await booksService.getById('book-1');
      expect(updated?.status).toBe('reading');
      expect(updated?.totalPages).toBe(500);
      expect(updated?.currentPage).toBe(250);
      expect(updated?.ebook?.progressFraction).toBe(0.5);
    });

    await vi.waitFor(async () => {
      const logs = await readingLogService.getByBookId('book-1');
      expect(logs).toHaveLength(1);
      expect(logs[0].timeSpentMinutes).toBe(2);
      expect(logs[0].pagesRead).toBe(0);
    });

    // Seek to last track and complete playback
    await player.seekToGlobalSeconds(200);
    await player.play();
    audioInstances[0].dispatch('ended');

    await vi.waitFor(async () => {
      const finished = await booksService.getById('book-1');
      expect(finished?.status).toBe('completed');
      expect(finished?.totalPages).toBe(500);
      expect(finished?.currentPage).toBe(500);
      expect(notifySpy).toHaveBeenCalledTimes(1);
    });
  });

  it('saves previousPositionSeconds on format sync, reverts accurately, and supports dismiss', async () => {
    const { bundle } = await seedBookAndBundle({
      status: 'reading',
      totalPages: 400,
      currentPage: 200,
    });
    await audiobookStorage.updateMetadata({ ...bundle.metadata, positionSeconds: 44 });

    await player.loadBook('book-1', false);
    expect(player.currentGlobalSeconds()).toBe(44);
    expect(player.formatSyncPrompt()?.targetSeconds).toBe(110);

    await player.syncFromReferencePosition();
    await vi.waitFor(() => expect(player.currentGlobalSeconds()).toBe(110));
    expect(player.previousPositionSeconds()).toBe(44);

    await player.revertToPreviousPosition();
    await vi.waitFor(() => expect(player.currentGlobalSeconds()).toBe(44));
    expect(player.previousPositionSeconds()).toBeNull();
    expect(audiobookStorage.getMetadata('book-1')?.previousPositionSeconds).toBeUndefined();

    // Also test dismissPreviousPosition
    await player.loadBook('book-1', false);
    await player.syncFromReferencePosition();
    expect(player.previousPositionSeconds()).toBe(44);
    player.dismissPreviousPosition();
    await vi.waitFor(() => {
      expect(player.previousPositionSeconds()).toBeNull();
      expect(audiobookStorage.getMetadata('book-1')?.previousPositionSeconds).toBeUndefined();
    });
  });
});
