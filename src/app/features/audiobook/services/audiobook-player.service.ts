import { Injectable } from '@angular/core';
import { AudiobookBookmark } from '@domain/books/models/audiobook.model';
import { AUDIOBOOK_MAX_BOOKMARKS } from '@domain/books/schemas/audiobook-summary.schema';
import { resolveAudiobookSecondsFromFraction } from '@domain/books/utils/audiobook-sync.utils';
import {
  AudiobookPlayerError,
  POSITION_PERSIST_INTERVAL_MS,
} from '@features/audiobook/models/audiobook-player.model';
import { createAudiobookBookmark } from '@features/audiobook/utils/audiobook-bookmarks-sync.utils';
import {
  computeFadeOutVolume,
  mapTrackOffsetToGlobalSeconds,
  resolveActiveChapter,
  sortBookmarksByPosition,
} from '@features/audiobook/utils/audiobook-playback.utils';
import {
  clearPersistedPlayerState,
  persistAudiobookPlaybackSnapshot,
  savePersistedPlayerState,
} from '@features/audiobook/utils/audiobook-player-persistence.utils';
import {
  clearMediaSession,
  registerMediaSessionHandlers,
  setMediaSessionPlaybackState,
  setMediaSessionPositionState,
} from '@features/audiobook/utils/media-session-bridge.utils';

import { AudiobookPlayerTransport } from './audiobook-player-transport';

@Injectable({ providedIn: 'root' })
export class AudiobookPlayerService extends AudiobookPlayerTransport {
  async addBookmark(label?: string, note?: string): Promise<AudiobookBookmark | null> {
    if (!this.metadata()) return null;
    if (this.bookmarks().length >= AUDIOBOOK_MAX_BOOKMARKS) {
      this.setError('BOOKMARK_LIMIT_REACHED', 'Maximum bookmark limit reached for this book.');
      return null;
    }
    const bookmark = createAudiobookBookmark(
      this.currentGlobalSeconds(),
      this.currentTrackIndex(),
      this.activeChapter()?.title,
      label,
      note
    );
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

  protected teardown(): void {
    this.loadGeneration += 1;
    this.sleepController.dispose();
    this.deck.dispose();
    this.releaseRetainedCover();
    clearMediaSession();
  }

  protected handleTimeUpdate(offset: number): void {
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

  protected async handleTrackEnded(): Promise<void> {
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

  protected getBaseVolume(): number {
    return this.isMuted() ? 0 : this.volume();
  }

  protected applyEffectiveVolume(): void {
    const timer = this.sleepTimer();
    this.deck.setVolume(
      timer.isFadingOut && timer.remainingSeconds !== null
        ? computeFadeOutVolume(this.getBaseVolume(), timer.remainingSeconds)
        : this.getBaseVolume()
    );
  }

  protected releaseRetainedCover(): void {
    if (this.retainedCoverBookId) {
      this.coverBlob.releaseCover(this.retainedCoverBookId);
      this.retainedCoverBookId = null;
    }
  }

  protected registerMediaSession(): void {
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

  protected syncMediaSessionPosition(): void {
    setMediaSessionPositionState({
      durationSeconds: this.totalDurationSeconds(),
      positionSeconds: this.currentGlobalSeconds(),
      playbackRate: this.playbackRate(),
    });
  }

  protected saveLocalSnapshot(): void {
    const bookId = this.activeBookId();
    if (!bookId) return;
    savePersistedPlayerState({
      bookId,
      positionSeconds: this.currentGlobalSeconds(),
      playbackRate: this.playbackRate(),
      updatedAt: new Date().toISOString(),
    });
  }

  protected flushPersistence(options?: { markCompleted?: boolean }): void {
    this.lastPersistTimestampMs = Date.now();
    this.saveLocalSnapshot();
    void this.persistMetadata(this.bookmarks(), options);
  }

  protected async persistMetadata(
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

  protected setError(code: AudiobookPlayerError['code'], message: string): void {
    this.error.set({ code, message });
    this.playbackState.set('error');
    setMediaSessionPlaybackState('paused');
  }
}
