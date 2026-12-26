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
import { AUDIOBOOK_MAX_BOOKMARKS } from '@domain/books/schemas/audiobook-summary.schema';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { BooksService } from '@domain/books/services/books.service';
import { RatingReminderService } from '@domain/books/services/rating-reminder.service';
import {
  computeListeningFraction,
  resolveAudiobookSecondsFromFraction,
  resolveBookReferenceFraction,
  shouldOfferFormatSync,
} from '@domain/books/utils/audiobook-sync.utils';
import {
  ActiveAudiobookState,
  AudiobookFormatSyncPrompt,
  AudiobookPlayerError,
  POSITION_PERSIST_INTERVAL_MS,
  PREVIOUS_RESTART_THRESHOLD_SECONDS,
  PersistedAudiobookPlayerState,
  PlayerPlaybackState,
} from '@features/audiobook/models/audiobook-player.model';
import { AudiobookAudioDeck } from '@features/audiobook/services/audiobook-audio-deck';
import { AudiobookSessionTrackerService } from '@features/audiobook/services/audiobook-session-tracker.service';
import { AudiobookSleepTimerController } from '@features/audiobook/services/audiobook-sleep-timer';
import {
  clearPersistedPlayerState,
  loadPersistedPlayerState,
  persistAudiobookPlaybackSnapshot,
  resolveAudiobookCoverArtwork,
  savePersistedPlayerState,
} from '@features/audiobook/utils/audiobook-player-persistence.utils';
import {
  clampGlobalPosition,
  clampPlaybackRate,
  clampVolume,
  computeAutoRewindPosition,
  computeFadeOutVolume,
  computeRemainingBookSeconds,
  computeRemainingChapterSeconds,
  formatTimestampLabel,
  mapGlobalSecondsToTrack,
  mapTrackOffsetToGlobalSeconds,
  resolveActiveChapter,
  resolveTotalDurationSeconds,
  sortBookmarksByPosition,
} from '@features/audiobook/utils/audiobook-playback.utils';
import {
  clearMediaSession,
  registerMediaSessionHandlers,
  setMediaSessionMetadata,
  setMediaSessionPlaybackState,
  setMediaSessionPositionState,
} from '@features/audiobook/utils/media-session-bridge.utils';

