import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { UiStateService } from '@core/services/ui-state.service';
import {
  AudiobookMetadataRecord,
  AudiobookTrackRecord,
} from '@domain/books/models/audiobook.model';
import { Book } from '@domain/books/models/book.model';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { BooksService } from '@domain/books/services/books.service';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-audio-1',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 412,
    currentPage: 150,
    status: 'reading',
    coverUrl: 'https://example.com/dune.jpg',
    createdAt: '2026-12-25T10:00:00.000Z',
    updatedAt: '2026-12-25T10:00:00.000Z',
    ...overrides,
  };
}

function makeBundle(
  bookId: string,
  trackCount = 2
): { tracks: AudiobookTrackRecord[]; metadata: AudiobookMetadataRecord } {
  const tracks: AudiobookTrackRecord[] = Array.from({ length: trackCount }, (_, idx) => {
    const blob = new Blob([`audio-data-${bookId}-${idx}`], { type: 'audio/mpeg' });
    return {
      id: `${bookId}::track-${idx}`,
      bookId,
      trackIndex: idx,
      title: `Part ${idx + 1}`,
      fileName: `part-${idx + 1}.mp3`,
      mimeType: 'audio/mpeg',
      format: 'mp3',
      durationSeconds: 300,
      sizeBytes: blob.size,
      uploadedAt: '2026-12-25T10:00:00.000Z',
      blob,
    };
  });

  const metadata: AudiobookMetadataRecord = {
    bookId,
    format: 'mp3',
    narrator: 'Scott Brick',
    totalDurationSeconds: trackCount * 300,
    totalSizeBytes: tracks.reduce((sum, t) => sum + t.sizeBytes, 0),
    trackCount,
    tracks: tracks.map(({ blob: _blob, ...info }) => info),
    chapters: tracks.map((t, idx) => ({
      id: `${bookId}::ch-${idx}`,
      title: t.title,
      startSeconds: idx * 300,
      endSeconds: (idx + 1) * 300,
      trackIndex: idx,
    })),
    positionSeconds: 0,
    bookmarks: [],
    uploadedAt: '2026-12-25T10:00:00.000Z',
    updatedAt: '2026-12-25T10:00:00.000Z',
  };

  return { tracks, metadata };
}

