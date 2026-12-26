import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { Book } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { EreaderImportedBook, EreaderImportError } from '../models/ereader-import.model';
import {
  computeProgressUpdate,
  detectEreaderFileKind,
  EreaderImportService,
} from './ereader-import.service';
import { KoboSqliteParserService } from './kobo-sqlite-parser.service';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'Dune',
    author: 'Frank Herbert',
    isbn: '9780441172719',
    totalPages: 500,
    currentPage: 100,
    status: 'reading',
    format: 'ebook',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeAnnotation(overrides: Partial<ReadingAnnotation> = {}): ReadingAnnotation {
  return {
    id: 'ann-1',
    bookId: 'book-1',
    type: 'quote',
    content: 'Fear is the mind-killer.',
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

describe('detectEreaderFileKind', () => {
  it('detects supported extensions and JSON shapes accurately', () => {
    expect(detectEreaderFileKind('metadata.epub.lua')).toBe('koreader-lua');
    expect(detectEreaderFileKind('KoboReader.sqlite')).toBe('kobo-sqlite');
    expect(detectEreaderFileKind('notes.md')).toBe('kobo-highlights');
    expect(detectEreaderFileKind('notes.txt')).toBe('kobo-highlights');
    expect(
      detectEreaderFileKind('export.json', JSON.stringify({ title: 'Dune', entries: [] }))
    ).toBe('koreader-json');
    expect(
      detectEreaderFileKind('kobo.json', JSON.stringify({ Title: 'Dune', highlights: [] }))
    ).toBe('kobo-highlights');
    expect(detectEreaderFileKind('archive.zip')).toBeNull();
  });
});

describe('computeProgressUpdate', () => {
  it('guards against regressing progress when nonRegressive is true', () => {
    const existing = makeBook({ currentPage: 250, totalPages: 500, status: 'reading' });
    const olderImported: EreaderImportedBook = {
      sourceKind: 'koreader-lua',
      sourceFileName: 'metadata.dune.lua',
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 500,
      percentFinished: 0.2,
      currentPage: 100,
      readStatus: 'reading',
      annotations: [],
    };

    expect(computeProgressUpdate(existing, olderImported, true)).toBeNull();

    const allowed = computeProgressUpdate(existing, olderImported, false);
    expect(allowed?.currentPage).toBe(100);
  });

  it('advances progress and status when imported progress is higher', () => {
    const existing = makeBook({ currentPage: 100, totalPages: 500, status: 'reading' });
    const newerImported: EreaderImportedBook = {
      sourceKind: 'koreader-lua',
      sourceFileName: 'metadata.dune.lua',
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 500,
      percentFinished: 1,
      readStatus: 'completed',
      annotations: [],
    };

    const patch = computeProgressUpdate(existing, newerImported, true);
    expect(patch?.currentPage).toBe(500);
    expect(patch?.status).toBe('completed');
  });
});

describe('EreaderImportService', () => {
  let service: EreaderImportService;
  let libraryBooks: Book[];
  let existingAnnotations: ReadingAnnotation[];

  const booksServiceMock = {
    getAll: vi.fn(async () => libraryBooks),
    addMany: vi.fn(async (books: Book[]) => {
      libraryBooks = [...libraryBooks, ...books];
      return books;
    }),
    updateMany: vi.fn(async (books: Book[]) => {
      const byId = new Map(books.map((b) => [b.id, b]));
      libraryBooks = libraryBooks.map((b) => byId.get(b.id) ?? b);
      return true;
    }),
  };

  const annotationsServiceMock = {
    getAll: vi.fn(async () => existingAnnotations),
    restoreMany: vi.fn(async (annotations: ReadingAnnotation[]) => {
      existingAnnotations = [...existingAnnotations, ...annotations];
    }),
  };

  const koboSqliteParserMock = {
    parseFile: vi.fn(),
    terminateActiveWorker: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    libraryBooks = [makeBook()];
    existingAnnotations = [makeAnnotation()];

    TestBed.configureTestingModule({
      providers: [
        EreaderImportService,
        { provide: BooksService, useValue: booksServiceMock },
        { provide: ReadingAnnotationsService, useValue: annotationsServiceMock },
        { provide: KoboSqliteParserService, useValue: koboSqliteParserMock },
      ],
    });

    service = TestBed.inject(EreaderImportService);
  });

  it('dispatches KOReader .lua files and produces a deduplicated dry-run preview', async () => {
    const lua = `return {
      ["doc_props"] = {
        ["title"] = "Dune",
        ["authors"] = "Frank Herbert",
        ["identifiers"] = "isbn:9780441172719",
      },
      ["doc_pages"] = 500,
      ["percent_finished"] = 0.6,
      ["bookmarks"] = {
        [1] = {
          ["text"] = "Fear is the mind-killer.",
          ["chapter"] = "Chapter 1",
          ["pageno"] = 12,
        },
        [2] = {
          ["text"] = "A new unique highlight from KOReader.",
          ["note"] = "Important quote",
          ["chapter"] = "Chapter 2",
          ["pageno"] = 44,
        },
      },
    }`;
    const file = new File([lua], 'metadata.epub.lua', { type: 'text/plain' });

    const preview = await service.parseFiles([file]);

    expect(preview.items.length).toBe(1);
    expect(preview.items[0].match?.bookId).toBe('book-1');
    expect(preview.items[0].newAnnotations.length).toBe(1);
    expect(preview.items[0].duplicateAnnotationCount).toBe(1);
    expect(booksServiceMock.addMany).not.toHaveBeenCalled();
    expect(booksServiceMock.updateMany).not.toHaveBeenCalled();
    expect(annotationsServiceMock.restoreMany).not.toHaveBeenCalled();
  });

  it('dispatches KoboReader.sqlite to KoboSqliteParserService', async () => {
    koboSqliteParserMock.parseFile.mockResolvedValueOnce([
      {
        sourceKind: 'kobo-sqlite',
        sourceFileName: 'KoboReader.sqlite',
        title: 'Hyperion',
        author: 'Dan Simmons',
        percentFinished: 0.4,
        annotations: [
          {
            type: 'quote',
            text: 'The Shrike waited.',
          },
        ],
      },
    ]);

    const file = new File([new Uint8Array([1, 2, 3])], 'KoboReader.sqlite');
    const onProgress = vi.fn();

    const preview = await service.parseFiles([file], onProgress);

    expect(koboSqliteParserMock.parseFile).toHaveBeenCalledWith(file);
    expect(onProgress).toHaveBeenCalledWith({ fileName: 'KoboReader.sqlite', isSqlite: true });
    expect(preview.items[0].action).toBe('create');
    expect(preview.items[0].imported.title).toBe('Hyperion');
  });

  it('rejects unsupported file extensions with EreaderImportError', async () => {
    const file = new File(['hello'], 'library.docx');
    await expect(service.parseFiles([file])).rejects.toBeInstanceOf(EreaderImportError);
  });

  it('commits linked updates, new books, and deduplicated annotations in batches', async () => {
    const preview = await service.parseFiles([
      new File(
        [
          JSON.stringify([
            {
              title: 'Dune',
              author: 'Frank Herbert',
              entries: [
                { text: 'Fear is the mind-killer.' },
                { text: 'I must not fear.', note: 'Litany' },
              ],
            },
            {
              title: 'Neuromancer',
              author: 'William Gibson',
              entries: [{ text: 'The sky above the port was the color of television.' }],
            },
          ]),
        ],
        'koreader-highlights.json',
        { type: 'application/json' }
      ),
    ]);

    const overrides = new Map([
      [preview.items[0].id, { action: 'link' as const, targetBookId: 'book-1' }],
      [preview.items[1].id, { action: 'create' as const }],
    ]);

    const result = await service.commitImport(preview, overrides, {
      nonRegressiveProgress: true,
    });

    expect(result.booksCreated).toBe(1);
    expect(result.booksUpdated).toBe(0);
    expect(result.annotationsImported).toBe(2);
    expect(result.duplicatesSkipped).toBe(1);
    expect(booksServiceMock.addMany).toHaveBeenCalledTimes(1);
    expect(annotationsServiceMock.restoreMany).toHaveBeenCalledTimes(1);

    const backgroundTasks = TestBed.inject(BackgroundTaskService);
    const ereaderTasks = backgroundTasks.tasks().filter((t) => t.category === 'ereader');
    expect(ereaderTasks).toHaveLength(2);
    expect(ereaderTasks.every((t) => t.status === 'completed')).toBe(true);
    expect(ereaderTasks[0].subtitle).toContain('2');
  });

  it('cancels active SQLite parsing when cancelled from BackgroundTaskService', async () => {
    const backgroundTasks = TestBed.inject(BackgroundTaskService);
    let rejectParse: ((err: Error) => void) | null = null;
    koboSqliteParserMock.parseFile.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectParse = reject;
        })
    );
    koboSqliteParserMock.terminateActiveWorker.mockImplementation(() => {
      rejectParse?.(new Error('Worker terminated'));
    });

    const parsePromise = service.parseFiles([
      new File([new Uint8Array([1, 2])], 'KoboReader.sqlite'),
    ]);
    await vi.waitFor(() => {
      expect(backgroundTasks.activeTasks()).toHaveLength(1);
    });
    const task = backgroundTasks.activeTasks()[0];
    expect(task.category).toBe('ereader');

    backgroundTasks.cancelTask(task.id);
    await expect(parsePromise).rejects.toThrow();
    expect(koboSqliteParserMock.terminateActiveWorker).toHaveBeenCalledTimes(1);
    expect(backgroundTasks.tasks()[0].status).toBe('cancelled');
  });
});
