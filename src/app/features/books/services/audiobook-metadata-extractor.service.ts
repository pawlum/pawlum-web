import { Injectable, inject } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { formatTaskBytes, formatTaskTemplate } from '@core/utils/background-task-format.utils';
import {
  AUDIOBOOK_MIME_TYPES,
  AudiobookExtractedMetadata,
} from '@domain/books/models/audiobook.model';
import { AUDIOBOOK_MAX_TRACKS } from '@domain/books/schemas/audiobook.schema';
import {
  AudioFormatError,
  detectAudioFormat,
  extractId3v2Buffer,
  extractMp4MoovBuffer,
  extractQuickTimeChaptersFromBlob,
  parseId3v2Tags,
  parseMp4AudioTags,
  probeAudioDuration,
} from '../utils/audio-tag-parser.utils';
import {
  AudiobookExtractorError,
  StagedAudiobookTrack,
  buildChaptersFromTracks,
  cleanTrackTitleFromFileName,
  naturalCompareFileNames,
} from '../utils/audiobook-attach.utils';
import { ImageOptimizerService } from './image-optimizer.service';

export interface AudiobookBundleExtractionResult {
  tracks: StagedAudiobookTrack[];
  extracted: AudiobookExtractedMetadata;
}

@Injectable({ providedIn: 'root' })
export class AudiobookMetadataExtractorService {
  private readonly imageOptimizer = inject(ImageOptimizerService);
  private readonly backgroundTasks = inject(BackgroundTaskService);
  private readonly i18n = inject(I18nService);

  /**
   * Validates audio file count and extensions/MIME types before parsing.
   */
  validateFiles(files: readonly File[]): void {
    if (files.length === 0) {
      throw new AudiobookExtractorError('NO_FILES', 'No audio files selected.');
    }
    if (files.length > AUDIOBOOK_MAX_TRACKS) {
      throw new AudiobookExtractorError(
        'TOO_MANY_TRACKS',
        `Too many audio tracks (max ${AUDIOBOOK_MAX_TRACKS}).`
      );
    }
    for (const file of files) {
      try {
        detectAudioFormat(file);
      } catch (error) {
        if (error instanceof AudioFormatError) {
          throw new AudiobookExtractorError('UNSUPPORTED_FORMAT', error.message);
        }
        throw error;
      }
    }
  }

  /**
   * Extracts metadata, embedded cover art, chapters, and duration for one or more DRM-free audio files.
   * Multi-track bundles are natural-sorted by filename (`01`, `02`, `10`).
   */
  async extractBundle(files: readonly File[]): Promise<AudiobookBundleExtractionResult> {
    this.validateFiles(files);

    const sortedFiles = [...files].sort((a, b) => naturalCompareFileNames(a.name, b.name));
    const tracks: StagedAudiobookTrack[] = [];

    const p = this.i18n.t().backgroundTasks.pipelines;
    const task = this.backgroundTasks.startTask({
      category: 'audiobook',
      title: p.audiobookExtractTitle,
      subtitle: formatTaskTemplate(p.audiobookTrackSubtitleTemplate, {
        current: 1,
        total: sortedFiles.length,
        file: sortedFiles[0].name,
      }),
      progress: 0,
    });

    let title: string | undefined;
    let author: string | undefined;
    let narrator: string | undefined;
    let album: string | undefined;
    let publicationYear: number | undefined;
    let coverBlob: Blob | undefined;
    let totalDurationSeconds = 0;
    let totalSizeBytes = 0;

    try {
      for (let i = 0; i < sortedFiles.length; i++) {
        const file = sortedFiles[i];
        task.update({
          subtitle: formatTaskTemplate(p.audiobookTrackSubtitleTemplate, {
            current: i + 1,
            total: sortedFiles.length,
            file: file.name,
          }),
          progress: Math.round((i / sortedFiles.length) * 100),
        });
        const format = detectAudioFormat(file);
        const mimeType = file.type.trim() || AUDIOBOOK_MIME_TYPES[format];
        const [tags, durationSeconds] = await Promise.all([
          this.parseTagsForFile(file, format),
          probeAudioDuration(file),
        ]);

        if (!title && (tags.album || tags.title)) {
          title = sortedFiles.length > 1 ? tags.album || tags.title : tags.title || tags.album;
        }
        if (!author && tags.albumArtist) author = tags.albumArtist;
        if (!narrator && tags.artist) narrator = tags.artist;
        if (!album && tags.album) album = tags.album;
        if (publicationYear === undefined && tags.publicationYear !== undefined) {
          publicationYear = tags.publicationYear;
        }
        if (!coverBlob && tags.coverBlob) coverBlob = tags.coverBlob;

        totalDurationSeconds += durationSeconds;
        totalSizeBytes += file.size;
        tracks.push({
          id: crypto.randomUUID(),
          file,
          format,
          mimeType,
          title:
            sortedFiles.length > 1
              ? cleanTrackTitleFromFileName(file.name)
              : tags.title || cleanTrackTitleFromFileName(file.name),
          durationSeconds,
          sizeBytes: file.size,
          embeddedChapters: tags.chapters,
        });
      }

      const coverDataUrl = coverBlob ? await this.optimizeCoverBlob(coverBlob) : undefined;
      const chapters = buildChaptersFromTracks(tracks);
      const hasEmbeddedChapters = tracks.length === 1 && tracks[0].embeddedChapters.length > 0;

      task.update({ title: p.audiobookExtractDoneTitle });
      task.complete({
        subtitle: formatTaskTemplate(p.audiobookSaveSummaryTemplate, {
          tracks: tracks.length,
          size: formatTaskBytes(totalSizeBytes),
        }),
      });

      return {
        tracks,
        extracted: {
          format: tracks[0].format,
          ...(title ? { title } : {}),
          ...(author ? { author } : {}),
          ...(narrator ? { narrator } : {}),
          ...(album ? { album } : {}),
          ...(publicationYear !== undefined ? { publicationYear } : {}),
          durationSeconds: Math.round(totalDurationSeconds * 100) / 100,
          ...(coverDataUrl ? { coverDataUrl } : {}),
          chapters,
          hasEmbeddedChapters,
        },
      };
    } catch (error) {
      const message =
        error instanceof Error && error.message ? error.message : p.audiobookFailedFallback;
      task.fail(message);
      if (error instanceof AudiobookExtractorError) throw error;
      throw new AudiobookExtractorError('EXTRACTION_FAILED', message);
    }
  }

  private async parseTagsForFile(file: File, format: string) {
    if (format === 'mp3') {
      const id3Buffer = await extractId3v2Buffer(file);
      return id3Buffer ? parseId3v2Tags(id3Buffer) : { chapters: [] };
    }
    if (format === 'm4b' || format === 'm4a') {
      const moovBuffer = await extractMp4MoovBuffer(file);
      if (!moovBuffer) return { chapters: [] };
      const tags = parseMp4AudioTags(moovBuffer);
      if (tags.chapters.length === 0) {
        const qtChapters = await extractQuickTimeChaptersFromBlob(file, moovBuffer);
        if (qtChapters.length > 0) {
          tags.chapters = qtChapters;
        }
      }
      return tags;
    }
    return { chapters: [] };
  }

  private async optimizeCoverBlob(blob: Blob): Promise<string | undefined> {
    try {
      const mimeType = blob.type || 'image/jpeg';
      const coverFile = new File([blob], 'audiobook-cover.jpg', { type: mimeType });
      const optimized = await this.imageOptimizer.optimize(coverFile);
      return optimized || undefined;
    } catch {
      return undefined;
    }
  }
}
