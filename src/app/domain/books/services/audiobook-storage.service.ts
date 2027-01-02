import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { TabSyncService } from '@core/services/tab-sync.service';
import { formatTaskBytes, formatTaskTemplate } from '@core/utils/background-task-format.utils';
import {
  AudiobookMetadataRecord,
  AudiobookTrackRecord,
} from '@domain/books/models/audiobook.model';
import { parseStoredAudiobookMetadata } from '@domain/books/schemas/audiobook.schema';
import { BooksService } from '@domain/books/services/books.service';

@Injectable({
  providedIn: 'root',
})
export class AudiobookStorageService {
  private readonly storage = inject(StorageAdapterService);
  private readonly booksService = inject(BooksService);
  private readonly tabSync = inject(TabSyncService);
  private readonly backgroundTasks = inject(BackgroundTaskService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private initPromise: Promise<void> | null = null;

  readonly audiobookIndex = signal<Map<string, AudiobookMetadataRecord>>(new Map());

  readonly totalBytes = computed(() => {
    let sum = 0;
    for (const meta of this.audiobookIndex().values()) {
      sum += meta.totalSizeBytes;
    }
    return sum;
  });

  readonly fileCount = computed(() => this.audiobookIndex().size);

  readonly totalTrackCount = computed(() => {
    let sum = 0;
    for (const meta of this.audiobookIndex().values()) {
      sum += meta.trackCount;
    }
    return sum;
  });

  constructor() {
    void this.ensureInitialized();
    this.tabSync.onRemoteChange(['audiobooks', 'factoryReset'], () => this.rehydrateFromStorage(), {
      destroyRef: this.destroyRef,
    });
  }

  /**
   * Hydrates only lightweight `audiobookMetadata` records; never calls `getAll()` on binary blobs.
   */
  ensureInitialized(): Promise<void> {
    if (typeof this.storage.listAudiobookMetadata !== 'function') {
      this.initPromise ??= Promise.resolve();
      return this.initPromise;
    }
    this.initPromise ??= this.loadMetadataIndex();
    return this.initPromise;
  }

  async rehydrateFromStorage(): Promise<void> {
    await this.ensureInitialized();
    if (typeof this.storage.listAudiobookMetadata !== 'function') {
      return;
    }
    await this.loadMetadataIndex();
  }

  private async loadMetadataIndex(): Promise<void> {
    try {
      const raw = await this.storage.listAudiobookMetadata();
      const valid = parseStoredAudiobookMetadata(raw);
      this.audiobookIndex.set(new Map(valid.map((item) => [item.bookId, item])));
    } catch (error: unknown) {
      console.error('[AudiobookStorageService] Failed to load audiobook metadata index:', error);
      this.audiobookIndex.set(new Map());
    }
  }

  hasAudiobook(bookId: string): boolean {
    return this.audiobookIndex().has(bookId);
  }

  getMetadata(bookId: string): AudiobookMetadataRecord | undefined {
    return this.audiobookIndex().get(bookId);
  }

  async getTracks(bookId: string): Promise<AudiobookTrackRecord[]> {
    await this.ensureInitialized();
    return this.storage.getAudiobookTracksByBookId(bookId);
  }

  async getTrackBlob(trackId: string): Promise<AudiobookTrackRecord | null> {
    await this.ensureInitialized();
    return this.storage.getAudiobookTrackBlob(trackId);
  }

  async saveBundle(
    tracks: AudiobookTrackRecord[],
    metadata: AudiobookMetadataRecord,
    options?: { suppressBackgroundTask?: boolean }
  ): Promise<AudiobookMetadataRecord> {
    const p = this.i18n.t().backgroundTasks.pipelines;
    const summary = formatTaskTemplate(p.audiobookSaveSummaryTemplate, {
      tracks: tracks.length,
      size: formatTaskBytes(metadata.totalSizeBytes),
    });
    const task = options?.suppressBackgroundTask
      ? null
      : this.backgroundTasks.startTask({
          category: 'audiobook',
          title: p.audiobookSaveTitle,
          subtitle: summary,
          progress: null,
        });

    try {
      await this.ensureInitialized();
      await this.storage.putAudiobookBundle(tracks, metadata);
      this.audiobookIndex.update((current) => {
        const next = new Map(current);
        next.set(metadata.bookId, metadata);
        return next;
      });
      this.tabSync.notify('audiobooks');
      task?.update({ title: p.audiobookSaveDoneTitle });
      task?.complete({ subtitle: summary });
      return metadata;
    } catch (error: unknown) {
      const message =
        error instanceof Error && error.message ? error.message : p.audiobookFailedFallback;
      task?.fail(message);
      throw error;
    }
  }

  async updateMetadata(metadata: AudiobookMetadataRecord): Promise<AudiobookMetadataRecord> {
    await this.ensureInitialized();
    await this.storage.putAudiobookMetadata(metadata);
    this.audiobookIndex.update((current) => {
      const next = new Map(current);
      next.set(metadata.bookId, metadata);
      return next;
    });
    this.tabSync.notify('audiobooks');
    return metadata;
  }

  async deleteAudiobook(bookId: string): Promise<void> {
    await this.deleteManyAudiobooks([bookId]);
  }

  async deleteManyAudiobooks(bookIds: string[]): Promise<void> {
    await this.ensureInitialized();
    if (bookIds.length === 0) {
      return;
    }
    if (typeof this.storage.deleteManyAudiobooks === 'function') {
      await this.storage.deleteManyAudiobooks(bookIds);
    }
    let changed = false;
    this.audiobookIndex.update((current) => {
      const next = new Map(current);
      for (const bookId of bookIds) {
        if (next.delete(bookId)) {
          changed = true;
        }
      }
      return changed ? next : current;
    });
    if (changed) {
      this.tabSync.notify('audiobooks');
    }
  }

  async clearAll(): Promise<void> {
    await this.ensureInitialized();
    if (typeof this.storage.clearAudiobooks === 'function') {
      await this.storage.clearAudiobooks();
    }
    this.audiobookIndex.set(new Map());
    this.tabSync.notify('audiobooks');
  }

  /**
   * Removes stored audio blobs and metadata for `bookId` and clears `book.audiobook`
   * while preserving book metadata, cover, physical pages, and ReadingLog history.
   */
  async detachFromBook(bookId: string): Promise<void> {
    await this.deleteAudiobook(bookId);
    const book = await this.booksService.getById(bookId);
    if (!book || !book.audiobook) {
      return;
    }
    const { audiobook: _removed, ...rest } = book;
    await this.booksService.update(bookId, {
      ...rest,
      updatedAt: new Date().toISOString(),
    });
  }

  /**
   * Deletes any audiobook metadata/track records whose `bookId` is missing from `validBookIds`.
   */
  async cleanupOrphans(validBookIds: Set<string>): Promise<number> {
    await this.ensureInitialized();
    const orphanIds: string[] = [];
    for (const bookId of this.audiobookIndex().keys()) {
      if (!validBookIds.has(bookId)) {
        orphanIds.push(bookId);
      }
    }
    if (orphanIds.length > 0) {
      await this.deleteManyAudiobooks(orphanIds);
    }
    return orphanIds.length;
  }

  async snapshotBook(
    bookId: string
  ): Promise<{ tracks: AudiobookTrackRecord[]; metadata: AudiobookMetadataRecord } | null> {
    await this.ensureInitialized();
    const metadata = this.getMetadata(bookId);
    if (!metadata) return null;
    const tracks = await this.getTracks(bookId);
    return { tracks, metadata };
  }

  async snapshotBooks(
    bookIds: readonly string[]
  ): Promise<Map<string, { tracks: AudiobookTrackRecord[]; metadata: AudiobookMetadataRecord }>> {
    await this.ensureInitialized();
    const result = new Map<
      string,
      { tracks: AudiobookTrackRecord[]; metadata: AudiobookMetadataRecord }
    >();
    const items = await Promise.all(
      bookIds.map(async (id) => ({ id, snap: await this.snapshotBook(id) }))
    );
    for (const item of items) {
      if (item.snap) result.set(item.id, item.snap);
    }
    return result;
  }

  async restoreSnapshots(
    snapshots: ReadonlyMap<
      string,
      { tracks: AudiobookTrackRecord[]; metadata: AudiobookMetadataRecord }
    >
  ): Promise<void> {
    if (snapshots.size === 0) return;
    await Promise.all(
      Array.from(snapshots.values()).map((snap) =>
        this.saveBundle(snap.tracks, snap.metadata, { suppressBackgroundTask: true })
      )
    );
  }
}