describe('AudiobookStorageService', () => {
  let storage: StorageAdapterService;
  let booksService: BooksService;
  let audiobookStorage: AudiobookStorageService;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    storage = TestBed.inject(StorageAdapterService);
    booksService = TestBed.inject(BooksService);
    audiobookStorage = TestBed.inject(AudiobookStorageService);
    await booksService.clearAll();
    await audiobookStorage.clearAll();
  });

  afterEach(async () => {
    await booksService.clearAll();
    await audiobookStorage.clearAll();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('hydrates only lightweight audiobookMetadata at startup without reading binary blobs', async () => {
    const metaSpy = vi.spyOn(storage, 'listAudiobookMetadata');
    const tracksSpy = vi.spyOn(storage, 'getAudiobookTracksByBookId');
    const blobSpy = vi.spyOn(storage, 'getAudiobookTrackBlob');

    await audiobookStorage.rehydrateFromStorage();

    expect(metaSpy).toHaveBeenCalled();
    expect(tracksSpy).not.toHaveBeenCalled();
    expect(blobSpy).not.toHaveBeenCalled();
  });

  it('saves multi-track bundles, tracks reactive totals, updates metadata, and deletes cleanly', async () => {
    const b1 = makeBundle('book-1', 2);
    const b2 = makeBundle('book-2', 1);

    await audiobookStorage.saveBundle(b1.tracks, b1.metadata);
    await audiobookStorage.saveBundle(b2.tracks, b2.metadata);

    expect(audiobookStorage.hasAudiobook('book-1')).toBe(true);
    expect(audiobookStorage.fileCount()).toBe(2);
    expect(audiobookStorage.totalTrackCount()).toBe(3);
    expect(audiobookStorage.totalBytes()).toBe(
      b1.metadata.totalSizeBytes + b2.metadata.totalSizeBytes
    );

    const loadedTracks = await audiobookStorage.getTracks('book-1');
    expect(loadedTracks.map((t) => t.id)).toEqual(['book-1::track-0', 'book-1::track-1']);

    await audiobookStorage.updateMetadata({ ...b1.metadata, positionSeconds: 120 });
    expect(audiobookStorage.getMetadata('book-1')?.positionSeconds).toBe(120);

    await audiobookStorage.deleteAudiobook('book-1');
    expect(audiobookStorage.hasAudiobook('book-1')).toBe(false);
    expect(audiobookStorage.fileCount()).toBe(1);
    expect(audiobookStorage.totalTrackCount()).toBe(1);
    expect(audiobookStorage.totalBytes()).toBe(b2.metadata.totalSizeBytes);
  });

  it('cascade-deletes audiobook tracks & metadata on BooksService.remove and restores on Undo', async () => {
    const bundle = makeBundle('book-undo', 2);
    const book = makeBook({
      id: 'book-undo',
      audiobook: {
        format: bundle.metadata.format,
        totalDurationSeconds: bundle.metadata.totalDurationSeconds,
        totalSizeBytes: bundle.metadata.totalSizeBytes,
        trackCount: bundle.metadata.trackCount,
        uploadedAt: bundle.metadata.uploadedAt,
      },
    });
    const uiState = TestBed.inject(UiStateService);

    await booksService.add(book);
    await audiobookStorage.saveBundle(bundle.tracks, bundle.metadata);
    expect(audiobookStorage.hasAudiobook('book-undo')).toBe(true);

    await booksService.remove('book-undo');
    expect(audiobookStorage.hasAudiobook('book-undo')).toBe(false);
    expect(await storage.getAudiobookTracksByBookId('book-undo')).toEqual([]);

    uiState.triggerToastAction();
    await new Promise((resolve) => setTimeout(resolve, 60));

    expect(await booksService.getById('book-undo')).toBeDefined();
    expect(audiobookStorage.hasAudiobook('book-undo')).toBe(true);
    expect((await audiobookStorage.getTracks('book-undo')).map((t) => t.id)).toEqual([
      'book-undo::track-0',
      'book-undo::track-1',
    ]);
  });

  it('detaches audio files while preserving book metadata, physical pages, and cover', async () => {
    const bundle = makeBundle('book-detach', 1);
    const book = makeBook({
      id: 'book-detach',
      totalPages: 412,
      currentPage: 150,
      coverUrl: 'https://example.com/dune.jpg',
      audiobook: {
        format: bundle.metadata.format,
        totalDurationSeconds: bundle.metadata.totalDurationSeconds,
        totalSizeBytes: bundle.metadata.totalSizeBytes,
        trackCount: bundle.metadata.trackCount,
        uploadedAt: bundle.metadata.uploadedAt,
      },
    });

    await booksService.add(book);
    await audiobookStorage.saveBundle(bundle.tracks, bundle.metadata);

    await audiobookStorage.detachFromBook('book-detach');

    expect(audiobookStorage.hasAudiobook('book-detach')).toBe(false);
    expect(await storage.getAudiobookTracksByBookId('book-detach')).toEqual([]);

    const updated = await booksService.getById('book-detach');
    expect(updated?.audiobook).toBeUndefined();
    expect(updated?.totalPages).toBe(412);
    expect(updated?.currentPage).toBe(150);
    expect(updated?.coverUrl).toBe('https://example.com/dune.jpg');
  });

  it('cleans up orphan audiobooks and clears everything on BooksService.clearAll()', async () => {
    const valid = makeBundle('valid-book', 1);
    const orphan = makeBundle('orphan-book', 1);
    await audiobookStorage.saveBundle(valid.tracks, valid.metadata);
    await audiobookStorage.saveBundle(orphan.tracks, orphan.metadata);

    const removed = await audiobookStorage.cleanupOrphans(new Set(['valid-book']));
    expect(removed).toBe(1);
    expect(audiobookStorage.hasAudiobook('valid-book')).toBe(true);
    expect(audiobookStorage.hasAudiobook('orphan-book')).toBe(false);

    await booksService.clearAll();
    expect(audiobookStorage.fileCount()).toBe(0);
    expect(await storage.listAudiobookMetadata()).toEqual([]);
  });

  it('tracks an audiobook background task on saveBundle unless suppressed', async () => {
    const backgroundTasks = TestBed.inject(BackgroundTaskService);
    const suppressed = makeBundle('suppressed-book', 1);
    await audiobookStorage.saveBundle(suppressed.tracks, suppressed.metadata, {
      suppressBackgroundTask: true,
    });
    expect(backgroundTasks.tasks()).toHaveLength(0);

    const normal = makeBundle('tracked-book', 2);
    await audiobookStorage.saveBundle(normal.tracks, normal.metadata);
    expect(backgroundTasks.tasks()).toHaveLength(1);
    expect(backgroundTasks.tasks()[0].category).toBe('audiobook');
    expect(backgroundTasks.tasks()[0].status).toBe('completed');
    expect(backgroundTasks.tasks()[0].subtitle).toContain('2');
  });
});
