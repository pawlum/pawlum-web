import '../../../core/zod-config';
import * as z from 'zod';
import { AudiobookMetadataRecord } from '@domain/books/models/audiobook.model';
import {
  AUDIOBOOK_MAX_BOOKMARKS,
  AUDIOBOOK_MAX_CHAPTERS,
  AUDIOBOOK_MAX_DURATION_SECONDS,
  AUDIOBOOK_MAX_SIZE_BYTES,
  AUDIOBOOK_MAX_TRACKS,
  AudiobookFormatSchema,
  AudiobookSummarySchema,
} from '@domain/books/schemas/audiobook-summary.schema';

export {
  AUDIOBOOK_MAX_BOOKMARKS,
  AUDIOBOOK_MAX_CHAPTERS,
  AUDIOBOOK_MAX_DURATION_SECONDS,
  AUDIOBOOK_MAX_SIZE_BYTES,
  AUDIOBOOK_MAX_TRACKS,
  AudiobookFormatSchema,
  AudiobookSummarySchema,
};

export const AudiobookChapterSchema = z.object({
  id: z.string().min(1).max(128),
  title: z.string().min(1).max(500),
  startSeconds: z.number().min(0).max(AUDIOBOOK_MAX_DURATION_SECONDS),
  endSeconds: z.number().min(0).max(AUDIOBOOK_MAX_DURATION_SECONDS).optional(),
  trackIndex: z
    .number()
    .int()
    .min(0)
    .max(AUDIOBOOK_MAX_TRACKS - 1),
});

export const AudiobookBookmarkSchema = z.object({
  id: z.string().min(1).max(128),
  positionSeconds: z.number().min(0).max(AUDIOBOOK_MAX_DURATION_SECONDS),
  trackIndex: z
    .number()
    .int()
    .min(0)
    .max(AUDIOBOOK_MAX_TRACKS - 1)
    .optional(),
  label: z.string().min(1).max(300),
  note: z.string().min(1).max(1000).optional(),
  createdAt: z.string().min(1).max(64),
});

export const AudiobookTrackInfoSchema = z.object({
  id: z.string().min(1).max(256),
  bookId: z.string().min(1).max(128),
  trackIndex: z
    .number()
    .int()
    .min(0)
    .max(AUDIOBOOK_MAX_TRACKS - 1),
  title: z.string().min(1).max(500),
  fileName: z.string().min(1).max(500),
  mimeType: z.string().min(1).max(128),
  format: AudiobookFormatSchema,
  durationSeconds: z.number().min(0).max(AUDIOBOOK_MAX_DURATION_SECONDS),
  sizeBytes: z.number().int().min(0).max(AUDIOBOOK_MAX_SIZE_BYTES),
  uploadedAt: z.string().min(1).max(64),
});

export const AudiobookMetadataRecordSchema = z.object({
  bookId: z.string().min(1).max(128),
  format: AudiobookFormatSchema,
  narrator: z.string().min(1).max(300).optional(),
  totalDurationSeconds: z.number().min(0).max(AUDIOBOOK_MAX_DURATION_SECONDS),
  totalSizeBytes: z.number().int().min(0).max(AUDIOBOOK_MAX_SIZE_BYTES),
  trackCount: z.number().int().min(0).max(AUDIOBOOK_MAX_TRACKS),
  tracks: z.array(AudiobookTrackInfoSchema).max(AUDIOBOOK_MAX_TRACKS),
  chapters: z.array(AudiobookChapterSchema).max(AUDIOBOOK_MAX_CHAPTERS),
  positionSeconds: z.number().min(0).max(AUDIOBOOK_MAX_DURATION_SECONDS),
  previousPositionSeconds: z.number().min(0).max(AUDIOBOOK_MAX_DURATION_SECONDS).optional(),
  previousPositionSavedAt: z.string().max(64).optional(),
  progressFraction: z.number().min(0).max(1).optional(),
  playbackRate: z.number().min(0.25).max(4).optional(),
  bookmarks: z.array(AudiobookBookmarkSchema).max(AUDIOBOOK_MAX_BOOKMARKS),
  uploadedAt: z.string().min(1).max(64),
  updatedAt: z.string().min(1).max(64),
});

/**
 * Validates raw persisted audiobook metadata records with Zod, discarding corrupted entries safely.
 */
export function parseStoredAudiobookMetadata(records: unknown[]): AudiobookMetadataRecord[] {
  const validRecords: AudiobookMetadataRecord[] = [];

  for (const record of records) {
    const parsed = AudiobookMetadataRecordSchema.safeParse(record);
    if (parsed.success) {
      validRecords.push(parsed.data);
    } else {
      console.warn(
        '[AudiobookSchema] Discarded invalid stored audiobook metadata record:',
        parsed.error.issues
      );
    }
  }

  return validRecords;
}
