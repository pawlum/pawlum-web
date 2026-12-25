import {
  AUDIOBOOK_MIME_TYPES,
  AudiobookChapter,
  AudiobookFormat,
  AudiobookMetadataRecord,
  AudiobookSummary,
  AudiobookTrackInfo,
  AudiobookTrackRecord,
} from '@domain/books/models/audiobook.model';
import { ParsedAudioChapter } from './audio-tag-parser.utils';

export type AudiobookExtractorErrorCode =
  'UNSUPPORTED_FORMAT' | 'NO_FILES' | 'TOO_MANY_TRACKS' | 'EXTRACTION_FAILED';

export class AudiobookExtractorError extends Error {
  readonly code: AudiobookExtractorErrorCode;

  constructor(code: AudiobookExtractorErrorCode, message: string) {
    super(message);
    this.name = 'AudiobookExtractorError';
    this.code = code;
  }
}

export interface StagedAudiobookTrack {
  id: string;
  file: File;
  format: AudiobookFormat;
  mimeType: string;
  title: string;
  durationSeconds: number;
  sizeBytes: number;
  embeddedChapters: ParsedAudioChapter[];
}

export interface QuotaCheckResult {
  status: 'ok' | 'warning' | 'exceeded';
  remainingBytes: number | null;
}

const LOW_SPACE_THRESHOLD_BYTES = 20 * 1024 * 1024;
const LOW_SPACE_RATIO = 0.1;

/**
 * Natural numeric-aware filename comparator (`01`, `02`, `10` sort in numeric order).
 */
export function naturalCompareFileNames(a: string, b: string): number {
  const tokensA = a.toLowerCase().match(/(\d+|\D+)/g) ?? [];
  const tokensB = b.toLowerCase().match(/(\d+|\D+)/g) ?? [];
  const len = Math.min(tokensA.length, tokensB.length);

  for (let i = 0; i < len; i++) {
    const partA = tokensA[i];
    const partB = tokensB[i];
    if (partA === partB) continue;

    const numA = /^\d+$/.test(partA);
    const numB = /^\d+$/.test(partB);
    if (numA && numB) {
      const diff = Number(partA) - Number(partB);
      if (diff !== 0) return diff;
      if (partA.length !== partB.length) return partA.length - partB.length;
    } else {
      return partA < partB ? -1 : 1;
    }
  }

  return tokensA.length - tokensB.length;
}

/**
 * Derives a clean track/chapter title from a filename by stripping the extension and separators.
 */
export function cleanTrackTitleFromFileName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^.]+$/, '');
  const cleaned = withoutExt.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || fileName;
}

/**
 * Formats a duration in seconds as `H:MM:SS` or `M:SS`.
 */
export function formatAudioDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return '0:00';
  }
  const rounded = Math.round(totalSeconds);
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
 * Formats a byte count as a compact human-readable file size string.
 */
