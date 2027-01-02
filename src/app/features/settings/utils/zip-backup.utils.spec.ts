import { describe, expect, it, vi } from 'vitest';
import {
  AudiobookMetadataRecord,
  AudiobookTrackRecord,
} from '@domain/books/models/audiobook.model';
import { Book } from '@domain/books/models/book.model';
import { EBOOK_MIME_TYPES, EbookFormat } from '@domain/books/models/ebook.model';
import { BookstackBackupEnvelope } from '../models/data-portability.model';
import { createZipArchive, readZipArchive } from './zip-archive.utils';
import {
  analyzeZipBackupArchive,
  buildZipBackupArchive,
  extractZipAudiobooks,
  restoreStagedZipAudiobooks,
  ZIP_INTEGRITY_MANIFEST_PATH,
} from './zip-backup.utils';

function makeBook(id = 'book-1'): Book {
  const now = '2026-01-01T00:00:00.000Z';
  return {
    id,
    title: 'Dune',
    author: 'Frank Herbert',
    status: 'completed',
    totalPages: 412,
    currentPage: 412,
    rating: 5,
    createdAt: now,
    updatedAt: now,
  };
}

function makeEnvelope(books: Book[] = [makeBook()]): BookstackBackupEnvelope {
  return {
    schemaVersion: 1,
    app: 'BookStack',
    exportedAt: '2026-01-01T00:00:00.000Z',
    books,
    readingLogs: [],
    seriesMetadata: [],
    readingGoals: null,
  };
}

describe('zip-backup SHA-256 integrity manifest', () => {
  it('embeds integrity.json during export and marks unmodified archive as verified on preview', async () => {
    const zipBytes = await buildZipBackupArchive(makeEnvelope(), 'id,title\nbook-1,Dune\n');
    const entries = await readZipArchive(zipBytes);

    expect(entries.has(ZIP_INTEGRITY_MANIFEST_PATH)).toBe(true);

    const preview = await analyzeZipBackupArchive('backup.zip', zipBytes, []);
    expect(preview.integrityStatus).toBe('verified');
    expect(preview.integrityMismatchPaths).toEqual([]);
    expect(preview.validBooks).toHaveLength(1);
  });

  it('preserves backward compatibility for legacy .ZIP archives without integrity.json', async () => {
    const legacyZip = await createZipArchive([
      { path: 'backup.json', data: JSON.stringify(makeEnvelope(), null, 2) },
      { path: 'catalog.csv', data: 'id,title\nbook-1,Dune\n' },
    ]);

    const preview = await analyzeZipBackupArchive('legacy-backup.zip', legacyZip, []);
    expect(preview.integrityStatus).toBe('legacy');
    expect(preview.integrityMismatchPaths).toEqual([]);
    expect(preview.validBooks).toHaveLength(1);
  });

  it('flags tampered entries when backup.json or binary entries diverge from integrity.json', async () => {
    const zipBytes = await buildZipBackupArchive(makeEnvelope(), 'id,title\nbook-1,Dune\n');
    const entries = await readZipArchive(zipBytes);
    const tamperedEnvelope = makeEnvelope([
      {
        ...makeBook('book-1'),
        title: 'Tampered Title',
      },
    ]);

    const tamperedZip = await createZipArchive([
      { path: 'backup.json', data: JSON.stringify(tamperedEnvelope, null, 2) },
      { path: 'catalog.csv', data: entries.get('catalog.csv')! },
      { path: ZIP_INTEGRITY_MANIFEST_PATH, data: entries.get(ZIP_INTEGRITY_MANIFEST_PATH)! },
    ]);

    const preview = await analyzeZipBackupArchive('tampered.zip', tamperedZip, []);
    expect(preview.integrityStatus).toBe('corrupted');
    expect(preview.integrityMismatchPaths).toContain('backup.json');
  });
});

