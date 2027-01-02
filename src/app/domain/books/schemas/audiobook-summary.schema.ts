import '../../../core/zod-config';
import * as z from 'zod';

export const AUDIOBOOK_MAX_TRACKS = 500;
export const AUDIOBOOK_MAX_CHAPTERS = 2_000;
export const AUDIOBOOK_MAX_BOOKMARKS = 1_000;
export const AUDIOBOOK_MAX_DURATION_SECONDS = 3_600_000;
export const AUDIOBOOK_MAX_SIZE_BYTES = 10_737_418_240; // 10 GiB

export const AudiobookFormatSchema = z.enum(['mp3', 'm4b', 'm4a', 'ogg', 'opus', 'wav', 'flac']);

const OPTIONAL_AUDIO_POS_SCHEMA = z.number().min(0).max(AUDIOBOOK_MAX_DURATION_SECONDS).optional();

export const AudiobookSummarySchema = z.object({
  format: AudiobookFormatSchema,
  totalDurationSeconds: z.number().min(0).max(AUDIOBOOK_MAX_DURATION_SECONDS),
  totalSizeBytes: z.number().int().min(0).max(AUDIOBOOK_MAX_SIZE_BYTES),
  trackCount: z.number().int().min(1).max(AUDIOBOOK_MAX_TRACKS),
  narrator: z.string().min(1).max(300).optional(),
  uploadedAt: z.string().min(1).max(64),
  positionSeconds: OPTIONAL_AUDIO_POS_SCHEMA,
  previousPositionSeconds: OPTIONAL_AUDIO_POS_SCHEMA,
  previousPositionSavedAt: z.string().max(64).optional(),
  progressFraction: z.number().min(0).max(1).optional(),
  playbackRate: z.number().min(0.25).max(4).optional(),
  chaptersCount: z.number().int().min(0).max(AUDIOBOOK_MAX_CHAPTERS).optional(),
  bookmarksCount: z.number().int().min(0).max(AUDIOBOOK_MAX_BOOKMARKS).optional(),
});
