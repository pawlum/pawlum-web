import { Injectable } from '@angular/core';
import {
  computeListeningFraction,
  resolveAudiobookSecondsFromFraction,
  resolveBookReferenceFraction,
  shouldOfferFormatSync,
} from '@domain/books/utils/audiobook-sync.utils';
import {
  PREVIOUS_RESTART_THRESHOLD_SECONDS,
  PersistedAudiobookPlayerState,
} from '@features/audiobook/models/audiobook-player.model';
import {
  clampGlobalPosition,
  clampPlaybackRate,
  clampVolume,
  computeAutoRewindPosition,
  mapGlobalSecondsToTrack,
  mapTrackOffsetToGlobalSeconds,
  resolveTotalDurationSeconds,
  sortBookmarksByPosition,
} from '@features/audiobook/utils/audiobook-playback.utils';
import {
  loadPersistedPlayerState,
  resolveAudiobookCoverArtwork,
} from '@features/audiobook/utils/audiobook-player-persistence.utils';
import {
  setMediaSessionMetadata,
  setMediaSessionPlaybackState,
} from '@features/audiobook/utils/media-session-bridge.utils';

import { AudiobookPlayerState } from './audiobook-player-state';

@Injectable()
export abstract class AudiobookPlayerTransport extends AudiobookPlayerState {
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
}
