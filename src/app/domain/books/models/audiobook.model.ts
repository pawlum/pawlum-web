import {
  AudiobookFormat,
  AudiobookMetadataBookmark,
  AudiobookMetadataChapter,
} from '@core/models/audiobook-storage.model';

export {
  AUDIOBOOK_MIME_TYPES,
  AudiobookStorageError,
  SUPPORTED_AUDIOBOOK_EXTENSIONS,
} from '@core/models/audiobook-storage.model';
export type {
  AudiobookFormat,
  AudiobookMetadataRecord,
  AudiobookStorageErrorCode,
  AudiobookTrackInfo,
  AudiobookTrackRecord,
} from '@core/models/audiobook-storage.model';

export type AudiobookChapter = AudiobookMetadataChapter;

export type AudiobookBookmark = AudiobookMetadataBookmark;

export interface AudiobookSummary {
  format: AudiobookFormat;
  totalDurationSeconds: number;
  totalSizeBytes: number;
  trackCount: number;
  narrator?: string;
  uploadedAt: string;
  positionSeconds?: number;
  previousPositionSeconds?: number;
  previousPositionSavedAt?: string;
  progressFraction?: number;
  playbackRate?: number;
  chaptersCount?: number;
  bookmarksCount?: number;
}

export interface AudiobookExtractedMetadata {
  format: AudiobookFormat;
  title?: string;
  author?: string;
  narrator?: string;
  album?: string;
  publicationYear?: number;
  durationSeconds: number;
  coverDataUrl?: string;
  chapters: AudiobookChapter[];
  hasEmbeddedChapters: boolean;
}
