import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { CoverBlobService } from '@core/services/cover-blob.service';
import {
  AudiobookBookmark,
  AudiobookChapter,
  AudiobookMetadataRecord,
  AudiobookTrackInfo,
} from '@domain/books/models/audiobook.model';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { BooksService } from '@domain/books/services/books.service';
import { RatingReminderService } from '@domain/books/services/rating-reminder.service';
import {
  ActiveAudiobookState,
  AudiobookFormatSyncPrompt,
  AudiobookPlayerError,
  PlayerPlaybackState,
} from '@features/audiobook/models/audiobook-player.model';
import { AudiobookAudioDeck } from '@features/audiobook/services/audiobook-audio-deck';
import { AudiobookSessionTrackerService } from '@features/audiobook/services/audiobook-session-tracker.service';
import { AudiobookSleepTimerController } from '@features/audiobook/services/audiobook-sleep-timer';
import {
  computeFadeOutVolume,
  computeRemainingBookSeconds,
  computeRemainingChapterSeconds,
  resolveActiveChapter,
} from '@features/audiobook/utils/audiobook-playback.utils';
import { setMediaSessionPlaybackState } from '@features/audiobook/utils/media-session-bridge.utils';

@Injectable()
export abstract class AudiobookPlayerState {
  abstract play(): Promise<void>;
  abstract pause(): void;
  protected abstract teardown(): void;
  protected abstract handleTimeUpdate(offset: number): void;
  protected abstract handleTrackEnded(): Promise<void>;
  protected abstract syncMediaSessionPosition(): void;
  protected abstract setError(code: AudiobookPlayerError['code'], message: string): void;
  protected abstract getBaseVolume(): number;
  protected abstract applyEffectiveVolume(): void;
  protected abstract flushPersistence(options?: { markCompleted?: boolean }): void;
  protected abstract persistMetadata(
    bookmarks: AudiobookBookmark[],
    options?: { markCompleted?: boolean }
  ): Promise<void>;
  protected abstract releaseRetainedCover(): void;
  protected abstract registerMediaSession(): void;
  protected abstract saveLocalSnapshot(): void;
  protected readonly document = inject(DOCUMENT);
  protected readonly destroyRef = inject(DestroyRef);
  protected readonly audiobookStorage = inject(AudiobookStorageService);
  protected readonly booksService = inject(BooksService);
  protected readonly coverBlob = inject(CoverBlobService);
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly sessionTracker = inject(AudiobookSessionTrackerService);
  protected readonly ratingReminder = inject(RatingReminderService);

  protected retainedCoverBookId: string | null = null;
  protected loadGeneration = 0;
  protected pausedAtMs: number | null = null;
  protected lastPersistTimestampMs = 0;
  protected hasPlayedActiveBook = false;
  protected readonly pageHideListener = (): void => {
    void this.sessionTracker.flush();
    this.flushPersistence();
  };

  protected readonly deck = new AudiobookAudioDeck(this.document, this.audiobookStorage, {
    onTimeUpdate: (offset) => this.handleTimeUpdate(offset),
    onMetadataReady: () => this.syncMediaSessionPosition(),
    onEnded: () => void this.handleTrackEnded(),
    onPlay: () => {
      if (this.playbackState() !== 'idle') {
        this.playbackState.set('playing');
        setMediaSessionPlaybackState('playing');
        const id = this.activeBookId();
        if (id) {
          this.hasPlayedActiveBook = true;
          this.sessionTracker.startOrResume(id, {
            positionSeconds: this.currentGlobalSeconds(),
            totalDurationSeconds: this.totalDurationSeconds(),
          });
        }
      }
    },
    onPause: () => {
      if (this.playbackState() === 'playing') {
        this.pausedAtMs = Date.now();
        this.playbackState.set('paused');
        setMediaSessionPlaybackState('paused');
        void this.sessionTracker.pause();
        this.flushPersistence();
      }
    },
    onError: () => {
      if (this.activeBookId()) this.setError('PLAYBACK_FAILED', 'Audio playback error occurred.');
    },
    onWaiting: () => {
      if (this.playbackState() === 'playing') this.playbackState.set('loading');
    },
    onCanPlay: (isPaused) => {
      if (this.playbackState() === 'loading' && !isPaused) this.playbackState.set('playing');
    },
  });

