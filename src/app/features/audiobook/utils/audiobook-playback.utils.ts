import { MAX_AUDIOBOOK_SPEED, MIN_AUDIOBOOK_SPEED } from '@core/models/app-preferences.model';
import {
  AudiobookBookmark,
  AudiobookChapter,
  AudiobookMetadataRecord,
  AudiobookSummary,
  AudiobookTrackInfo,
} from '@domain/books/models/audiobook.model';
import { computeListeningFraction } from '@domain/books/utils/audiobook-sync.utils';
import {
  AUTO_REWIND_PAUSE_THRESHOLD_MS,
  SLEEP_TIMER_FADE_OUT_SECONDS,
  TrackLocation,
} from '@features/audiobook/models/audiobook-player.model';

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
 * Clamps a global playback position into `[0, totalDurationSeconds]`.
 */
export function clampGlobalPosition(globalSeconds: number, totalDurationSeconds: number): number {
  if (!Number.isFinite(globalSeconds) || globalSeconds <= 0) {
    return 0;
  }
  if (!Number.isFinite(totalDurationSeconds) || totalDurationSeconds <= 0) {
    return Math.round(globalSeconds * 100) / 100;
  }
  return Math.min(totalDurationSeconds, Math.round(globalSeconds * 100) / 100);
}

/**
 * Computes cumulative start timestamps (in seconds) for an ordered list of tracks.
 */
export function computeTrackStartOffsets(
  tracks: readonly Pick<AudiobookTrackInfo, 'durationSeconds'>[]
): number[] {
  const offsets: number[] = [];
  let cursor = 0;
  for (const track of tracks) {
    offsets.push(cursor);
    cursor +=
      Number.isFinite(track.durationSeconds) && track.durationSeconds > 0
        ? track.durationSeconds
        : 0;
  }
  return offsets;
}

/**
 * Resolves total audiobook duration from stored metadata or the sum of track durations.
 */
export function resolveTotalDurationSeconds(
  metadataDuration: number,
  tracks: readonly Pick<AudiobookTrackInfo, 'durationSeconds'>[]
): number {
  const trackSum = tracks.reduce(
    (sum, track) =>
      sum +
      (Number.isFinite(track.durationSeconds) && track.durationSeconds > 0
        ? track.durationSeconds
        : 0),
    0
  );
  if (trackSum > 0) {
    return Math.round(trackSum * 100) / 100;
  }
  return Number.isFinite(metadataDuration) && metadataDuration > 0
    ? Math.round(metadataDuration * 100) / 100
    : 0;
}

/**
 * Maps a global audiobook timestamp to `(trackIndex, trackOffsetSeconds)`.
 */
export function mapGlobalSecondsToTrack(
  globalSeconds: number,
  tracks: readonly Pick<AudiobookTrackInfo, 'durationSeconds'>[]
): TrackLocation {
  if (tracks.length === 0) {
    return {
      trackIndex: 0,
      trackOffsetSeconds: 0,
      trackStartSeconds: 0,
      trackDurationSeconds: 0,
      clampedGlobalSeconds: 0,
    };
  }

  const totalDuration = resolveTotalDurationSeconds(0, tracks);
  const clamped = clampGlobalPosition(globalSeconds, totalDuration);
  const offsets = computeTrackStartOffsets(tracks);

  for (let i = 0; i < tracks.length; i++) {
    const start = offsets[i];
    const duration =
      Number.isFinite(tracks[i].durationSeconds) && tracks[i].durationSeconds > 0
        ? tracks[i].durationSeconds
        : 0;
    const end = start + duration;
    const isLast = i === tracks.length - 1;

    if (clamped < end || isLast) {
      const offset = duration > 0 ? Math.min(duration, Math.max(0, clamped - start)) : 0;
      return {
        trackIndex: i,
        trackOffsetSeconds: Math.round(offset * 100) / 100,
        trackStartSeconds: Math.round(start * 100) / 100,
        trackDurationSeconds: duration,
        clampedGlobalSeconds: clamped,
      };
    }
  }

  const lastIndex = tracks.length - 1;
  const lastDuration = Math.max(0, tracks[lastIndex].durationSeconds);
  return {
    trackIndex: lastIndex,
    trackOffsetSeconds: lastDuration,
    trackStartSeconds: offsets[lastIndex],
    trackDurationSeconds: lastDuration,
    clampedGlobalSeconds: clamped,
  };
}

/**
 * Maps a `(trackIndex, trackOffsetSeconds)` pair back to a global audiobook timestamp.
 */
export function mapTrackOffsetToGlobalSeconds(
  trackIndex: number,
  trackOffsetSeconds: number,
  tracks: readonly Pick<AudiobookTrackInfo, 'durationSeconds'>[]
): number {
  if (tracks.length === 0) {
    return 0;
  }
  const safeIndex = Math.min(tracks.length - 1, Math.max(0, Math.floor(trackIndex)));
  const offsets = computeTrackStartOffsets(tracks);
  const trackDuration = Math.max(0, tracks[safeIndex].durationSeconds);
  const safeOffset =
    !Number.isFinite(trackOffsetSeconds) || trackOffsetSeconds <= 0
      ? 0
      : trackDuration > 0
        ? Math.min(trackDuration, trackOffsetSeconds)
        : trackOffsetSeconds;
  return Math.round((offsets[safeIndex] + safeOffset) * 100) / 100;
}

/**
 * Finds the active chapter for a global playback position.
 * Works regardless of input ordering by scanning chapters sorted numerically by `startSeconds`.
 */
export function resolveActiveChapter(
  chapters: readonly AudiobookChapter[],
  globalSeconds: number
): { chapter: AudiobookChapter; index: number } | null {
  if (chapters.length === 0) {
    return null;
  }
  const pos = Number.isFinite(globalSeconds) && globalSeconds > 0 ? globalSeconds : 0;

  let activeIndex = 0;
  let bestStart = -Infinity;

  for (let i = 0; i < chapters.length; i++) {
    const start = chapters[i].startSeconds;
    if (start <= pos && start >= bestStart) {
      bestStart = start;
      activeIndex = i;
    }
  }

  return { chapter: chapters[activeIndex], index: activeIndex };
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
 * Computes the auto-rewound playback position when resuming after an extended pause.
 */
export function computeAutoRewindPosition(
  currentPositionSeconds: number,
  pausedDurationMs: number,
  autoRewindSeconds: number,
  thresholdMs: number = AUTO_REWIND_PAUSE_THRESHOLD_MS
): number {
  const safePosition =
    Number.isFinite(currentPositionSeconds) && currentPositionSeconds > 0
      ? currentPositionSeconds
      : 0;
  if (
    !Number.isFinite(pausedDurationMs) ||
    pausedDurationMs <= thresholdMs ||
    !Number.isFinite(autoRewindSeconds) ||
    autoRewindSeconds <= 0
  ) {
    return safePosition;
  }
  return Math.max(0, Math.round((safePosition - autoRewindSeconds) * 100) / 100);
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