describe('zip-backup audiobook metadata and opt-in binary portability', () => {
  function makeAudiobookFixtures(bookId = 'book-1'): {
    metadata: AudiobookMetadataRecord;
    track: AudiobookTrackRecord;
  } {
    const now = '2026-12-25T10:00:00.000Z';
    const bytes = new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4]);
    const track: AudiobookTrackRecord = {
      id: `${bookId}-track-0`,
      bookId,
      trackIndex: 0,
      title: 'Chapter 1',
      fileName: 'ch1.wav',
      mimeType: 'audio/wav',
      format: 'wav',
      durationSeconds: 120,
      sizeBytes: bytes.byteLength,
      uploadedAt: now,
      blob: new Blob([bytes], { type: 'audio/wav' }),
    };
    const { blob: _blob, ...trackInfo } = track;
    const metadata: AudiobookMetadataRecord = {
      bookId,
      format: 'wav',
      narrator: 'Scott Brick',
      totalDurationSeconds: 120,
      totalSizeBytes: bytes.byteLength,
      trackCount: 1,
      tracks: [trackInfo],
      chapters: [
        { id: 'ch-1', title: 'Chapter 1', startSeconds: 0, endSeconds: 120, trackIndex: 0 },
      ],
      positionSeconds: 42,
      playbackRate: 1.5,
      bookmarks: [
        { id: 'bm-1', positionSeconds: 42, trackIndex: 0, label: 'Quote', createdAt: now },
      ],
      uploadedAt: now,
      updatedAt: now,
    };
    return { metadata, track };
  }

  it('always keeps lightweight audiobookMetadata in backup.json while excluding audio binaries by default', async () => {
    const { metadata } = makeAudiobookFixtures('book-1');
    const envelope: BookstackBackupEnvelope = {
      ...makeEnvelope(),
      audiobookMetadata: [metadata],
    };

    const zipBytes = await buildZipBackupArchive(envelope, 'id,title\nbook-1,Dune\n');
    const entries = await readZipArchive(zipBytes);
    expect(Array.from(entries.keys()).some((k) => k.startsWith('audiobooks/'))).toBe(false);

    const preview = await analyzeZipBackupArchive('light-audio.zip', zipBytes, []);
    expect(preview.integrityStatus).toBe('verified');
    expect(preview.validAudiobookMetadata).toHaveLength(1);
    expect(preview.validAudiobookMetadata?.[0].positionSeconds).toBe(42);
    expect(preview.validAudiobookMetadata?.[0].bookmarks).toHaveLength(1);
    expect(preview.audiobookFilesCount).toBe(0);
  });

  it('packs opt-in audiobook binaries with SHA-256 verification and flags tampered audio files', async () => {
    const { metadata, track } = makeAudiobookFixtures('book-1');
    const envelope: BookstackBackupEnvelope = {
      ...makeEnvelope(),
      audiobookMetadata: [metadata],
    };

    const zipBytes = await buildZipBackupArchive(
      envelope,
      'id,title\nbook-1,Dune\n',
      undefined,
      undefined,
      createZipArchive,
      {
        ensureInitialized: async () => undefined,
        metadatas: () => [metadata],
        getTracks: async () => [track],
      }
    );

    const entries = await readZipArchive(zipBytes);
    expect(entries.has('audiobooks/book-1/0.wav')).toBe(true);

    const preview = await analyzeZipBackupArchive('with-audio.zip', zipBytes, []);
    expect(preview.integrityStatus).toBe('verified');
    expect(preview.audiobookFilesCount).toBe(1);
    expect(preview.audiobookTotalBytes).toBe(8);
    expect(preview.stagedAudiobooks?.[0].format).toBe('wav');

    const tamperedZip = await createZipArchive([
      { path: 'backup.json', data: entries.get('backup.json')! },
      { path: 'catalog.csv', data: entries.get('catalog.csv')! },
      { path: 'audiobooks/book-1/0.wav', data: new Uint8Array([0, 0, 0, 0, 9, 9, 9, 9]) },
      { path: ZIP_INTEGRITY_MANIFEST_PATH, data: entries.get(ZIP_INTEGRITY_MANIFEST_PATH)! },
    ]);
    const tamperedPreview = await analyzeZipBackupArchive('tampered-audio.zip', tamperedZip, []);
    expect(tamperedPreview.integrityStatus).toBe('corrupted');
    expect(tamperedPreview.integrityMismatchPaths).toContain('audiobooks/book-1/0.wav');
  });

  it('blocks path traversal and filters disallowed MIME types in extractZipAudiobooks', () => {
    const entries = new Map<string, Uint8Array>([
      ['audiobooks/book-1/0.mp3', new Uint8Array([1, 2, 3])],
    ]);
    expect(() =>
      extractZipAudiobooks(
        entries,
        [
          {
            bookId: 'book-1',
            trackId: 't-1',
            trackIndex: 0,
            path: '../evil/0.mp3',
            title: 'Bad',
            fileName: '0.mp3',
            mimeType: 'audio/mpeg',
            format: 'mp3',
            durationSeconds: 10,
            sizeBytes: 3,
            uploadedAt: '2026-12-25T10:00:00.000Z',
          },
        ],
        []
      )
    ).toThrow(/path traversal/i);

    const filtered = extractZipAudiobooks(
      new Map<string, Uint8Array>([['custom/payload.bin', new Uint8Array([1, 2, 3])]]),
      [
        {
          bookId: 'book-1',
          trackId: 't-1',
          trackIndex: 0,
          path: 'custom/payload.bin',
          title: 'Bad Mime',
          fileName: 'payload.bin',
          mimeType: 'application/x-msdownload',
          format: 'mp3',
          durationSeconds: 10,
          sizeBytes: 3,
          uploadedAt: '2026-12-25T10:00:00.000Z',
        },
      ],
      []
    );
    expect(filtered).toHaveLength(0);
  });

  it('restores staged audiobooks in merge (with remap) and metadata-only overwrite modes', async () => {
    const { metadata, track } = makeAudiobookFixtures('incoming-book');
    const storage = {
      ensureInitialized: vi.fn().mockResolvedValue(undefined),
      clearAll: vi.fn().mockResolvedValue(undefined),
      hasAudiobook: vi.fn().mockReturnValue(false),
      getMetadata: vi.fn().mockReturnValue(undefined),
      saveBundle: vi.fn().mockResolvedValue(undefined),
      updateMetadata: vi.fn().mockResolvedValue(undefined),
    };

    const mergeResult = await restoreStagedZipAudiobooks(
      [
        {
          bookId: track.bookId,
          trackId: track.id,
          trackIndex: 0,
          title: track.title,
          fileName: track.fileName,
          mimeType: track.mimeType,
          format: track.format,
          durationSeconds: track.durationSeconds,
          sizeBytes: track.sizeBytes,
          uploadedAt: track.uploadedAt,
          bytes: new Uint8Array([1, 2, 3, 4]),
        },
      ],
      [metadata],
      new Set(['remapped-book']),
      'merge',
      new Map([['incoming-book', 'remapped-book']]),
      storage
    );
    expect(mergeResult).toEqual({ metadataImported: 1, tracksImported: 1 });
    expect(storage.saveBundle).toHaveBeenCalledTimes(1);
    expect(storage.saveBundle.mock.calls[0][1].bookId).toBe('remapped-book');

    storage.saveBundle.mockClear();
    const overwriteMetaOnly = await restoreStagedZipAudiobooks(
      [],
      [metadata],
      new Set(['incoming-book']),
      'overwrite',
      new Map(),
      storage
    );
    expect(storage.clearAll).toHaveBeenCalledTimes(1);
    expect(storage.updateMetadata).toHaveBeenCalledWith(metadata);
    expect(overwriteMetaOnly).toEqual({ metadataImported: 1, tracksImported: 0 });
  });
});