  protected readonly sleepController = new AudiobookSleepTimerController({
    hasActiveBook: () => this.hasActiveBook(),
    getActiveChapterId: () => this.activeChapter()?.id ?? null,
    getRemainingChapterSeconds: () => this.remainingChapterSeconds(),
    onFadeVolume: (remaining) =>
      this.deck.setVolume(computeFadeOutVolume(this.getBaseVolume(), remaining)),
    onRestoreVolume: () => this.applyEffectiveVolume(),
    onComplete: () => this.pause(),
  });

  readonly playbackState = signal<PlayerPlaybackState>('idle');
  readonly activeBookId = signal<string | null>(null);
  readonly activeBookTitle = signal('');
  readonly activeBookAuthor = signal('');
  readonly activeBookSagaName = signal<string | undefined>(undefined);
  readonly activeCoverUrl = signal('');
  readonly metadata = signal<AudiobookMetadataRecord | null>(null);
  readonly tracks = signal<AudiobookTrackInfo[]>([]);
  readonly chapters = signal<AudiobookChapter[]>([]);
  readonly bookmarks = signal<AudiobookBookmark[]>([]);
  readonly currentTrackIndex = signal(0);
  readonly currentTrackOffsetSeconds = signal(0);
  readonly currentGlobalSeconds = signal(0);
  readonly totalDurationSeconds = signal(0);
  readonly playbackRate = signal(1.0);
  readonly volume = signal(1);
  readonly isMuted = signal(false);
  readonly sleepTimer = this.sleepController.state.asReadonly();
  readonly formatSyncPrompt = signal<AudiobookFormatSyncPrompt | null>(null);
  readonly previousPositionSeconds = computed(
    () => this.metadata()?.previousPositionSeconds ?? null
  );
  readonly error = signal<AudiobookPlayerError | null>(null);

  readonly hasActiveBook = computed(() => this.activeBookId() !== null);
  readonly isPlaying = computed(() => this.playbackState() === 'playing');
  readonly isLoading = computed(() => this.playbackState() === 'loading');
  readonly activeNarrator = computed(() => this.metadata()?.narrator);
  readonly activeTrack = computed(() => this.tracks()[this.currentTrackIndex()] ?? null);
  readonly activeChapterInfo = computed(() =>
    resolveActiveChapter(this.chapters(), this.currentGlobalSeconds())
  );
  readonly activeChapter = computed(() => this.activeChapterInfo()?.chapter ?? null);
  readonly activeChapterIndex = computed(() => this.activeChapterInfo()?.index ?? -1);
  readonly progressFraction = computed(() => {
    const total = this.totalDurationSeconds();
    return total <= 0 ? 0 : Math.min(1, Math.max(0, this.currentGlobalSeconds() / total));
  });
  readonly remainingBookSeconds = computed(() =>
    computeRemainingBookSeconds(
      this.currentGlobalSeconds(),
      this.totalDurationSeconds(),
      this.playbackRate()
    )
  );
  readonly remainingChapterSeconds = computed(() => {
    const info = this.activeChapterInfo();
    const nextStart = info ? (this.chapters()[info.index + 1]?.startSeconds ?? null) : null;
    return computeRemainingChapterSeconds(
      info?.chapter ?? null,
      this.currentGlobalSeconds(),
      this.totalDurationSeconds(),
      nextStart,
      this.playbackRate()
    );
  });
  readonly hasNextTrack = computed(() => this.currentTrackIndex() + 1 < this.tracks().length);
  readonly hasPreviousTrack = computed(() => this.currentTrackIndex() > 0);
  readonly hasNextChapter = computed(
    () => this.activeChapterIndex() >= 0 && this.activeChapterIndex() + 1 < this.chapters().length
  );
  readonly hasPreviousChapter = computed(() => this.activeChapterIndex() > 0);
  readonly activeState = computed<ActiveAudiobookState | null>(() => {
    const bookId = this.activeBookId();
    if (!bookId) return null;
    return {
      bookId,
      title: this.activeBookTitle(),
      author: this.activeBookAuthor(),
      narrator: this.activeNarrator(),
      sagaName: this.activeBookSagaName(),
      coverUrl: this.activeCoverUrl() || undefined,
      totalDurationSeconds: this.totalDurationSeconds(),
      trackCount: this.tracks().length,
      positionSeconds: this.currentGlobalSeconds(),
      playbackRate: this.playbackRate(),
      updatedAt: this.metadata()?.updatedAt ?? new Date().toISOString(),
    };
  });

  constructor() {
    this.document.defaultView?.addEventListener('pagehide', this.pageHideListener);
    this.destroyRef.onDestroy(() => {
      this.document.defaultView?.removeEventListener('pagehide', this.pageHideListener);
      this.teardown();
    });
  }
}
