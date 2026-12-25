import { AudiobookTrackInfo } from '@domain/books/models/audiobook.model';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import {
  ManagedAudioHandle,
  createManagedAudioElement,
} from '@features/audiobook/utils/audiobook-audio-element.utils';
import { applyPreservesPitch } from '@features/audiobook/utils/audiobook-playback.utils';

export interface AudioDeckCallbacks {
  onTimeUpdate: (offsetSeconds: number) => void;
  onMetadataReady: () => void;
  onEnded: () => void;
  onPlay: () => void;
  onPause: () => void;
  onError: () => void;
  onWaiting: () => void;
  onCanPlay: (isPaused: boolean) => void;
}

/**
 * Owns the single `HTMLAudioElement`, its active track `ObjectURL`,
 * and safe track-switching without exposing stale blob URLs or leaked listeners.
 */
export class AudiobookAudioDeck {
  private handle: ManagedAudioHandle | null = null;
  private activeObjectUrl: string | null = null;
  private pendingSeekSeconds: number | null = null;
  private isSwitching = false;

  constructor(
    private readonly doc: Document,
    private readonly storage: AudiobookStorageService,
    private readonly callbacks: AudioDeckCallbacks
  ) {}

  ensureElement(): void {
    if (this.handle) {
      return;
    }
    this.handle = createManagedAudioElement(this.doc, {
      onTimeUpdate: () => {
        if (!this.handle) {
          return;
        }
        const raw = this.handle.element.currentTime;
        this.callbacks.onTimeUpdate(Number.isFinite(raw) ? Math.max(0, raw) : 0);
      },
      onLoadedMetadata: () => this.applyPendingSeek(),
      onEnded: () => this.callbacks.onEnded(),
      onPlay: () => this.callbacks.onPlay(),
      onPause: () => {
        if (!this.isSwitching) {
          this.callbacks.onPause();
        }
      },
      onError: () => {
        if (!this.isSwitching) {
          this.callbacks.onError();
        }
      },
      onWaiting: () => this.callbacks.onWaiting(),
      onCanPlay: () => {
        this.applyPendingSeek();
        this.callbacks.onCanPlay(this.handle?.element.paused ?? true);
      },
    });
  }

  async loadTrack(
    track: AudiobookTrackInfo,
    offsetSeconds: number,
    playbackRate: number,
    isStillCurrent: () => boolean
  ): Promise<{ ok: true } | { ok: false; reason: 'stale' | 'unavailable'; message?: string }> {
    this.ensureElement();
    if (!this.handle) {
      return { ok: false, reason: 'unavailable', message: 'Audio element unavailable.' };
    }

    this.isSwitching = true;
    try {
      const record = await this.storage.getTrackBlob(track.id);
      if (!isStillCurrent()) {
        return { ok: false, reason: 'stale' };
      }
      if (
        !record?.blob ||
        typeof URL === 'undefined' ||
        typeof URL.createObjectURL !== 'function'
      ) {
        return {
          ok: false,
          reason: 'unavailable',
          message: `Audio track blob unavailable for "${track.title}".`,
        };
      }

      const nextUrl = URL.createObjectURL(record.blob);
      if (!isStillCurrent()) {
        URL.revokeObjectURL(nextUrl);
        return { ok: false, reason: 'stale' };
      }

      this.revokeActiveObjectUrl();
      this.activeObjectUrl = nextUrl;
      this.pendingSeekSeconds = offsetSeconds > 0 ? offsetSeconds : null;
      this.handle.element.src = nextUrl;
      this.handle.element.currentTime = offsetSeconds;
      this.setPlaybackRate(playbackRate);
      return { ok: true };
    } catch (err: unknown) {
      if (!isStillCurrent()) {
        return { ok: false, reason: 'stale' };
      }
      return {
        ok: false,
        reason: 'unavailable',
        message: err instanceof Error ? err.message : 'Failed to load audio track.',
      };
    } finally {
      this.isSwitching = false;
    }
  }

  async play(): Promise<void> {
    if (!this.handle) {
      return;
    }
    await this.handle.element.play();
  }

  pause(): void {
    this.handle?.element.pause();
  }

  setCurrentTime(offsetSeconds: number): void {
    if (this.handle) {
      this.handle.element.currentTime = offsetSeconds;
    }
  }

  setPlaybackRate(rate: number): void {
    if (!this.handle) {
      return;
    }
    applyPreservesPitch(this.handle.element);
    this.handle.element.playbackRate = rate;
  }

  setVolume(volume: number): void {
    if (this.handle) {
      this.handle.element.volume = volume;
    }
  }

  hasElement(): boolean {
    return this.handle !== null;
  }

  dispose(): void {
    this.handle?.dispose();
    this.handle = null;
    this.pendingSeekSeconds = null;
    this.revokeActiveObjectUrl();
  }

  private applyPendingSeek(): void {
    if (this.pendingSeekSeconds !== null && this.handle) {
      this.handle.element.currentTime = this.pendingSeekSeconds;
      this.pendingSeekSeconds = null;
    }
    this.callbacks.onMetadataReady();
  }

  private revokeActiveObjectUrl(): void {
    if (!this.activeObjectUrl) {
      return;
    }
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(this.activeObjectUrl);
    }
    this.activeObjectUrl = null;
  }
}
