import { describe, expect, it, vi } from 'vitest';
import { Book } from '../models/book.model';
import {
  BooksCascadeDeps,
  removeSingleBookCascade,
  restoreSingleBookCascade,
} from './books-cascade.utils';

describe('single book cascade', () => {
  it('removes all dependents and restores a snapshot', async () => {
    const storage = { remove: vi.fn(), set: vi.fn().mockResolvedValue(true) };
    const coverBlob = { deleteCover: vi.fn(), saveCoverBlob: vi.fn() };
    const coverColor = { evictBook: vi.fn() };
    const ebook = { deleteFile: vi.fn(), saveFile: vi.fn() };
    const audio = { deleteAudiobook: vi.fn(), saveBundle: vi.fn() };
    const logs = { removeByBookId: vi.fn(), restoreMany: vi.fn() };
    const annotations = { deleteByBookId: vi.fn(), restoreMany: vi.fn() };
    const deps = {
      storeName: 'books',
      storage,
      coverBlob,
      coverColor,
      getEbookStorage: () => ebook,
      getAudiobookStorage: async () => audio,
      getReadingLogService: () => logs,
      getAnnotationsService: () => annotations,
    } as unknown as BooksCascadeDeps;
    const book: Book = {
      id: 'b',
      title: 'Book',
      author: 'Author',
      totalPages: 1,
      currentPage: 0,
      status: 'pending',
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    };
    await removeSingleBookCascade('b', deps);
    expect(storage.remove).toHaveBeenCalledWith('books', 'b');
    for (const fn of [
      coverBlob.deleteCover,
      coverColor.evictBook,
      ebook.deleteFile,
      audio.deleteAudiobook,
      logs.removeByBookId,
      annotations.deleteByBookId,
    ])
      expect(fn).toHaveBeenCalledWith('b');
    const blob = new Blob(['cover']);
    const ebookFile = {
      bookId: 'b',
      fileName: 'book.epub',
      format: 'epub' as const,
      mimeType: 'application/epub+zip',
      sizeBytes: 1,
      uploadedAt: '2025-01-01',
      blob,
    };
    const restoredLogs = [
      { id: 'log', bookId: 'b', date: '2025-01-01', pagesRead: 1, createdAt: '2025-01-01' },
    ];
    const restoredAnnotations = [
      {
        id: 'note',
        bookId: 'b',
        type: 'note' as const,
        content: 'Note',
        createdAt: '2025-01-01',
        updatedAt: '2025-01-01',
      },
    ];
    const audioSnapshot = { tracks: [], metadata: { bookId: 'b' } } as unknown as NonNullable<
      Parameters<typeof restoreSingleBookCascade>[6]
    >;
    expect(
      await restoreSingleBookCascade(
        book,
        restoredLogs,
        restoredAnnotations,
        blob,
        ebookFile,
        deps,
        audioSnapshot
      )
    ).toBe(true);
    expect(coverBlob.saveCoverBlob).toHaveBeenCalledWith('b', blob);
    expect(ebook.saveFile).toHaveBeenCalledWith(ebookFile);
    expect(audio.saveBundle).toHaveBeenCalledWith(audioSnapshot.tracks, audioSnapshot.metadata, {
      suppressBackgroundTask: true,
    });
    expect(logs.restoreMany).toHaveBeenCalledWith(restoredLogs);
    expect(annotations.restoreMany).toHaveBeenCalledWith(restoredAnnotations);
    expect(storage.set).toHaveBeenCalledWith('books', book);
    storage.set.mockResolvedValue(false);
    expect(await restoreSingleBookCascade(book, [], [], null, null, deps)).toBe(false);
  });
});
