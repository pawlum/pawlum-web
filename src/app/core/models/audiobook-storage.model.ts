export type AudiobookFormat = 'mp3' | 'm4b' | 'm4a' | 'ogg' | 'opus' | 'wav' | 'flac';

export const SUPPORTED_AUDIOBOOK_EXTENSIONS = [
  '.mp3',
  '.m4b',
  '.m4a',
  '.ogg',
  '.opus',
  '.wav',
  '.flac',
] as const;

export const AUDIOBOOK_MIME_TYPES: Record<AudiobookFormat, string> = {
  mp3: 'audio/mpeg',
  m4b: 'audio/mp4',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
  wav: 'audio/wav',
  flac: 'audio/flac',
};

export interface AudiobookTrackRecord {
  id: string;
  bookId: string;
  trackIndex: number;
  title: string;
  fileName: string;
  mimeType: string;
  format: AudiobookFormat;
  durationSeconds: number;
  sizeBytes: number;
  uploadedAt: string;
  blob: Blob;
}

export type AudiobookTrackInfo = Omit<AudiobookTrackRecord, 'blob'>;

export interface AudiobookMetadataChapter {
  id: string;
  title: string;
  startSeconds: number;
  endSeconds?: number;
  trackIndex: number;
}

export interface AudiobookMetadataBookmark {
  id: string;
  positionSeconds: number;
  trackIndex?: number;
  label: string;
  note?: string;
  createdAt: string;
}

export interface AudiobookMetadataRecord {
  bookId: string;
  format: AudiobookFormat;
  narrator?: string;
  totalDurationSeconds: number;
  totalSizeBytes: number;
  trackCount: number;
  tracks: AudiobookTrackInfo[];
  chapters: AudiobookMetadataChapter[];
  positionSeconds: number;
  previousPositionSeconds?: number;
  previousPositionSavedAt?: string;
  progressFraction?: number;
  playbackRate?: number;
  bookmarks: AudiobookMetadataBookmark[];
  uploadedAt: string;
  updatedAt: string;
}

export type AudiobookStorageErrorCode = 'STORAGE_QUOTA_EXCEEDED' | 'INDEXEDDB_UNAVAILABLE';

export class AudiobookStorageError extends Error {
  readonly code: AudiobookStorageErrorCode;

  constructor(code: AudiobookStorageErrorCode, message: string) {
    super(message);
    this.name = 'AudiobookStorageError';
    this.code = code;
  }
}
