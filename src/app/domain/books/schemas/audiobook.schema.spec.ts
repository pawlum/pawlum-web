import { describe, expect, it, vi } from 'vitest';
import {
  AUDIOBOOK_MAX_BOOKMARKS,
  AUDIOBOOK_MAX_CHAPTERS,
  AUDIOBOOK_MAX_DURATION_SECONDS,
  AUDIOBOOK_MAX_TRACKS,
  AudiobookBookmarkSchema,
  AudiobookChapterSchema,
  AudiobookFormatSchema,
  AudiobookMetadataRecordSchema,
  AudiobookSummarySchema,
  parseStoredAudiobookMetadata,
} from '@domain/books/schemas/audiobook.schema';
import { BookSchema } from '@domain/books/schemas/book.schema';

describe('audiobook.schema', () => {
  it('accepts all supported audiobook formats and rejects unknown ones', () => {
    for (const format of ['mp3', 'm4b', 'm4a', 'ogg', 'opus', 'wav', 'flac']) {
      expect(AudiobookFormatSchema.safeParse(format).success).toBe(true);
    }
    expect(AudiobookFormatSchema.safeParse('wma').success).toBe(false);
    expect(AudiobookFormatSchema.safeParse('aac').success).toBe(false);
  });

  it('validates chapters and bookmarks within strict bounds', () => {
    expect(
      AudiobookChapterSchema.safeParse({
        id: 'ch-1',
        title: 'Prologue',
        startSeconds: 0,
        endSeconds: 320,
        trackIndex: 0,
      }).success
    ).toBe(true);

    expect(
      AudiobookChapterSchema.safeParse({
        id: 'ch-bad',
        title: 'Too many',
        startSeconds: 0,
        trackIndex: AUDIOBOOK_MAX_TRACKS,
      }).success
    ).toBe(false);

    expect(
      AudiobookChapterSchema.safeParse({
        id: 'ch-neg',
        title: 'Negative start',
        startSeconds: -1,
        trackIndex: 0,
      }).success
    ).toBe(false);

    expect(
      AudiobookBookmarkSchema.safeParse({
        id: 'bm-1',
        positionSeconds: 120.5,
        trackIndex: 2,
        label: 'Great quote',
        note: 'Chapter opening reflection',
        createdAt: '2026-12-25T10:00:00.000Z',
      }).success
    ).toBe(true);

    expect(
      AudiobookBookmarkSchema.safeParse({
        id: 'bm-long-note',
        positionSeconds: 120.5,
        label: 'Too long',
        note: 'x'.repeat(1001),
        createdAt: '2026-12-25T10:00:00.000Z',
      }).success
    ).toBe(false);

    expect(
      AudiobookBookmarkSchema.safeParse({
        id: 'bm-over',
        positionSeconds: AUDIOBOOK_MAX_DURATION_SECONDS + 1,
        label: 'Out of bounds',
        createdAt: '2026-12-25T10:00:00.000Z',
      }).success
    ).toBe(false);
  });

  it('validates AudiobookSummary and integrates optionally into BookSchema', () => {
    const validSummary = {
      format: 'm4b' as const,
      totalDurationSeconds: 36_000,
      totalSizeBytes: 250_000_000,
      trackCount: 1,
      narrator: 'Michael Kramer',
      uploadedAt: '2026-12-25T10:00:00.000Z',
      positionSeconds: 1200,
      playbackRate: 1.5,
      chaptersCount: 42,
      bookmarksCount: 3,
    };

    expect(AudiobookSummarySchema.safeParse(validSummary).success).toBe(true);
    expect(
      AudiobookSummarySchema.safeParse({
        ...validSummary,
        previousPositionSeconds: 600,
        previousPositionSavedAt: '2026-12-25T10:30:00.000Z',
        progressFraction: 0.3333,
      }).success
    ).toBe(true);
    expect(
      AudiobookSummarySchema.safeParse({ ...validSummary, previousPositionSeconds: -1 }).success
    ).toBe(false);
    expect(
      AudiobookSummarySchema.safeParse({ ...validSummary, progressFraction: 1.2 }).success
    ).toBe(false);
    expect(AudiobookSummarySchema.safeParse({ ...validSummary, trackCount: 0 }).success).toBe(
      false
    );
    expect(AudiobookSummarySchema.safeParse({ ...validSummary, playbackRate: 5 }).success).toBe(
      false
    );

    const bookWithAudiobook = {
      id: 'book-audio-1',
      title: 'The Way of Kings',
      author: 'Brandon Sanderson',
      totalPages: 1007,
      currentPage: 100,
      status: 'reading',
      audiobook: validSummary,
      createdAt: '2026-12-25T10:00:00.000Z',
      updatedAt: '2026-12-25T10:00:00.000Z',
    };
    expect(BookSchema.safeParse(bookWithAudiobook).success).toBe(true);
  });

  it('enforces max tracks, chapters, and bookmarks in AudiobookMetadataRecordSchema', () => {
    const baseRecord = {
      bookId: 'book-1',
      format: 'mp3' as const,
      totalDurationSeconds: 1000,
      totalSizeBytes: 5000,
      trackCount: 1,
      tracks: [
        {
          id: 'book-1::t1',
          bookId: 'book-1',
          trackIndex: 0,
          title: 'Track 1',
          fileName: 't1.mp3',
          mimeType: 'audio/mpeg',
          format: 'mp3' as const,
          durationSeconds: 1000,
          sizeBytes: 5000,
          uploadedAt: '2026-12-25T10:00:00.000Z',
        },
      ],
      chapters: [],
      positionSeconds: 0,
      bookmarks: [],
      uploadedAt: '2026-12-25T10:00:00.000Z',
      updatedAt: '2026-12-25T10:00:00.000Z',
    };

    expect(AudiobookMetadataRecordSchema.safeParse(baseRecord).success).toBe(true);

    const tooManyChapters = Array.from({ length: AUDIOBOOK_MAX_CHAPTERS + 1 }, (_, i) => ({
      id: `ch-${i}`,
      title: `Chapter ${i}`,
      startSeconds: i,
      trackIndex: 0,
    }));
    expect(
      AudiobookMetadataRecordSchema.safeParse({ ...baseRecord, chapters: tooManyChapters }).success
    ).toBe(false);

    const tooManyBookmarks = Array.from({ length: AUDIOBOOK_MAX_BOOKMARKS + 1 }, (_, i) => ({
      id: `bm-${i}`,
      positionSeconds: i,
      label: `BM ${i}`,
      createdAt: '2026-12-25T10:00:00.000Z',
    }));
    expect(
      AudiobookMetadataRecordSchema.safeParse({ ...baseRecord, bookmarks: tooManyBookmarks })
        .success
    ).toBe(false);
  });

  it('safely discards corrupted metadata entries in parseStoredAudiobookMetadata', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const parsed = parseStoredAudiobookMetadata([
      {
        bookId: 'valid-1',
        format: 'flac',
        totalDurationSeconds: 100,
        totalSizeBytes: 2048,
        trackCount: 0,
        tracks: [],
        chapters: [],
        positionSeconds: 0,
        bookmarks: [],
        uploadedAt: '2026-12-25T10:00:00.000Z',
        updatedAt: '2026-12-25T10:00:00.000Z',
      },
      { bookId: '', format: 'invalid-format' },
      null,
    ]);

    expect(parsed).toHaveLength(1);
    expect(parsed[0].bookId).toBe('valid-1');
    expect(warnSpy).toHaveBeenCalledTimes(2);
    warnSpy.mockRestore();
  });
});
