import { describe, expect, it } from 'vitest';
import { AudiobookChapter, AudiobookMetadataRecord } from '@domain/books/models/audiobook.model';
import {
  applyPreservesPitch,
  buildAudiobookSummaryFromMetadata,
  clampGlobalPosition,
  clampPlaybackRate,
  clampVolume,
  computeAutoRewindPosition,
  computeFadeOutVolume,
  computeRemainingBookSeconds,
  computeRemainingChapterSeconds,
  computeTrackStartOffsets,
  formatTimestampLabel,
  mapGlobalSecondsToTrack,
  mapTrackOffsetToGlobalSeconds,
  resolveActiveChapter,
  resolveTotalDurationSeconds,
  sortBookmarksByPosition,
} from './audiobook-playback.utils';

describe('audiobook-playback.utils', () => {
  const tracks = [{ durationSeconds: 100 }, { durationSeconds: 200 }, { durationSeconds: 300 }];
  const chapters: AudiobookChapter[] = [
    { id: 'ch-1', title: 'One', startSeconds: 0, endSeconds: 150, trackIndex: 0 },
    { id: 'ch-2', title: 'Two', startSeconds: 150, endSeconds: 400, trackIndex: 1 },
    { id: 'ch-3', title: 'Three', startSeconds: 400, trackIndex: 2 },
  ];

  it('clamps playbackRate, volume, and global position safely', () => {
    expect(clampPlaybackRate(0.2)).toBe(0.5);
    expect(clampPlaybackRate(4.5)).toBe(3.0);
    expect(clampPlaybackRate(1.256)).toBe(1.26);
    expect(clampPlaybackRate(1.254)).toBe(1.25);
    expect(clampPlaybackRate(Number.NaN)).toBe(1.0);

    expect(clampVolume(-0.2)).toBe(0);
    expect(clampVolume(1.5)).toBe(1);
    expect(clampVolume(Number.POSITIVE_INFINITY)).toBe(1);

    expect(clampGlobalPosition(-10, 600)).toBe(0);
    expect(clampGlobalPosition(750, 600)).toBe(600);
    expect(clampGlobalPosition(123.456, 600)).toBe(123.46);
  });

  it('maps global seconds to track index and offset and back across multi-track books', () => {
    expect(computeTrackStartOffsets(tracks)).toEqual([0, 100, 300]);
    expect(resolveTotalDurationSeconds(0, tracks)).toBe(600);

    expect(mapGlobalSecondsToTrack(0, tracks)).toEqual({
      trackIndex: 0,
      trackOffsetSeconds: 0,
      trackStartSeconds: 0,
      trackDurationSeconds: 100,
      clampedGlobalSeconds: 0,
    });

    expect(mapGlobalSecondsToTrack(100, tracks)).toEqual({
      trackIndex: 1,
      trackOffsetSeconds: 0,
      trackStartSeconds: 100,
      trackDurationSeconds: 200,
      clampedGlobalSeconds: 100,
    });

    expect(mapGlobalSecondsToTrack(350, tracks)).toEqual({
      trackIndex: 2,
      trackOffsetSeconds: 50,
      trackStartSeconds: 300,
      trackDurationSeconds: 300,
      clampedGlobalSeconds: 350,
    });

    expect(mapGlobalSecondsToTrack(999, tracks)).toEqual({
      trackIndex: 2,
      trackOffsetSeconds: 300,
      trackStartSeconds: 300,
      trackDurationSeconds: 300,
      clampedGlobalSeconds: 600,
    });

    expect(mapGlobalSecondsToTrack(50, [])).toEqual({
      trackIndex: 0,
      trackOffsetSeconds: 0,
      trackStartSeconds: 0,
      trackDurationSeconds: 0,
      clampedGlobalSeconds: 0,
    });

    expect(mapTrackOffsetToGlobalSeconds(2, 50, tracks)).toBe(350);
    expect(mapTrackOffsetToGlobalSeconds(10, 5, tracks)).toBe(305);
  });

  it('resolves active chapter regardless of input order', () => {
    expect(resolveActiveChapter([], 10)).toBeNull();
    expect(resolveActiveChapter(chapters, 0)?.chapter.id).toBe('ch-1');
    expect(resolveActiveChapter(chapters, 149.9)?.chapter.id).toBe('ch-1');
    expect(resolveActiveChapter(chapters, 150)?.chapter.id).toBe('ch-2');
    expect(resolveActiveChapter(chapters, 550)?.chapter.id).toBe('ch-3');

    const shuffled = [chapters[2], chapters[0], chapters[1]];
    expect(resolveActiveChapter(shuffled, 200)?.chapter.id).toBe('ch-2');
  });

  it('computes speed-adjusted remaining book and chapter seconds', () => {
    expect(computeRemainingBookSeconds(200, 600, 2.0)).toBe(200);
    expect(computeRemainingChapterSeconds(chapters[0], 50, 600, 150, 2.0)).toBe(50);
    expect(computeRemainingChapterSeconds(chapters[2], 500, 600, null, 1.0)).toBe(100);
    expect(computeRemainingChapterSeconds(null, 300, 600, null, 1.5)).toBe(200);
  });

  it('computes auto-rewind after pauses exceeding threshold', () => {
    expect(computeAutoRewindPosition(120, 60_000, 5)).toBe(120);
    expect(computeAutoRewindPosition(120, 120_000, 5)).toBe(120);
    expect(computeAutoRewindPosition(120, 120_001, 5)).toBe(115);
    expect(computeAutoRewindPosition(3, 180_000, 10)).toBe(0);
    expect(computeAutoRewindPosition(120, 180_000, 0)).toBe(120);
  });

  it('computes linear sleep timer fade-out volume ramp', () => {
    expect(computeFadeOutVolume(0.8, 15, 10)).toBe(0.8);
    expect(computeFadeOutVolume(0.8, 10, 10)).toBe(0.8);
    expect(computeFadeOutVolume(0.8, 5, 10)).toBe(0.4);
    expect(computeFadeOutVolume(0.8, 0, 10)).toBe(0);
    expect(computeFadeOutVolume(0, 5, 10)).toBe(0);
  });

  it('sorts bookmarks numerically, formats timestamps, builds summary, and sets pitch flags', () => {
    const sorted = sortBookmarksByPosition([
      { id: 'b2', positionSeconds: 200, label: 'Later', createdAt: '2026-12-25T10:02:00Z' },
      { id: 'b1', positionSeconds: 40, label: 'Early', createdAt: '2026-12-25T10:01:00Z' },
      { id: 'b3', positionSeconds: 40, label: 'Earlier', createdAt: '2026-12-25T10:00:00Z' },
    ]);
    expect(sorted.map((b) => b.id)).toEqual(['b3', 'b1', 'b2']);

    expect(formatTimestampLabel(0)).toBe('0:00');
    expect(formatTimestampLabel(75)).toBe('1:15');
    expect(formatTimestampLabel(3661)).toBe('1:01:01');

    const meta: AudiobookMetadataRecord = {
      bookId: 'book-1',
      format: 'm4b',
      narrator: 'Narrator Name',
      totalDurationSeconds: 600,
      totalSizeBytes: 1234,
      trackCount: 1,
      tracks: [],
      chapters,
      positionSeconds: 120,
      playbackRate: 1.5,
      bookmarks: sorted,
      uploadedAt: '2026-12-25T10:00:00Z',
      updatedAt: '2026-12-25T10:05:00Z',
    };
    expect(buildAudiobookSummaryFromMetadata(meta)).toEqual({
      format: 'm4b',
      totalDurationSeconds: 600,
      totalSizeBytes: 1234,
      trackCount: 1,
      narrator: 'Narrator Name',
      uploadedAt: '2026-12-25T10:00:00Z',
      positionSeconds: 120,
      progressFraction: 0.2,
      playbackRate: 1.5,
      chaptersCount: 3,
      bookmarksCount: 3,
    });

    const audio = {} as HTMLAudioElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
      mozPreservesPitch?: boolean;
    };
    applyPreservesPitch(audio);
    expect(audio.preservesPitch).toBe(true);
    expect(audio.webkitPreservesPitch).toBe(true);
    expect(audio.mozPreservesPitch).toBe(true);
  });
});
