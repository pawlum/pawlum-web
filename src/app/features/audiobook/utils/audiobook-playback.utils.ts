import { clampGlobalPosition } from './audiobook-track-navigation.utils';
import { MAX_AUDIOBOOK_SPEED, MIN_AUDIOBOOK_SPEED } from '@core/models/app-preferences.model';
import {
  AudiobookBookmark,
  AudiobookChapter,
  AudiobookMetadataRecord,
  AudiobookSummary,
} from '@domain/books/models/audiobook.model';
import { computeListeningFraction } from '@domain/books/utils/audiobook-sync.utils';
import { SLEEP_TIMER_FADE_OUT_SECONDS } from '@features/audiobook/models/audiobook-player.model';

type AudioElementWithVendorPitch = HTMLAudioElement & {
  preservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
  mozPreservesPitch?: boolean;
};

/**
 * Clamps playback speed into the supported `[0.5, 3.0]` range rounded to 2 decimal places.
 */
export function clampPlaybackRate(rate: number): number {
  if (!Number.isFinite(rate)) {
    return 1.0;
  }
  const clamped = Math.min(MAX_AUDIOBOOK_SPEED, Math.max(MIN_AUDIOBOOK_SPEED, rate));
  return Math.round(clamped * 100) / 100;
}

/**
 * Clamps audio element volume into `[0, 1]`.
 */
export function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) {
    return 1;
  }
  return Math.min(1, Math.max(0, Math.round(volume * 1000) / 1000));
}

/**
 * Computes real wall-clock remaining seconds for the audiobook adjusted by `playbackRate`.
 */
export function computeRemainingBookSeconds(
  globalSeconds: number,
  totalDurationSeconds: number,
  playbackRate = 1.0
): number {
  const safeRate = clampPlaybackRate(playbackRate);
  const pos = clampGlobalPosition(globalSeconds, totalDurationSeconds);
  const mediaRemaining = Math.max(0, totalDurationSeconds - pos);
  return Math.round((mediaRemaining / safeRate) * 100) / 100;
}

/**
 * Computes real wall-clock remaining seconds for the active chapter adjusted by `playbackRate`.
 */
export function computeRemainingChapterSeconds(
  chapter: AudiobookChapter | null,
  globalSeconds: number,
  totalDurationSeconds: number,
  nextChapterStartSeconds?: number | null,
  playbackRate = 1.0
): number {
  if (!chapter) {
    return computeRemainingBookSeconds(globalSeconds, totalDurationSeconds, playbackRate);
  }
  const safeRate = clampPlaybackRate(playbackRate);
  const chapterEnd =
    chapter.endSeconds !== undefined && Number.isFinite(chapter.endSeconds)
      ? chapter.endSeconds
      : nextChapterStartSeconds !== undefined &&
          nextChapterStartSeconds !== null &&
          Number.isFinite(nextChapterStartSeconds)
        ? nextChapterStartSeconds
        : totalDurationSeconds;
  const mediaRemaining = Math.max(0, chapterEnd - Math.max(0, globalSeconds));
  return Math.round((mediaRemaining / safeRate) * 100) / 100;
}

/**
 * Linearly ramps volume from `baseVolume` down to `0` during the final fade-out window.
 */
export function computeFadeOutVolume(
  baseVolume: number,
  remainingSeconds: number,
  fadeWindowSeconds: number = SLEEP_TIMER_FADE_OUT_SECONDS
): number {
  const safeBase = clampVolume(baseVolume);
  if (safeBase === 0 || fadeWindowSeconds <= 0) {
    return 0;
  }
  if (!Number.isFinite(remainingSeconds) || remainingSeconds >= fadeWindowSeconds) {
    return safeBase;
  }
  if (remainingSeconds <= 0) {
    return 0;
  }
  return clampVolume(safeBase * (remainingSeconds / fadeWindowSeconds));
}

/**
 * Returns a new bookmark array sorted numerically by position ascending.
 */
export function sortBookmarksByPosition(
  bookmarks: readonly AudiobookBookmark[]
): AudiobookBookmark[] {
  return [...bookmarks].sort((a, b) => {
    if (a.positionSeconds !== b.positionSeconds) {
      return a.positionSeconds - b.positionSeconds;
    }
    return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
  });
}

/**
 * Formats seconds as `M:SS` or `H:MM:SS` for default bookmark labels.
 */
export function formatTimestampLabel(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return '0:00';
  }
  const rounded = Math.floor(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;
  const secStr = seconds < 10 ? `0${seconds}` : `${seconds}`;
  if (hours > 0) {
    const minStr = minutes < 10 ? `0${minutes}` : `${minutes}`;
    return `${hours}:${minStr}:${secStr}`;
  }
  return `${minutes}:${secStr}`;
}

/**
 * Formats a playback speed multiplier cleanly (e.g. `1.0×`, `1.25×`, `1.5×`).
 */
export function formatSpeedLabel(rate: number): string {
  const safe = clampPlaybackRate(rate);
  if (Number.isInteger(safe)) {
    return `${safe.toFixed(1)}×`;
  }
  const twoDec = safe.toFixed(2).replace(/0$/, '');
  return `${twoDec}×`;
}

/**
 * Builds an up-to-date `Book.audiobook` summary from a full `AudiobookMetadataRecord`.
 */
export function buildAudiobookSummaryFromMetadata(
  metadata: AudiobookMetadataRecord
): AudiobookSummary {
  return {
    format: metadata.format,
    totalDurationSeconds: metadata.totalDurationSeconds,
    totalSizeBytes: metadata.totalSizeBytes,
    trackCount: metadata.trackCount,
    ...(metadata.narrator ? { narrator: metadata.narrator } : {}),
    uploadedAt: metadata.uploadedAt,
    positionSeconds: metadata.positionSeconds,
    ...(metadata.previousPositionSeconds !== undefined
      ? { previousPositionSeconds: metadata.previousPositionSeconds }
      : {}),
    ...(metadata.previousPositionSavedAt !== undefined
      ? { previousPositionSavedAt: metadata.previousPositionSavedAt }
      : {}),
    progressFraction:
      metadata.progressFraction ??
      computeListeningFraction(metadata.positionSeconds, metadata.totalDurationSeconds),
    ...(metadata.playbackRate !== undefined ? { playbackRate: metadata.playbackRate } : {}),
    chaptersCount: metadata.chapters.length,
    bookmarksCount: metadata.bookmarks.length,
  };
}

/**
 * Enables pitch preservation across standard and vendor-prefixed properties.
 */
export function applyPreservesPitch(audio: HTMLAudioElement): void {
  const target = audio as AudioElementWithVendorPitch;
  try {
    target.preservesPitch = true;
    target.webkitPreservesPitch = true;
    target.mozPreservesPitch = true;
  } catch {
    // Ignore read-only environments or unsupported browsers.
  }
}

export {
  clampGlobalPosition,
  computeTrackStartOffsets,
  resolveTotalDurationSeconds,
  mapGlobalSecondsToTrack,
  mapTrackOffsetToGlobalSeconds,
  resolveActiveChapter,
  computeAutoRewindPosition,
} from './audiobook-track-navigation.utils';
