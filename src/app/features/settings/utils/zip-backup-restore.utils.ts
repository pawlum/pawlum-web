import {
  AudiobookMetadataRecord,
  AudiobookTrackInfo,
  AudiobookTrackRecord,
} from '@domain/books/models/audiobook.model';
import { EbookFileInfo, EbookFileRecord } from '@domain/books/models/ebook.model';
import {
  ImportConflictMode,
  StagedZipAudiobookTrack,
  StagedZipEbook,
} from '../models/data-portability.model';

export async function restoreStagedZipEbooks(
  stagedEbooks: readonly StagedZipEbook[],
  mode: ImportConflictMode,
  idRemap: ReadonlyMap<string, string>,
  storage: {
    clearAll: () => Promise<void>;
    ensureInitialized: () => Promise<void>;
    hasFile: (bookId: string) => boolean;
    saveManyFiles?: (records: EbookFileRecord[]) => Promise<unknown>;
    saveFile: (record: EbookFileRecord) => Promise<unknown>;
    deleteManyFiles?: (bookIds: string[]) => Promise<void>;
    getFile?: (bookId: string) => Promise<EbookFileRecord | null>;
    ebookIndex?: () => Map<string, EbookFileInfo>;
  }
): Promise<number> {
  await storage.ensureInitialized();

  if (stagedEbooks.length === 0) {
    if (mode === 'overwrite') {
      await storage.clearAll();
    }
    return 0;
  }

  const recordsToSave: EbookFileRecord[] = [];
  const targetIds = new Set<string>();

  for (const item of stagedEbooks) {
    const targetBookId = mode === 'merge' ? (idRemap.get(item.bookId) ?? item.bookId) : item.bookId;
    if (mode === 'merge' && storage.hasFile(targetBookId)) {
      continue;
    }

    targetIds.add(targetBookId);
    const bufferCopy = new Uint8Array(item.bytes);
    recordsToSave.push({
      bookId: targetBookId,
      fileName: item.fileName,
      mimeType: item.mimeType,
      format: item.format,
      sizeBytes: item.bytes.byteLength,
      uploadedAt: item.uploadedAt,
      blob: new Blob([bufferCopy], { type: item.mimeType }),
    });
  }

  // Backup colliding existing binaries before overwrite so a quota failure rolls back cleanly
  const previousOverwritten: EbookFileRecord[] = [];
  const obsoleteIds: string[] = [];
  if (mode === 'overwrite' && storage.ebookIndex) {
    for (const existingId of storage.ebookIndex().keys()) {
      if (targetIds.has(existingId)) {
        if (storage.getFile) {
          const existing = await storage.getFile(existingId);
          if (existing) {
            previousOverwritten.push(existing);
          }
        }
      } else {
        obsoleteIds.push(existingId);
      }
    }
  }

  try {
    if (recordsToSave.length > 0) {
      if (storage.saveManyFiles) {
        await storage.saveManyFiles(recordsToSave);
      } else {
        for (const record of recordsToSave) {
          await storage.saveFile(record);
        }
      }
    }
  } catch (error) {
    if (previousOverwritten.length > 0) {
      try {
        if (storage.saveManyFiles) {
          await storage.saveManyFiles(previousOverwritten);
        } else {
          for (const prev of previousOverwritten) {
            await storage.saveFile(prev);
          }
        }
      } catch {
        // Best-effort rollback of overwritten binaries
      }
    }
    throw error;
  }

  if (mode === 'overwrite' && obsoleteIds.length > 0 && storage.deleteManyFiles) {
    await storage.deleteManyFiles(obsoleteIds);
  }

  return recordsToSave.length;
}

export interface AudiobookRestoreStorageAdapter {
  ensureInitialized: () => Promise<void>;
  clearAll: () => Promise<void>;
  hasAudiobook: (bookId: string) => boolean;
  getMetadata: (bookId: string) => AudiobookMetadataRecord | undefined;
  saveBundle: (
    tracks: AudiobookTrackRecord[],
    metadata: AudiobookMetadataRecord,
    options?: { suppressBackgroundTask?: boolean }
  ) => Promise<unknown>;
  updateMetadata: (metadata: AudiobookMetadataRecord) => Promise<unknown>;
}