export function formatAudioFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB'] as const;
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  const decimals = unitIndex === 0 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(decimals)} ${units[unitIndex]}`;
}

/**
 * Evaluates pre-flight browser storage quota headroom for a staged audio bundle.
 */
export function evaluateQuotaHeadroom(
  requiredBytes: number,
  usageBytes: number | null,
  quotaBytes: number | null
): QuotaCheckResult {
  if (usageBytes === null || quotaBytes === null || quotaBytes <= 0) {
    return { status: 'ok', remainingBytes: null };
  }
  const remainingBytes = Math.max(0, quotaBytes - usageBytes);
  if (requiredBytes > remainingBytes) {
    return { status: 'exceeded', remainingBytes };
  }
  const afterRemaining = remainingBytes - requiredBytes;
  if (afterRemaining < LOW_SPACE_THRESHOLD_BYTES || afterRemaining / quotaBytes < LOW_SPACE_RATIO) {
    return { status: 'warning', remainingBytes };
  }
  return { status: 'ok', remainingBytes };
}

/**
 * Re-aggregates chapters from an ordered list of staged tracks.
 * Single-track embedded chapters are preserved; multi-track bundles become cumulative chapters.
 */
export function buildChaptersFromTracks(
  tracks: readonly StagedAudiobookTrack[]
): AudiobookChapter[] {
  if (tracks.length === 0) return [];

  if (tracks.length === 1 && tracks[0].embeddedChapters.length > 0) {
    return tracks[0].embeddedChapters.map((chapter, index) => ({
      id: `ch-${index + 1}`,
      title: chapter.title,
      startSeconds: chapter.startSeconds,
      ...(chapter.endSeconds !== undefined ? { endSeconds: chapter.endSeconds } : {}),
      trackIndex: 0,
    }));
  }

  let cursorSeconds = 0;
  return tracks.map((track, index) => {
    const startSeconds = Math.round(cursorSeconds * 100) / 100;
    const duration = Math.max(0, track.durationSeconds);
    const endSeconds =
      duration > 0 ? Math.round((cursorSeconds + duration) * 100) / 100 : undefined;
    cursorSeconds += duration;

    return {
      id: `ch-${index + 1}`,
      title: track.title || `Track ${index + 1}`,
      startSeconds,
      ...(endSeconds !== undefined ? { endSeconds } : {}),
      trackIndex: index,
    };
  });
}

/**
 * Builds IndexedDB track records, lightweight metadata record, and `Book.audiobook` summary.
 */
export function buildAudiobookAttachment(
  bookId: string,
  tracks: readonly StagedAudiobookTrack[],
  options: { narrator?: string; uploadedAt?: string } = {}
): {
  trackRecords: AudiobookTrackRecord[];
  metadata: AudiobookMetadataRecord;
  summary: AudiobookSummary;
} {
  const uploadedAt = options.uploadedAt ?? new Date().toISOString();
  const narrator = options.narrator?.trim() || undefined;
  const primaryFormat: AudiobookFormat = tracks[0]?.format ?? 'mp3';

  let totalDurationSeconds = 0;
  let totalSizeBytes = 0;

  const trackRecords: AudiobookTrackRecord[] = tracks.map((track, index) => {
    const mimeType = track.mimeType || AUDIOBOOK_MIME_TYPES[track.format];
    const durationSeconds = Math.max(0, track.durationSeconds);
    totalDurationSeconds += durationSeconds;
    totalSizeBytes += track.sizeBytes;

    return {
      id: `${bookId}:track:${index}:${crypto.randomUUID().slice(0, 8)}`,
      bookId,
      trackIndex: index,
      title: (track.title || cleanTrackTitleFromFileName(track.file.name)).slice(0, 500),
      fileName: track.file.name.slice(0, 500),
      mimeType,
      format: track.format,
      durationSeconds,
      sizeBytes: track.sizeBytes,
      uploadedAt,
      blob: track.file,
    };
  });

  const roundedDuration = Math.round(totalDurationSeconds * 100) / 100;
  const trackInfos: AudiobookTrackInfo[] = trackRecords.map(({ blob: _blob, ...info }) => info);
  const chapters = buildChaptersFromTracks(tracks);

  const metadata: AudiobookMetadataRecord = {
    bookId,
    format: primaryFormat,
    ...(narrator ? { narrator } : {}),
    totalDurationSeconds: roundedDuration,
    totalSizeBytes,
    trackCount: trackInfos.length,
    tracks: trackInfos,
    chapters,
    positionSeconds: 0,
    bookmarks: [],
    uploadedAt,
    updatedAt: uploadedAt,
  };

  const summary: AudiobookSummary = {
    format: primaryFormat,
    totalDurationSeconds: roundedDuration,
    totalSizeBytes,
    trackCount: trackInfos.length,
    ...(narrator ? { narrator } : {}),
    uploadedAt,
    chaptersCount: chapters.length,
    bookmarksCount: 0,
  };

  return { trackRecords, metadata, summary };
}