describe('zip-backup extended eBook format round-trip', () => {
  it('verifies SHA-256 integrity and restores .pdf, .txt, .md, .html, .kf8, and .azw entries', async () => {
    const formats: EbookFormat[] = ['pdf', 'txt', 'md', 'html', 'kf8', 'azw'];
    const now = '2026-12-26T12:00:00.000Z';
    const books = formats.map((format, index) => ({
      ...makeBook(`book-${index}`),
      ebook: {
        format,
        fileName: `sample.${format}`,
        sizeBytes: 4,
        uploadedAt: now,
      },
    }));
    const envelope: BookstackBackupEnvelope = {
      ...makeEnvelope(books),
    };

    const zipBytes = await buildZipBackupArchive(envelope, 'id,title\n', {
      ensureInitialized: async () => undefined,
      infos: () =>
        formats.map((format, index) => ({
          bookId: `book-${index}`,
          fileName: `sample.${format}`,
          mimeType: EBOOK_MIME_TYPES[format],
          format,
          sizeBytes: 4,
          uploadedAt: now,
        })),
      getFile: async (bookId) => {
        const index = Number(bookId.split('-')[1]);
        const format = formats[index];
        if (!format) {
          return null;
        }
        return {
          bookId,
          fileName: `sample.${format}`,
          mimeType: EBOOK_MIME_TYPES[format],
          format,
          sizeBytes: 4,
          uploadedAt: now,
          blob: new Blob([new Uint8Array([1, 2, 3, index])], { type: EBOOK_MIME_TYPES[format] }),
        };
      },
    });

    const preview = await analyzeZipBackupArchive('extended-ebooks.zip', zipBytes, []);
    expect(preview.integrityStatus).toBe('verified');
    expect(preview.ebookFilesCount).toBe(formats.length);
    expect(preview.stagedEbooks?.map((item) => item.format)).toEqual(formats);
  });
});