function buildSynthesizedAudiobookMetadata(
  bookId: string,
  tracks: readonly AudiobookTrackRecord[]
): AudiobookMetadataRecord {
  const sorted = [...tracks].sort((a, b) => a.trackIndex - b.trackIndex);
  const trackInfos: AudiobookTrackInfo[] = sorted.map(({ blob: _blob, ...info }) => info);
  const totalDurationSeconds = trackInfos.reduce((sum, item) => sum + item.durationSeconds, 0);
  const totalSizeBytes = trackInfos.reduce((sum, item) => sum + item.sizeBytes, 0);
  const uploadedAt = trackInfos[0]?.uploadedAt ?? new Date().toISOString();
  return {
    bookId,
    format: trackInfos[0]?.format ?? 'mp3',
    totalDurationSeconds,
    totalSizeBytes,
    trackCount: trackInfos.length,
    tracks: trackInfos,
    chapters: [],
    positionSeconds: 0,
    bookmarks: [],
    uploadedAt,
    updatedAt: uploadedAt,
  };
}

export async function restoreStagedZipAudiobooks(
  stagedTracks: readonly StagedZipAudiobookTrack[],
  validAudiobookMetadata: readonly AudiobookMetadataRecord[],
  validBookIds: ReadonlySet<string>,
  mode: ImportConflictMode,
  idRemap: ReadonlyMap<string, string>,
  storage: AudiobookRestoreStorageAdapter
): Promise<{ metadataImported: number; tracksImported: number }> {
  await storage.ensureInitialized();

  const tracksByBook = new Map<string, AudiobookTrackRecord[]>();
  for (const item of stagedTracks) {
    const targetBookId = mode === 'merge' ? (idRemap.get(item.bookId) ?? item.bookId) : item.bookId;
    if (!validBookIds.has(targetBookId)) continue;
    const bufferCopy = new Uint8Array(item.bytes);
    const track: AudiobookTrackRecord = {
      id: targetBookId === item.bookId ? item.trackId : `${targetBookId}-track-${item.trackIndex}`,
      bookId: targetBookId,
      trackIndex: item.trackIndex,
      title: item.title,
      fileName: item.fileName,
      mimeType: item.mimeType,
      format: item.format,
      durationSeconds: item.durationSeconds,
      sizeBytes: item.bytes.byteLength,
      uploadedAt: item.uploadedAt,
      blob: new Blob([bufferCopy], { type: item.mimeType }),
    };
    const bucket = tracksByBook.get(targetBookId) ?? [];
    bucket.push(track);
    tracksByBook.set(targetBookId, bucket);
  }

  const metaByBook = new Map<string, AudiobookMetadataRecord>();
  for (const meta of validAudiobookMetadata) {
    const targetBookId = mode === 'merge' ? (idRemap.get(meta.bookId) ?? meta.bookId) : meta.bookId;
    if (!validBookIds.has(targetBookId)) continue;
    const remappedMeta: AudiobookMetadataRecord =
      targetBookId === meta.bookId
        ? meta
        : {
            ...meta,
            bookId: targetBookId,
            tracks: meta.tracks.map((track) => ({
              ...track,
              id: `${targetBookId}-track-${track.trackIndex}`,
              bookId: targetBookId,
            })),
          };
    metaByBook.set(targetBookId, remappedMeta);
  }

  if (mode === 'overwrite') {
    await storage.clearAll();
  }

  const targetBookIds = new Set<string>([...metaByBook.keys(), ...tracksByBook.keys()]);
  let metadataImported = 0;
  let tracksImported = 0;

  for (const bookId of targetBookIds) {
    if (mode === 'merge' && storage.hasAudiobook(bookId)) {
      continue;
    }
    const tracks = (tracksByBook.get(bookId) ?? []).sort((a, b) => a.trackIndex - b.trackIndex);
    const meta = metaByBook.get(bookId);

    if (tracks.length > 0) {
      const nextMeta: AudiobookMetadataRecord = meta
        ? {
            ...meta,
            trackCount: tracks.length,
            totalSizeBytes: tracks.reduce((sum, item) => sum + item.sizeBytes, 0),
          }
        : buildSynthesizedAudiobookMetadata(bookId, tracks);
      await storage.saveBundle(tracks, nextMeta, { suppressBackgroundTask: true });
      metadataImported += 1;
      tracksImported += tracks.length;
    } else if (meta) {
      await storage.updateMetadata(meta);
      metadataImported += 1;
    }
  }

  return { metadataImported, tracksImported };
}
