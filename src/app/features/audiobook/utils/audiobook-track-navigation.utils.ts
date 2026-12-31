import type { AudiobookChapter, AudiobookTrackInfo } from '@domain/books/models/audiobook.model';
import {
  AUTO_REWIND_PAUSE_THRESHOLD_MS,
  type TrackLocation,
} from '@features/audiobook/models/audiobook-player.model';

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