@Injectable({ providedIn: 'root' })
export class AudiobookPlayerService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly audiobookStorage = inject(AudiobookStorageService);
  private readonly booksService = inject(BooksService);
  private readonly coverBlob = inject(CoverBlobService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly sessionTracker = inject(AudiobookSessionTrackerService);
  private readonly ratingReminder = inject(RatingReminderService);

  private retainedCoverBookId: string | null = null;
  private loadGeneration = 0;
  private pausedAtMs: number | null = null;
  private lastPersistTimestampMs = 0;
  private hasPlayedActiveBook = false;
  private readonly pageHideListener = (): void => {
    void this.sessionTracker.flush();
    this.flushPersistence();
  };

  private readonly deck = new AudiobookAudioDeck(this.document, this.audiobookStorage, {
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

  private readonly sleepController = new AudiobookSleepTimerController({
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

  getLastPlayedState(): PersistedAudiobookPlayerState | null {
    return loadPersistedPlayerState();
  }

  async loadBook(bookId: string, autoPlay = false): Promise<boolean> {
    await this.audiobookStorage.ensureInitialized();
    const book = await this.booksService.getById(bookId);
    const storedMeta = this.audiobookStorage.getMetadata(bookId);
    if (!book || !storedMeta) {
      this.setError('NOT_FOUND', `Audiobook not found for book "${bookId}".`);
      return false;
    }
    const sortedTracks = [...storedMeta.tracks].sort((a, b) => a.trackIndex - b.trackIndex);
    if (sortedTracks.length === 0) {
      this.setError('NO_TRACKS', `No audio tracks found for book "${bookId}".`);
      return false;
    }
    if (this.activeBookId() && this.activeBookId() !== bookId) {
      void this.sessionTracker.stop();
      this.flushPersistence();
      this.sleepController.cancel();
    }

    const generation = ++this.loadGeneration;
    this.error.set(null);
    this.pausedAtMs = null;
    this.hasPlayedActiveBook = false;
    this.formatSyncPrompt.set(null);
    this.playbackState.set('loading');

    const totalDuration = resolveTotalDurationSeconds(
      storedMeta.totalDurationSeconds,
      sortedTracks
    );
    const rate = clampPlaybackRate(
      storedMeta.playbackRate ?? this.appPreferences.audiobookDefaultSpeed()
    );
    const loc = mapGlobalSecondsToTrack(
      clampGlobalPosition(storedMeta.positionSeconds, totalDuration),
      sortedTracks
    );

    this.activeBookId.set(book.id);
    this.activeBookTitle.set(book.title);
    this.activeBookAuthor.set(book.author);
    this.activeBookSagaName.set(book.series?.name);
    this.metadata.set(storedMeta);
    this.tracks.set(sortedTracks);
    this.chapters.set([...storedMeta.chapters].sort((a, b) => a.startSeconds - b.startSeconds));
    this.bookmarks.set(sortBookmarksByPosition(storedMeta.bookmarks));
    this.totalDurationSeconds.set(totalDuration);
    this.currentTrackIndex.set(loc.trackIndex);
    this.currentTrackOffsetSeconds.set(loc.trackOffsetSeconds);
    this.currentGlobalSeconds.set(loc.clampedGlobalSeconds);
    this.playbackRate.set(rate);

    const refProgress = resolveBookReferenceFraction(book);
    const listeningFraction = computeListeningFraction(loc.clampedGlobalSeconds, totalDuration);
    if (refProgress && shouldOfferFormatSync(listeningFraction, refProgress.fraction)) {
      this.formatSyncPrompt.set({
        ...refProgress,
        targetSeconds: resolveAudiobookSecondsFromFraction(refProgress.fraction, totalDuration),
        currentSeconds: loc.clampedGlobalSeconds,
        currentPercent: Math.round(listeningFraction * 100),
      });
    }

    this.releaseRetainedCover();
    const cover = await resolveAudiobookCoverArtwork({
      bookId: book.id,
      coverUrl: book.coverUrl,
      offlineMode: this.appPreferences.offlineMode(),
      coverBlob: this.coverBlob,
      isStillCurrent: () => generation === this.loadGeneration,
    });
    if (generation !== this.loadGeneration) return false;
    this.retainedCoverBookId = cover.retainedBookId;
    this.activeCoverUrl.set(cover.artworkUrl);

    this.registerMediaSession();
    setMediaSessionMetadata(
      {
        title: book.title,
        author: book.author,
        narrator: storedMeta.narrator,
        sagaName: book.series?.name,
        artworkUrl: cover.artworkUrl || undefined,
      },
      !this.appPreferences.offlineMode()
    );

    const loadResult = await this.deck.loadTrack(
      sortedTracks[loc.trackIndex],
      loc.trackOffsetSeconds,
      rate,
      () => generation === this.loadGeneration
    );
    if (!loadResult.ok) {
      if (loadResult.reason === 'unavailable') {
        this.setError('LOAD_FAILED', loadResult.message ?? 'Failed to load audio track.');
      }
      return false;
    }

    this.applyEffectiveVolume();
    this.playbackState.set('paused');
    setMediaSessionPlaybackState('paused');
    this.syncMediaSessionPosition();
    this.saveLocalSnapshot();
    if (autoPlay) await this.play();
    return true;
  }

  async play(): Promise<void> {
    if (!this.deck.hasElement() || !this.activeBookId()) return;
    if (this.playbackState() === 'ended') {
      await this.seekToGlobalSeconds(0, { flush: false });
    } else if (this.pausedAtMs !== null) {
      const rewound = computeAutoRewindPosition(
        this.currentGlobalSeconds(),
        Date.now() - this.pausedAtMs,
        this.appPreferences.audiobookAutoRewindSeconds()
      );
      this.pausedAtMs = null;
      if (rewound < this.currentGlobalSeconds()) {
        await this.seekToGlobalSeconds(rewound, { flush: false });
      }
    }
    this.applyEffectiveVolume();
    this.deck.setPlaybackRate(this.playbackRate());
    try {
      await this.deck.play();
      this.error.set(null);
      this.hasPlayedActiveBook = true;
      this.playbackState.set('playing');
      setMediaSessionPlaybackState('playing');
      const id = this.activeBookId();
      if (id) {
        this.sessionTracker.startOrResume(id, {
          positionSeconds: this.currentGlobalSeconds(),
          totalDurationSeconds: this.totalDurationSeconds(),
        });
        const book = this.booksService.books().find((item) => item.id === id);
        if (book?.status === 'pending') {
          void this.persistMetadata(this.bookmarks());
        }
      }
      this.syncMediaSessionPosition();
    } catch (err: unknown) {
      this.setError(
        'PLAYBACK_FAILED',
        err instanceof Error ? err.message : 'Unable to start audio playback.'
      );
    }
  }

  pause(): void {
    if (!this.deck.hasElement()) return;
    if (this.playbackState() === 'playing') this.pausedAtMs = Date.now();
    this.deck.pause();
    if (this.playbackState() !== 'ended' && this.playbackState() !== 'idle') {
      this.playbackState.set('paused');
      setMediaSessionPlaybackState('paused');
    }
    void this.sessionTracker.pause();
    this.flushPersistence();
  }

  togglePlay(): Promise<void> {
    return this.isPlaying() ? Promise.resolve(this.pause()) : this.play();
  }

  async seekToGlobalSeconds(seconds: number, options?: { flush?: boolean }): Promise<void> {
    if (!this.activeBookId() || this.tracks().length === 0) return;
    const loc = mapGlobalSecondsToTrack(seconds, this.tracks());
    const wasPlaying = this.isPlaying();
    if (loc.trackIndex !== this.currentTrackIndex()) {
      const generation = ++this.loadGeneration;
      const result = await this.deck.loadTrack(
        this.tracks()[loc.trackIndex],
        loc.trackOffsetSeconds,
        this.playbackRate(),
        () => generation === this.loadGeneration
      );
      if (!result.ok) {
        if (result.reason === 'unavailable') {
          this.setError('LOAD_FAILED', result.message ?? 'Failed to load audio track.');
        }
        return;
      }
      this.currentTrackIndex.set(loc.trackIndex);
      if (wasPlaying) await this.deck.play().catch(() => undefined);
    } else {
      this.deck.setCurrentTime(loc.trackOffsetSeconds);
    }
    this.currentGlobalSeconds.set(loc.clampedGlobalSeconds);
    this.currentTrackOffsetSeconds.set(loc.trackOffsetSeconds);
    this.sessionTracker.syncPositionAnchor(loc.clampedGlobalSeconds, this.totalDurationSeconds());
    if (
      this.playbackState() === 'ended' &&
      loc.clampedGlobalSeconds < this.totalDurationSeconds()
    ) {
      this.playbackState.set('paused');
    }
    this.syncMediaSessionPosition();
    this.saveLocalSnapshot();
    if (options?.flush !== false) this.flushPersistence();
  }

  skipBackward(seconds?: number): Promise<void> {
    return this.seekToGlobalSeconds(
      this.currentGlobalSeconds() - (seconds ?? this.appPreferences.audiobookSkipBackwardSeconds())
    );
  }

  skipForward(seconds?: number): Promise<void> {
    return this.seekToGlobalSeconds(
      this.currentGlobalSeconds() + (seconds ?? this.appPreferences.audiobookSkipForwardSeconds())
    );
  }

  async jumpToChapter(index: number): Promise<void> {
    const chapter = this.chapters()[index];
    if (chapter) await this.seekToGlobalSeconds(chapter.startSeconds);
  }

  async nextChapter(): Promise<void> {
    const idx = this.activeChapterIndex();
    if (idx >= 0 && idx + 1 < this.chapters().length) await this.jumpToChapter(idx + 1);
  }

  async previousChapter(): Promise<void> {
    const cur = this.activeChapter();
    if (!cur) return;
    if (this.currentGlobalSeconds() - cur.startSeconds > PREVIOUS_RESTART_THRESHOLD_SECONDS) {
      await this.seekToGlobalSeconds(cur.startSeconds);
      return;
    }
    await this.jumpToChapter(Math.max(0, this.activeChapterIndex() - 1));
  }

  async nextTrack(): Promise<void> {
    const nextIdx = this.currentTrackIndex() + 1;
    if (nextIdx < this.tracks().length) {
      await this.seekToGlobalSeconds(mapTrackOffsetToGlobalSeconds(nextIdx, 0, this.tracks()));
    }
  }

  async previousTrack(): Promise<void> {
    const idx = this.currentTrackIndex();
    const target =
      this.currentTrackOffsetSeconds() > PREVIOUS_RESTART_THRESHOLD_SECONDS || idx === 0
        ? idx
        : idx - 1;
    await this.seekToGlobalSeconds(mapTrackOffsetToGlobalSeconds(target, 0, this.tracks()));
  }

  setPlaybackRate(rate: number): void {
    const clamped = clampPlaybackRate(rate);
    this.playbackRate.set(clamped);
    this.deck.setPlaybackRate(clamped);
    this.syncMediaSessionPosition();
    this.flushPersistence();
  }

  setVolume(volume: number): void {
    const clamped = clampVolume(volume);
    this.volume.set(clamped);
    if (clamped > 0 && this.isMuted()) this.isMuted.set(false);
    this.applyEffectiveVolume();
  }

  toggleMute(): void {
    this.isMuted.update((muted) => !muted);
    this.applyEffectiveVolume();
  }

  startSleepTimer(minutes: number, fadeOutEnabled = true): void {
    this.sleepController.startMinutes(minutes, fadeOutEnabled);
  }

  startEndOfChapterSleepTimer(fadeOutEnabled = true): void {
    this.sleepController.startEndOfChapter(fadeOutEnabled);
  }

  cancelSleepTimer(): void {
    this.sleepController.cancel();
  }

  async addBookmark(label?: string, note?: string): Promise<AudiobookBookmark | null> {
    if (!this.metadata()) return null;
    if (this.bookmarks().length >= AUDIOBOOK_MAX_BOOKMARKS) {
      this.setError('BOOKMARK_LIMIT_REACHED', 'Maximum bookmark limit reached for this book.');
      return null;
    }
    const pos = this.currentGlobalSeconds();
    const trimmedNote = note?.trim();
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const bookmark: AudiobookBookmark = {
      id: `bm-${id}`,
      positionSeconds: Math.round(pos * 100) / 100,
      trackIndex: this.currentTrackIndex(),
      label: (label?.trim() || this.activeChapter()?.title || formatTimestampLabel(pos)).slice(
        0,
        300
      ),
      ...(trimmedNote ? { note: trimmedNote.slice(0, 1000) } : {}),
      createdAt: new Date().toISOString(),
    };
    const next = sortBookmarksByPosition([...this.bookmarks(), bookmark]);
    this.bookmarks.set(next);
    await this.persistMetadata(next);
    return bookmark;
  }

  async removeBookmark(bookmarkId: string): Promise<boolean> {
    const next = this.bookmarks().filter((bm) => bm.id !== bookmarkId);
    if (next.length === this.bookmarks().length) return false;
    this.bookmarks.set(next);
    await this.persistMetadata(next);
    return true;
  }

  async jumpToBookmark(bookmarkId: string): Promise<boolean> {
    const bm = this.bookmarks().find((item) => item.id === bookmarkId);
    if (!bm) return false;
    await this.seekToGlobalSeconds(bm.positionSeconds);
    return true;
  }

  async syncFromReferencePosition(): Promise<void> {
    const prompt = this.formatSyncPrompt();
    const meta = this.metadata();
    if (!prompt || !this.activeBookId() || !meta) {
      return;
    }
    const previousSeconds = Math.round(this.currentGlobalSeconds() * 100) / 100;
    const savedAt = new Date().toISOString();
    this.metadata.set({
      ...meta,
      previousPositionSeconds: previousSeconds,
      previousPositionSavedAt: savedAt,
    });
    const targetSeconds = resolveAudiobookSecondsFromFraction(
      prompt.fraction,
      this.totalDurationSeconds()
    );
    this.formatSyncPrompt.set(null);
    await this.seekToGlobalSeconds(targetSeconds);
  }

  async revertToPreviousPosition(): Promise<void> {
    const prev = this.metadata()?.previousPositionSeconds;
    if (prev === undefined) {
      return;
    }
    this.clearPreviousPosition();
    await this.seekToGlobalSeconds(prev);
  }

  dismissPreviousPosition(): void {
    if (this.clearPreviousPosition()) {
      this.flushPersistence();
    }
  }

  private clearPreviousPosition(): boolean {
    const meta = this.metadata();
    if (!meta || meta.previousPositionSeconds === undefined) {
      return false;
    }
    const { previousPositionSeconds: _prevPos, previousPositionSavedAt: _prevAt, ...rest } = meta;
    void _prevPos;
    void _prevAt;
    this.metadata.set(rest);
    return true;
  }

  dismissFormatSyncPrompt(): void {
    this.formatSyncPrompt.set(null);
  }

  closePlayer(): void {
    if (this.hasActiveBook()) {
      void this.sessionTracker.stop();
      this.flushPersistence();
    }
    this.teardown();
    this.activeBookId.set(null);
    this.activeBookTitle.set('');
    this.activeBookAuthor.set('');
    this.activeBookSagaName.set(undefined);
    this.activeCoverUrl.set('');
    this.metadata.set(null);
    this.tracks.set([]);
    this.chapters.set([]);
    this.bookmarks.set([]);
    this.currentTrackIndex.set(0);
    this.currentTrackOffsetSeconds.set(0);
    this.currentGlobalSeconds.set(0);
    this.totalDurationSeconds.set(0);
    this.pausedAtMs = null;
    this.hasPlayedActiveBook = false;
    this.formatSyncPrompt.set(null);
    this.error.set(null);
    this.playbackState.set('idle');
    clearPersistedPlayerState();
  }

  private teardown(): void {
    this.loadGeneration += 1;
    this.sleepController.dispose();
    this.deck.dispose();
    this.releaseRetainedCover();
    clearMediaSession();
  }

  private handleTimeUpdate(offset: number): void {
    if (!this.hasActiveBook()) return;
    this.currentTrackOffsetSeconds.set(offset);
    const nextGlobal = mapTrackOffsetToGlobalSeconds(
      this.currentTrackIndex(),
      offset,
      this.tracks()
    );
    this.currentGlobalSeconds.set(nextGlobal);
    this.sessionTracker.updatePosition(nextGlobal, this.totalDurationSeconds());
    this.syncMediaSessionPosition();
    if (Date.now() - this.lastPersistTimestampMs >= POSITION_PERSIST_INTERVAL_MS) {
      this.flushPersistence();
    }
  }

  private async handleTrackEnded(): Promise<void> {
    const nextIdx = this.currentTrackIndex() + 1;
    const hasNext = nextIdx < this.tracks().length;
    const nextChapterId = hasNext
      ? (resolveActiveChapter(
          this.chapters(),
          mapTrackOffsetToGlobalSeconds(nextIdx, 0, this.tracks())
        )?.chapter.id ?? null)
      : null;
    if (this.sleepController.shouldStopAtTrackBoundary(nextChapterId, hasNext)) {
      this.sleepController.complete();
      return;
    }
    if (hasNext) {
      const generation = ++this.loadGeneration;
      const result = await this.deck.loadTrack(
        this.tracks()[nextIdx],
        0,
        this.playbackRate(),
        () => generation === this.loadGeneration
      );
      if (!result.ok) {
        if (result.reason === 'unavailable') {
          this.setError('LOAD_FAILED', result.message ?? 'Failed to load audio track.');
        }
        return;
      }
      this.currentTrackIndex.set(nextIdx);
      this.currentTrackOffsetSeconds.set(0);
      this.currentGlobalSeconds.set(mapTrackOffsetToGlobalSeconds(nextIdx, 0, this.tracks()));
      this.flushPersistence();
      this.applyEffectiveVolume();
      await this.deck.play().catch(() => undefined);
      this.playbackState.set('playing');
      setMediaSessionPlaybackState('playing');
      this.syncMediaSessionPosition();
      return;
    }
    this.sleepController.cancel();
    this.pausedAtMs = null;
    this.currentGlobalSeconds.set(this.totalDurationSeconds());
    this.playbackState.set('ended');
    setMediaSessionPlaybackState('paused');
    void this.sessionTracker.pause();
    this.syncMediaSessionPosition();
    this.flushPersistence({ markCompleted: true });
  }

  private getBaseVolume(): number {
    return this.isMuted() ? 0 : this.volume();
  }

  private applyEffectiveVolume(): void {
    const timer = this.sleepTimer();
    this.deck.setVolume(
      timer.isFadingOut && timer.remainingSeconds !== null
        ? computeFadeOutVolume(this.getBaseVolume(), timer.remainingSeconds)
        : this.getBaseVolume()
    );
  }

  private releaseRetainedCover(): void {
    if (this.retainedCoverBookId) {
      this.coverBlob.releaseCover(this.retainedCoverBookId);
      this.retainedCoverBookId = null;
    }
  }

  private registerMediaSession(): void {
    registerMediaSessionHandlers({
      play: () => void this.play(),
      pause: () => this.pause(),
      seekbackward: (d) =>
        void this.skipBackward(d.seekOffset ?? this.appPreferences.audiobookSkipBackwardSeconds()),
      seekforward: (d) =>
        void this.skipForward(d.seekOffset ?? this.appPreferences.audiobookSkipForwardSeconds()),
      previoustrack: () => void this.previousChapter(),
      nexttrack: () => void this.nextChapter(),
      seekto: (d) => {
        if (d.seekTime !== undefined && Number.isFinite(d.seekTime)) {
          void this.seekToGlobalSeconds(d.seekTime);
        }
      },
    });
  }

  private syncMediaSessionPosition(): void {
    setMediaSessionPositionState({
      durationSeconds: this.totalDurationSeconds(),
      positionSeconds: this.currentGlobalSeconds(),
      playbackRate: this.playbackRate(),
    });
  }

  private saveLocalSnapshot(): void {
    const bookId = this.activeBookId();
    if (!bookId) return;
    savePersistedPlayerState({
      bookId,
      positionSeconds: this.currentGlobalSeconds(),
      playbackRate: this.playbackRate(),
      updatedAt: new Date().toISOString(),
    });
  }

  private flushPersistence(options?: { markCompleted?: boolean }): void {
    this.lastPersistTimestampMs = Date.now();
    this.saveLocalSnapshot();
    void this.persistMetadata(this.bookmarks(), options);
  }

  private async persistMetadata(
    bookmarks: AudiobookBookmark[],
    options?: { markCompleted?: boolean }
  ): Promise<void> {
    const meta = this.metadata();
    if (!meta || !this.activeBookId()) return;
    const allowStatusTransition =
      options?.markCompleted === true ||
      this.hasPlayedActiveBook ||
      this.currentGlobalSeconds() > 0;
    this.metadata.set(
      await persistAudiobookPlaybackSnapshot({
        metadata: meta,
        positionSeconds: this.currentGlobalSeconds(),
        playbackRate: this.playbackRate(),
        bookmarks,
        audiobookStorage: this.audiobookStorage,
        booksService: this.booksService,
        syncWithEbook: this.appPreferences.audiobookSyncWithEbook(),
        allowStatusTransition,
        hasStartedPlayback: this.hasPlayedActiveBook,
        markCompleted: options?.markCompleted === true,
        onBookTransitioned: ({ updatedBook, previousStatus, transitionedToCompleted }) => {
          if (transitionedToCompleted) {
            this.ratingReminder.notifyBookCompleted(updatedBook, previousStatus);
          }
        },
      })
    );
  }

  private setError(code: AudiobookPlayerError['code'], message: string): void {
    this.error.set({ code, message });
    this.playbackState.set('error');
    setMediaSessionPlaybackState('paused');
  }
}
