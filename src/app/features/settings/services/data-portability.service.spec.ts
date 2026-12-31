import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { I18nService } from '../../../core/i18n/i18n.service';
import { EN_TRANSLATIONS } from '../../../core/i18n/i18n-test-dictionaries';
import { ES_TRANSLATIONS } from '../../../core/i18n/i18n-test-dictionaries';
import { SupportedLocale, TranslationDictionary } from '../../../core/i18n/i18n.types';
import { DEFAULT_APP_PREFERENCES } from '../../../core/models/app-preferences.model';
import { BackgroundTaskService } from '../../../core/services/background-task.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { StorageAdapterService } from '../../../core/services/storage-adapter.service';
import { ThemeService } from '../../../core/services/theme.service';
import {
  Book,
  DEFAULT_READING_GOALS,
  ReadingGoals,
  ReadingLog,
} from '@domain/books/models/book.model';
import {
  CatalogSortOption,
  CatalogViewMode,
  DEFAULT_CATALOG_SORT,
  DEFAULT_CATALOG_VIEW_MODE,
} from '../../books/models/catalog-filter.model';
import { BooksService } from '@domain/books/services/books.service';
import { EbookFileRecord } from '@domain/books/models/ebook.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { CatalogFilterService } from '../../books/services/catalog-filter.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { ReadingStatsService } from '@domain/books/services/reading-stats.service';
import { SeriesMetadata } from '@domain/series/models/series.model';
import { SeriesService } from '@domain/series/services/series.service';
import { readZipArchive } from '../utils/zip-archive.utils';
import { DataPortabilityService } from './data-portability.service';

const makeBook = (overrides: Partial<Book> = {}): Book => ({
  id: 'book-1',
  title: 'El Quijote',
  author: 'Miguel de Cervantes',
  totalPages: 863,
  currentPage: 120,
  status: 'reading',
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-05T10:00:00.000Z',
  ...overrides,
});

const makeLog = (overrides: Partial<ReadingLog> = {}): ReadingLog => ({
  id: 'log-1',
  bookId: 'book-1',
  date: '2026-01-05',
  pagesRead: 40,
  timeSpentMinutes: 55,
  createdAt: '2026-01-05T10:00:00.000Z',
  ...overrides,
});

describe('DataPortabilityService', () => {
  let service: DataPortabilityService;

  let booksSignal: ReturnType<typeof signal<Book[]>>;
  let logsSignal: ReturnType<typeof signal<ReadingLog[]>>;
  let annotationsSignal: ReturnType<typeof signal<ReadingAnnotation[]>>;
  let goalsSignal: ReturnType<typeof signal<ReadingGoals>>;
  let localeSignal: ReturnType<typeof signal<SupportedLocale>>;
  let viewModeSignal: ReturnType<typeof signal<CatalogViewMode>>;
  let sortOptionSignal: ReturnType<typeof signal<CatalogSortOption>>;
  let currentTheme: 'light' | 'dark';

  let booksServiceMock: {
    books: ReturnType<typeof signal<Book[]>>;
    replaceAll: ReturnType<typeof vi.fn>;
    clearAll: ReturnType<typeof vi.fn>;
  };
  let readingLogServiceMock: {
    readingLogs: ReturnType<typeof signal<ReadingLog[]>>;
    replaceAll: ReturnType<typeof vi.fn>;
    clearAll: ReturnType<typeof vi.fn>;
  };
  let readingAnnotationsServiceMock: {
    annotations: ReturnType<typeof signal<ReadingAnnotation[]>>;
    ensureInitialized: ReturnType<typeof vi.fn>;
    replaceAll: ReturnType<typeof vi.fn>;
    clearAll: ReturnType<typeof vi.fn>;
  };
  let readingStatsServiceMock: {
    goals: ReturnType<typeof signal<ReadingGoals>>;
    saveGoals: ReturnType<typeof vi.fn>;
  };
  let catalogFilterServiceMock: {
    viewMode: ReturnType<typeof signal<CatalogViewMode>>;
    sortOption: ReturnType<typeof signal<CatalogSortOption>>;
    setViewMode: ReturnType<typeof vi.fn>;
    setSortOption: ReturnType<typeof vi.fn>;
  };
  let seriesMetadataSignal: ReturnType<typeof signal<SeriesMetadata[]>>;
  let ebookFilesState: Map<string, EbookFileRecord>;
  let seriesServiceMock: {
    metadata: ReturnType<typeof signal<SeriesMetadata[]>>;
    ensureInitialized: ReturnType<typeof vi.fn>;
    replaceAllMetadata: ReturnType<typeof vi.fn>;
    clearAllMetadata: ReturnType<typeof vi.fn>;
    setSortOption: ReturnType<typeof vi.fn>;
    setViewMode: ReturnType<typeof vi.fn>;
  };
  let storageAdapterMock: {
    isUsingIndexedDb: ReturnType<typeof vi.fn>;
    estimateBrowserQuota: ReturnType<typeof vi.fn>;
    getDatabaseDiagnostics: ReturnType<typeof vi.fn>;
    loadAppPreferences: ReturnType<typeof vi.fn>;
    saveAppPreferences: ReturnType<typeof vi.fn>;
    getAll: ReturnType<typeof vi.fn>;
    replaceStore: ReturnType<typeof vi.fn>;
    clearStore: ReturnType<typeof vi.fn>;
    clearSagaSort: ReturnType<typeof vi.fn>;
    clearSagaViewMode: ReturnType<typeof vi.fn>;
    clearSettingsHandles: ReturnType<typeof vi.fn>;
    getSuppressedConfirms: ReturnType<typeof vi.fn>;
    setConfirmSuppressed: ReturnType<typeof vi.fn>;
    resetSuppressedConfirms: ReturnType<typeof vi.fn>;
    listEbookFileInfos: ReturnType<typeof vi.fn>;
    getEbookFile: ReturnType<typeof vi.fn>;
    putEbookFile: ReturnType<typeof vi.fn>;
    deleteEbookFile: ReturnType<typeof vi.fn>;
    clearEbookFiles: ReturnType<typeof vi.fn>;
  };
  let themeServiceMock: {
    getTheme: ReturnType<typeof vi.fn>;
    setTheme: ReturnType<typeof vi.fn>;
    themeMode: ReturnType<typeof signal<'light' | 'dark' | 'amoled' | 'system'>>;
    themePack: ReturnType<typeof signal<'editorial' | 'minimal' | 'feline'>>;
    setThemePack: ReturnType<typeof vi.fn>;
    accent: ReturnType<typeof signal<'blue'>>;
    setAccent: ReturnType<typeof vi.fn>;
    reset: ReturnType<typeof vi.fn>;
  };
  let i18nServiceMock: {
    locale: ReturnType<typeof signal<SupportedLocale>>;
    setLocale: ReturnType<typeof vi.fn>;
    t: () => TranslationDictionary;
  };

  beforeEach(() => {
    ebookFilesState = new Map<string, EbookFileRecord>();
    booksSignal = signal<Book[]>([makeBook()]);
    logsSignal = signal<ReadingLog[]>([makeLog()]);
    annotationsSignal = signal<ReadingAnnotation[]>([]);
    goalsSignal = signal<ReadingGoals>({ year: 2026, targetBooks: 24, targetPages: 6000 });
    localeSignal = signal<SupportedLocale>('es');
    viewModeSignal = signal<CatalogViewMode>('grid');
    sortOptionSignal = signal<CatalogSortOption>('recent');
    currentTheme = 'light';

    booksServiceMock = {
      books: booksSignal,
      replaceAll: vi.fn(async (nextBooks: Book[]) => {
        booksSignal.set([...nextBooks]);
      }),
      clearAll: vi.fn(async () => {
        booksSignal.set([]);
      }),
    };

    readingLogServiceMock = {
      readingLogs: logsSignal,
      replaceAll: vi.fn(async (nextLogs: ReadingLog[]) => {
        logsSignal.set([...nextLogs]);
      }),
      clearAll: vi.fn(async () => {
        logsSignal.set([]);
      }),
    };

    readingAnnotationsServiceMock = {
      annotations: annotationsSignal,
      ensureInitialized: vi.fn().mockResolvedValue(undefined),
      replaceAll: vi.fn(async (nextAnnotations: ReadingAnnotation[]) => {
        annotationsSignal.set([...nextAnnotations]);
        return true;
      }),
      clearAll: vi.fn(async () => {
        annotationsSignal.set([]);
      }),
    };

    readingStatsServiceMock = {
      goals: goalsSignal,
      saveGoals: vi.fn((nextGoals: ReadingGoals) => {
        goalsSignal.set({ ...nextGoals });
        return true;
      }),
    };

    catalogFilterServiceMock = {
      viewMode: viewModeSignal,
      sortOption: sortOptionSignal,
      setViewMode: vi.fn((mode: CatalogViewMode) => {
        viewModeSignal.set(mode);
      }),
      setSortOption: vi.fn((sort: CatalogSortOption) => {
        sortOptionSignal.set(sort);
      }),
    };

    seriesMetadataSignal = signal<SeriesMetadata[]>([]);
    seriesServiceMock = {
      metadata: seriesMetadataSignal,
      ensureInitialized: vi.fn(async () => undefined),
      replaceAllMetadata: vi.fn(async (items: SeriesMetadata[]) => {
        seriesMetadataSignal.set([...items]);
      }),
      clearAllMetadata: vi.fn(async () => {
        seriesMetadataSignal.set([]);
      }),
      setSortOption: vi.fn(),
      setViewMode: vi.fn(),
    };
    let suppressedConfirmsState: string[] = [];
    storageAdapterMock = {
      isUsingIndexedDb: vi.fn(async () => true),
      estimateBrowserQuota: vi.fn(async () => ({
        usageBytes: 500_000,
        quotaBytes: 100_000_000,
      })),
      getDatabaseDiagnostics: vi.fn(() => ({
        dbName: 'bookstackDB',
        version: 2,
        objectStoresCount: 3,
      })),
      loadAppPreferences: vi.fn(() => ({ ...DEFAULT_APP_PREFERENCES })),
      saveAppPreferences: vi.fn(),
      getAll: vi.fn(async () => []),
      replaceStore: vi.fn(async () => true),
      clearStore: vi.fn(async () => undefined),
      clearSagaSort: vi.fn(),
      clearSagaViewMode: vi.fn(),
      clearSettingsHandles: vi.fn(async () => undefined),
      getSuppressedConfirms: vi.fn(() => [...suppressedConfirmsState]),
      setConfirmSuppressed: vi.fn((key: string, suppressed: boolean) => {
        suppressedConfirmsState = suppressed
          ? Array.from(new Set([...suppressedConfirmsState, key]))
          : suppressedConfirmsState.filter((item) => item !== key);
      }),
      resetSuppressedConfirms: vi.fn(() => {
        suppressedConfirmsState = [];
      }),
      listEbookFileInfos: vi.fn(async () =>
        Array.from(ebookFilesState.values()).map(({ blob: _blob, ...info }) => info)
      ),
      getEbookFile: vi.fn(async (bookId: string) => ebookFilesState.get(bookId) ?? null),
      putEbookFile: vi.fn(async (record: EbookFileRecord) => {
        ebookFilesState.set(record.bookId, record);
      }),
      deleteEbookFile: vi.fn(async (bookId: string) => {
        ebookFilesState.delete(bookId);
      }),
      clearEbookFiles: vi.fn(async () => {
        ebookFilesState.clear();
      }),
    };

    const themeModeSignal = signal<'light' | 'dark' | 'amoled' | 'system'>('light');
    const themePackSignal = signal<'editorial' | 'minimal' | 'feline'>('editorial');
    themeServiceMock = {
      getTheme: vi.fn(() => currentTheme),
      setTheme: vi.fn((theme: 'light' | 'dark') => {
        currentTheme = theme;
        themeModeSignal.set(theme);
      }),
      themeMode: themeModeSignal,
      themePack: themePackSignal,
      setThemePack: vi.fn((pack: 'editorial' | 'minimal' | 'feline') => {
        themePackSignal.set(pack);
      }),
      accent: signal<'blue'>('blue'),
      setAccent: vi.fn(),
      reset: vi.fn(),
    };

    i18nServiceMock = {
      locale: localeSignal,
      setLocale: vi.fn((loc: SupportedLocale) => {
        localeSignal.set(loc);
      }),
      t: () => (localeSignal() === 'en' ? EN_TRANSLATIONS : ES_TRANSLATIONS),
    };

    TestBed.configureTestingModule({
      providers: [
        DataPortabilityService,
        { provide: BooksService, useValue: booksServiceMock },
        { provide: ReadingLogService, useValue: readingLogServiceMock },
        { provide: ReadingAnnotationsService, useValue: readingAnnotationsServiceMock },
        { provide: ReadingStatsService, useValue: readingStatsServiceMock },
        { provide: SeriesService, useValue: seriesServiceMock },
        { provide: CatalogFilterService, useValue: catalogFilterServiceMock },
        { provide: StorageAdapterService, useValue: storageAdapterMock },
        { provide: ThemeService, useValue: themeServiceMock },
        { provide: I18nService, useValue: i18nServiceMock },
      ],
    });

    service = TestBed.inject(DataPortabilityService);
  });

  describe('JSON backup export & round-trip import', () => {
    it('builds a valid BookstackBackupEnvelope with books, logs, seriesMetadata, goals, and preferences', async () => {
      seriesMetadataSignal.set([
        {
          id: 'series-1',
          normalizedKey: 'cosmere',
          name: 'Cosmere',
          expectedVolumes: 10,
          publicationStatus: 'ongoing',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
        },
      ]);
      const envelope = await service.buildJsonBackupEnvelope();

      expect(envelope.schemaVersion).toBe(1);
      expect(envelope.app).toBe('BookStack');
      expect(Date.parse(envelope.exportedAt)).not.toBeNaN();
      expect(envelope.books).toHaveLength(1);
      expect(envelope.readingLogs).toHaveLength(1);
      expect(envelope.seriesMetadata).toHaveLength(1);
      expect(envelope.readingGoals).toEqual({ year: 2026, targetBooks: 24, targetPages: 6000 });
      expect(envelope.preferences).toEqual(
        expect.objectContaining({
          locale: 'es',
          theme: 'light',
          accent: 'blue',
          desktopDockPosition: 'left',
          mobileDockPosition: 'bottom',
          catalogViewMode: 'grid',
          catalogSort: 'recent',
        })
      );
    });

    it('analyzes a JSON backup with partial invalid records and counts duplicates vs new books', () => {
      const payload = {
        schemaVersion: 1,
        app: 'BookStack',
        exportedAt: '2026-02-01T00:00:00.000Z',
        books: [
          makeBook({ id: 'incoming-dup', title: '  el quijote ', author: 'MIGUEL DE CERVANTES' }),
          makeBook({ id: 'book-2', title: 'Dune', author: 'Frank Herbert', totalPages: 600 }),
          { id: 'bad-book', title: '', totalPages: -10 },
        ],
        readingLogs: [
          makeLog({ id: 'log-2', bookId: 'incoming-dup' }),
          { id: 'bad-log', pagesRead: -5 },
        ],
        readingGoals: { year: 2026, targetBooks: 30, targetPages: 8000 },
        preferences: { locale: 'en', theme: 'dark' },
      };

      const preview = service.analyzeImportFile('backup.json', JSON.stringify(payload));

      expect(preview.format).toBe('json');
      expect(preview.validBooks).toHaveLength(2);
      expect(preview.validReadingLogs).toHaveLength(1);
      expect(preview.invalidBooksCount).toBe(1);
      expect(preview.invalidLogsCount).toBe(1);
      expect(preview.duplicateBooksCount).toBe(1);
      expect(preview.newBooksCount).toBe(1);
    });

    it('executes merge mode preserving matched book id and remapping incoming readingLog bookId', async () => {
      const payload = {
        schemaVersion: 1,
        app: 'BookStack',
        exportedAt: '2026-02-01T00:00:00.000Z',
        books: [
          makeBook({
            id: 'external-quijote-id',
            title: 'El Quijote',
            author: 'Miguel de Cervantes',
            currentPage: 350,
          }),
          makeBook({ id: 'book-2', title: 'Dune', author: 'Frank Herbert', totalPages: 600 }),
        ],
        readingLogs: [makeLog({ id: 'log-2', bookId: 'external-quijote-id', pagesRead: 30 })],
        readingGoals: { year: 2026, targetBooks: 30, targetPages: 8000 },
        preferences: { locale: 'en', theme: 'dark' },
      };

      const preview = service.analyzeImportFile('backup.json', JSON.stringify(payload));
      const result = await service.executeImport(preview, 'merge');

      expect(result.mode).toBe('merge');
      expect(result.booksImported).toBe(2);
      expect(result.logsImported).toBe(1);
      expect(result.goalsRestored).toBe(true);
      expect(result.preferencesRestored).toBe(true);

      const storedBooks = booksSignal();
      expect(storedBooks).toHaveLength(2);
      expect(storedBooks[0].id).toBe('book-1');
      expect(storedBooks[0].currentPage).toBe(350);
      expect(storedBooks[1].id).toBe('book-2');

      const storedLogs = logsSignal();
      expect(storedLogs).toHaveLength(2);
      expect(storedLogs[1].bookId).toBe('book-1');
      expect(localeSignal()).toBe('en');
      expect(currentTheme).toBe('dark');
    });

    it('executes overwrite mode replacing all books, logs, goals, and preferences', async () => {
      const payload = {
        schemaVersion: 1,
        app: 'BookStack',
        exportedAt: '2026-02-01T00:00:00.000Z',
        books: [
          makeBook({ id: 'book-99', title: '1984', author: 'George Orwell', totalPages: 328 }),
        ],
        readingLogs: [],
      };

      const preview = service.analyzeImportFile('backup.json', JSON.stringify(payload));
      const result = await service.executeImport(preview, 'overwrite');

      expect(result.mode).toBe('overwrite');
      expect(result.missingCoversCount).toBe(1);
      expect(result.missingCoversWithIsbnCount).toBe(0);
      expect(booksSignal()).toHaveLength(1);
      expect(booksSignal()[0].id).toBe('book-99');
      expect(logsSignal()).toHaveLength(0);
    });

    it('reports missingCoversCount and missingCoversWithIsbnCount after import', async () => {
      const payload = {
        schemaVersion: 1,
        app: 'BookStack',
        exportedAt: '2026-02-01T00:00:00.000Z',
        books: [
          makeBook({
            id: 'has-cover',
            title: 'With Cover',
            author: 'A',
            isbn: '9780441172719',
            coverUrl: 'data:image/webp;base64,xyz',
          }),
          makeBook({
            id: 'missing-with-isbn',
            title: 'Missing ISBN Cover',
            author: 'B',
            isbn: '0441172717',
          }),
          makeBook({
            id: 'missing-no-isbn',
            title: 'Missing Plain',
            author: 'C',
          }),
        ],
        readingLogs: [],
      };

      const preview = service.analyzeImportFile('backup.json', JSON.stringify(payload));
      const result = await service.executeImport(preview, 'overwrite');

      expect(result.missingCoversCount).toBe(2);
      expect(result.missingCoversWithIsbnCount).toBe(1);
    });

    it('rolls back snapshot if persistence throws during executeImport', async () => {
      readingLogServiceMock.replaceAll.mockRejectedValueOnce(new Error('IndexedDB write failed'));

      const payload = {
        schemaVersion: 1,
        app: 'BookStack',
        exportedAt: '2026-02-01T00:00:00.000Z',
        books: [
          makeBook({ id: 'book-99', title: '1984', author: 'George Orwell', totalPages: 328 }),
        ],
        readingLogs: [makeLog({ id: 'log-99', bookId: 'book-99' })],
      };

      const preview = service.analyzeImportFile('backup.json', JSON.stringify(payload));

      await expect(service.executeImport(preview, 'overwrite')).rejects.toThrow(
        'IndexedDB write failed'
      );

      expect(booksSignal()).toHaveLength(1);
      expect(booksSignal()[0].id).toBe('book-1');
      expect(logsSignal()).toHaveLength(1);
      expect(logsSignal()[0].id).toBe('log-1');
    });
  });

  describe('RFC 4180 CSV export & import with formula guard', () => {
    it('exports CSV with UTF-8 BOM, formula-injection sanitization, and RFC 4180 quoting', () => {
      booksSignal.set([
        makeBook({
          title: '=cmd|" /C calc"!A0',
          author: 'Author, "Quoted"',
          notes: '+SUM(1,2)',
        }),
      ]);

      const csv = service.exportCsvCatalog();

      expect(csv.startsWith('\uFEFF')).toBe(true);
      expect(csv).toContain('"\'=cmd|"" /C calc""!A0"');
      expect(csv).toContain('"Author, ""Quoted"""');
      expect(csv).toContain("'+SUM(1,2)");
    });

    it('parses exported CSV back and strips formula guards while preserving embedded commas/quotes', () => {
      booksSignal.set([
        makeBook({
          title: '=SUM(A1:A2)',
          author: 'Cervantes, Miguel',
          notes: 'He said "Hola"',
          series: { id: 'la-mancha', name: 'La Mancha', volumeNumber: 1 },
        }),
      ]);

      const csv = service.exportCsvCatalog();
      const parsed = service.parseCsvCatalog(csv);

      expect(parsed.invalidBooksCount).toBe(0);
      expect(parsed.validBooks).toHaveLength(1);
      expect(parsed.validBooks[0].title).toBe('=SUM(A1:A2)');
      expect(parsed.validBooks[0].author).toBe('Cervantes, Miguel');
      expect(parsed.validBooks[0].notes).toBe('He said "Hola"');
      expect(parsed.validBooks[0].series?.name).toBe('La Mancha');
      expect(parsed.validBooks[0].series?.volumeNumber).toBe(1);
    });

    it('imports external CSV rows without id/timestamps and detects duplicates by title + author', () => {
      const externalCsv = [
        'title,author,status,totalPages,currentPage',
        'El Quijote,Miguel de Cervantes,reading,863,400',
        'Foundation,Isaac Asimov,completed,255,255',
        ',Unknown,reading,0,10',
      ].join('\n');

      const preview = service.analyzeImportFile('books.csv', externalCsv);

      expect(preview.format).toBe('csv');
      expect(preview.validBooks).toHaveLength(2);
      expect(preview.invalidBooksCount).toBe(1);
      expect(preview.duplicateBooksCount).toBe(1);
      expect(preview.newBooksCount).toBe(1);
    });

    it('rejects unrelated CSV headers and unsupported file extensions', () => {
      const unrelatedCsv = 'account,balance,currency\nES00,1200,EUR';
      const csvPreview = service.analyzeImportFile('bank.csv', unrelatedCsv);
      expect(csvPreview.validBooks).toEqual([]);

      expect(() => service.analyzeImportFile('notes.txt', '{"books":[]}')).toThrow(
        'Unsupported backup file extension. Use .json or .csv.'
      );
    });
  });

  describe('Destructive reset operations', () => {
    it('clearReadingSessionsOnly clears logs while keeping books intact', async () => {
      await service.clearReadingSessionsOnly();

      expect(readingLogServiceMock.clearAll).toHaveBeenCalledTimes(1);
      expect(booksServiceMock.clearAll).not.toHaveBeenCalled();
      expect(logsSignal()).toEqual([]);
      expect(booksSignal()).toHaveLength(1);
    });

    it('factoryResetAllData clears books, logs, and resets goals and preferences', async () => {
      localeSignal.set('en');
      viewModeSignal.set('compact');
      sortOptionSignal.set('title-asc');
      const backgroundTasks = TestBed.inject(BackgroundTaskService);
      const finishedTask = backgroundTasks.startTask({
        category: 'import',
        title: 'Finished task',
      });
      finishedTask.complete();
      localStorage.setItem('pawlum_audiobook_player_state', '{}');
      const sessionChanged = vi.fn();
      window.addEventListener('pawlum:audiobook-session-change', sessionChanged, { once: true });
      localStorage.setItem('bookstack:reader-tap-hint-seen', '1');
      localStorage.setItem('pawlum_familiar_position', JSON.stringify({ x: 120, y: 240 }));

      await service.factoryResetAllData();

      expect(backgroundTasks.tasks().some((task) => task.id === finishedTask.id)).toBe(false);
      expect(localStorage.getItem('pawlum_audiobook_player_state')).toBeNull();
      expect(sessionChanged).toHaveBeenCalledOnce();
      expect(booksSignal()).toEqual([]);
      expect(logsSignal()).toEqual([]);
      expect(goalsSignal()).toEqual({
        ...DEFAULT_READING_GOALS,
        year: new Date().getFullYear(),
      });
      expect(themeServiceMock.reset).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem('bookstack:reader-tap-hint-seen')).toBeNull();
      expect(localStorage.getItem('pawlum_familiar_position')).toBeNull();
      expect(localeSignal()).toBe('es');
      expect(viewModeSignal()).toBe(DEFAULT_CATALOG_VIEW_MODE);
      expect(sortOptionSignal()).toBe(DEFAULT_CATALOG_SORT);
    });
  });

  describe('Storage footprint & quota inspector', () => {
    it('separates Base64 cover bytes from book metadata, logs, and preferences', async () => {
      const fakeBase64Cover = `data:image/webp;base64,${'A'.repeat(2048)}`;
      booksSignal.set([makeBook({ coverUrl: fakeBase64Cover })]);

      const breakdown = await service.computeStorageBreakdown();

      expect(breakdown.engine).toBe('indexeddb');
      expect(breakdown.booksCount).toBe(1);
      expect(breakdown.coversCount).toBe(1);
      expect(breakdown.coversBase64Bytes).toBe(
        new TextEncoder().encode(fakeBase64Cover).byteLength
      );
      expect(breakdown.booksMetadataBytes).toBeLessThan(breakdown.coversBase64Bytes);
      expect(breakdown.readingLogsBytes).toBeGreaterThan(0);
      expect(breakdown.preferencesBytes).toBeGreaterThan(0);
      expect(breakdown.totalBookstackBytes).toBe(
        breakdown.booksMetadataBytes +
          breakdown.coversBase64Bytes +
          breakdown.readingLogsBytes +
          (breakdown.annotationsBytes ?? 0) +
          breakdown.preferencesBytes
      );
      expect(breakdown.healthStatus).toBe('healthy');
    });

    it('reports moderate and near-limit health statuses based on browser quota and localStorage fallback', async () => {
      storageAdapterMock.estimateBrowserQuota.mockResolvedValueOnce({
        usageBytes: 70_000_000,
        quotaBytes: 100_000_000,
      });
      const moderate = await service.computeStorageBreakdown();
      expect(moderate.healthStatus).toBe('moderate');

      storageAdapterMock.estimateBrowserQuota.mockResolvedValueOnce({
        usageBytes: 90_000_000,
        quotaBytes: 100_000_000,
      });
      const nearLimitQuota = await service.computeStorageBreakdown();
      expect(nearLimitQuota.healthStatus).toBe('near-limit');

      storageAdapterMock.isUsingIndexedDb.mockResolvedValue(false);
      booksSignal.set([makeBook({ coverUrl: `data:image/webp;base64,${'B'.repeat(4_300_000)}` })]);
      const localStorageNearLimit = await service.computeStorageBreakdown();
      expect(localStorageNearLimit.engine).toBe('localstorage');
      expect(localStorageNearLimit.healthStatus).toBe('near-limit');
    });

    it('exports, merges, overwrites, resets, and measures seriesMetadata in backups and storage', async () => {
      const existingSeries: SeriesMetadata = {
        id: 'series-local-1',
        normalizedKey: 'dune',
        name: 'Dune',
        expectedVolumes: 6,
        publicationStatus: 'completed',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-10T00:00:00.000Z',
      };
      seriesMetadataSignal.set([existingSeries]);

      const beforeBreakdown = await service.computeStorageBreakdown();
      seriesMetadataSignal.set([]);
      const emptySeriesBreakdown = await service.computeStorageBreakdown();
      expect(beforeBreakdown.booksMetadataBytes).toBeGreaterThan(
        emptySeriesBreakdown.booksMetadataBytes
      );

      seriesMetadataSignal.set([existingSeries]);
      const payload = {
        schemaVersion: 1,
        app: 'BookStack',
        exportedAt: '2026-02-01T00:00:00.000Z',
        books: [makeBook()],
        readingLogs: [],
        seriesMetadata: [
          {
            id: 'series-incoming-dune',
            normalizedKey: 'dune',
            name: 'Dune Saga',
            expectedVolumes: 8,
            publicationStatus: 'completed',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-02-01T00:00:00.000Z',
          },
          {
            id: 'series-2',
            normalizedKey: 'cosmere',
            name: 'Cosmere',
            expectedVolumes: 10,
            publicationStatus: 'ongoing',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-05T00:00:00.000Z',
          },
          { id: 'bad-series', name: '' },
        ],
      };

      const preview = service.analyzeImportFile('backup.json', JSON.stringify(payload));
      expect(preview.validSeriesMetadata).toHaveLength(2);
      expect(preview.invalidSeriesMetadataCount).toBe(1);

      const mergeResult = await service.executeImport(preview, 'merge');
      expect(mergeResult.seriesMetadataImported).toBe(2);
      expect(mergeResult.skippedRecords).toBe(1);
      expect(seriesServiceMock.replaceAllMetadata).toHaveBeenCalledTimes(1);
      expect(seriesMetadataSignal()).toHaveLength(2);
      expect(seriesMetadataSignal()[0]).toMatchObject({
        id: 'series-local-1',
        name: 'Dune Saga',
        expectedVolumes: 8,
      });

      await service.factoryResetAllData();
      expect(seriesServiceMock.clearAllMetadata).toHaveBeenCalledTimes(1);
      expect(seriesMetadataSignal()).toEqual([]);
    });
  });

  describe('Phase 15: Expanded CSV, Lightweight JSON & Offline .ZIP Bundle', () => {
    it('exports and imports publisher, publicationYear, and genre in CSV and tolerates missing totalPages', () => {
      booksSignal.set([
        makeBook({
          id: 'book-meta',
          publisher: 'Minotauro',
          publicationYear: 1965,
          genre: ['Ciencia Ficción', 'Clásico'],
        }),
      ]);

      const csv = service.exportCsvCatalog();
      const parsed = service.parseCsvCatalog(csv);
      expect(parsed.validBooks).toHaveLength(1);
      expect(parsed.validBooks[0].publisher).toBe('Minotauro');
      expect(parsed.validBooks[0].publicationYear).toBe(1965);
      expect(parsed.validBooks[0].genre).toEqual(['Ciencia Ficción', 'Clásico']);

      const noPagesCsv = [
        'title,author,status,publisher,publicationYear,genre',
        'Neuromancer,William Gibson,pendiente,Ace Books,1984,Cyberpunk; Sci-Fi',
      ].join('\n');
      const noPagesPreview = service.analyzeImportFile('ai-books.csv', noPagesCsv);
      expect(noPagesPreview.validBooks).toHaveLength(1);
      expect(noPagesPreview.validBooks[0].totalPages).toBe(1);
      expect(noPagesPreview.validBooks[0].status).toBe('pending');
      expect(noPagesPreview.validBooks[0].publisher).toBe('Ace Books');
      expect(noPagesPreview.validBooks[0].publicationYear).toBe(1984);
      expect(noPagesPreview.validBooks[0].genre).toEqual(['Cyberpunk', 'Sci-Fi']);
    });

    it('strips Base64 data:image covers in lightweight JSON export while preserving https URLs', async () => {
      booksSignal.set([
        makeBook({ id: 'b-data', coverUrl: 'data:image/webp;base64,AAAA' }),
        makeBook({ id: 'b-https', coverUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg' }),
      ]);

      const lightJson = await service.exportJsonBackup({ includeCovers: false });
      const parsed = JSON.parse(lightJson) as { books: Book[] };
      expect(parsed.books[0].coverUrl).toBeUndefined();
      expect(parsed.books[1].coverUrl).toBe('https://covers.openlibrary.org/b/id/1-L.jpg');
    });

    it('exports a portable .ZIP bundle and rehydrates binary covers on .ZIP import', async () => {
      const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';
      booksSignal.set([
        makeBook({
          id: 'zip-book-1',
          title: 'Dune',
          author: 'Frank Herbert',
          coverUrl: dataUrl,
          publisher: 'Chilton Books',
          publicationYear: 1965,
        }),
      ]);

      const zipBytes = await service.exportZipBundle();
      booksSignal.set([]);

      const preview = await service.analyzeImportZipFile('bookstack-bundle.zip', zipBytes);
      expect(preview.format).toBe('zip');
      expect(preview.validBooks).toHaveLength(1);
      expect(preview.validBooks[0].coverUrl).toBe(dataUrl);
      expect(preview.validBooks[0].publisher).toBe('Chilton Books');

      const result = await service.executeImport(preview, 'overwrite');
      expect(result.format).toBe('zip');
      expect(result.booksImported).toBe(1);
      expect(result.incompleteMetadataCount).toBe(1); // missing valid ISBN
    });

    it('sanitizes future typo years (e.g. 2925 -> 2025) in JSON and CSV imports', () => {
      const jsonPayload = JSON.stringify({
        schemaVersion: 1,
        app: 'BookStack',
        exportedAt: '2026-06-15T10:00:00.000Z',
        books: [
          {
            id: 'typo-json-1',
            title: 'Typo Book',
            author: 'Test Author',
            publicationYear: 2925,
            startDate: '2925-05-01',
            endDate: '2925-05-10',
            totalPages: 250,
            currentPage: 250,
            status: 'completed',
          },
        ],
        readingLogs: [
          {
            id: 'typo-log-1',
            bookId: 'typo-json-1',
            date: '2925-05-05',
            pagesRead: 40,
            createdAt: '2026-06-15T10:00:00.000Z',
          },
        ],
      });

      const jsonPreview = service.analyzeImportFile('typo-backup.json', jsonPayload);
      expect(jsonPreview.validBooks).toHaveLength(1);
      expect(jsonPreview.validBooks[0].publicationYear).toBe(2025);
      expect(jsonPreview.validBooks[0].startDate).toBe('2025-05-01');
      expect(jsonPreview.validBooks[0].endDate).toBe('2025-05-10');
      expect(jsonPreview.validReadingLogs).toHaveLength(1);
      expect(jsonPreview.validReadingLogs[0].date).toBe('2025-05-05');

      const csvPayload = [
        'title,author,publicationYear,startDate,endDate,totalPages,currentPage,status',
        'Typo CSV Book,CSV Author,2925,2925-01-10,2925-01-20,300,300,completed',
      ].join('\n');
      const csvPreview = service.analyzeImportFile('typo-catalog.csv', csvPayload);
      expect(csvPreview.validBooks).toHaveLength(1);
      expect(csvPreview.validBooks[0].publicationYear).toBe(2025);
      expect(csvPreview.validBooks[0].startDate).toBe('2025-01-10');
      expect(csvPreview.validBooks[0].endDate).toBe('2025-01-20');
    });

    it('inspects and requests navigator.storage persistence safely across granted, denied, and unsupported environments', async () => {
      const storageDescriptor = Object.getOwnPropertyDescriptor(navigator, 'storage');

      try {
        Object.defineProperty(navigator, 'storage', {
          configurable: true,
          value: {
            persisted: vi.fn().mockResolvedValue(false),
            persist: vi.fn().mockResolvedValue(true),
          },
        });

        const bestEffortSummary = await service.computeStorageBreakdown();
        expect(bestEffortSummary.persistenceStatus).toBe('best-effort');
        expect(bestEffortSummary.indexedDbInfo).toEqual({
          dbName: 'bookstackDB',
          version: 2,
          objectStoresCount: 3,
        });
        await expect(service.requestPersistentStorage()).resolves.toBe('persisted');

        Object.defineProperty(navigator, 'storage', {
          configurable: true,
          value: {
            persisted: vi.fn().mockResolvedValue(true),
            persist: vi.fn().mockResolvedValue(false),
          },
        });
        const persistedSummary = await service.computeStorageBreakdown();
        expect(persistedSummary.persistenceStatus).toBe('persisted');
        await expect(service.requestPersistentStorage()).resolves.toBe('denied');

        Object.defineProperty(navigator, 'storage', {
          configurable: true,
          value: undefined,
        });
        const unsupportedSummary = await service.computeStorageBreakdown();
        expect(unsupportedSummary.persistenceStatus).toBe('unsupported');
        await expect(service.requestPersistentStorage()).resolves.toBe('unsupported');
      } finally {
        if (storageDescriptor) {
          Object.defineProperty(navigator, 'storage', storageDescriptor);
        }
      }
    });

    it('respects includePreferencesInBackup, records lastBackupExportedAt on download, and supports opt-out on restore', async () => {
      const { AppPreferencesService } =
        await import('../../../core/services/app-preferences.service');
      const prefsService = TestBed.inject(AppPreferencesService);

      prefsService.updatePreferences({ includePreferencesInBackup: false, coverMaxDimension: 600 });
      const envelopeWithoutPrefs = await service.buildJsonBackupEnvelope();
      expect(envelopeWithoutPrefs.preferences).toBeUndefined();

      prefsService.updatePreferences({ includePreferencesInBackup: true });
      const envelopeWithPrefs = await service.buildJsonBackupEnvelope();
      expect(envelopeWithPrefs.preferences).toBeDefined();
      expect(envelopeWithPrefs.preferences?.appPreferences?.coverMaxDimension).toBe(600);

      const legacyPayload = JSON.stringify({
        schemaVersion: 1,
        app: 'BookStack',
        exportedAt: '2026-06-15T10:00:00.000Z',
        books: [],
        readingLogs: [],
      });
      const legacyPreview = service.analyzeImportFile('legacy.json', legacyPayload);
      expect(legacyPreview.hasPreferences).toBe(false);

      const withPrefsPreview = service.analyzeImportFile(
        'with-prefs.json',
        JSON.stringify({
          ...envelopeWithPrefs,
          preferences: {
            locale: 'en',
            appPreferences: { coverMaxDimension: 300 },
          },
        })
      );
      expect(withPrefsPreview.hasPreferences).toBe(true);

      const skippedResult = await service.executeImport(withPrefsPreview, 'merge', {
        applyPreferences: false,
      });
      expect(skippedResult.preferencesRestored).toBe(false);
      expect(prefsService.coverMaxDimension()).toBe(600);

      const appliedResult = await service.executeImport(withPrefsPreview, 'merge', {
        applyPreferences: true,
      });
      expect(appliedResult.preferencesRestored).toBe(true);
      expect(prefsService.coverMaxDimension()).toBe(300);

      const originalCreateObjectUrl = URL.createObjectURL;
      const originalRevokeObjectUrl = URL.revokeObjectURL;
      URL.createObjectURL = vi.fn().mockReturnValue('blob:mock');
      URL.revokeObjectURL = vi.fn();
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      try {
        expect(prefsService.lastBackupExportedAt()).toBeNull();
        await service.downloadJsonBackup();
        expect(clickSpy).toHaveBeenCalledOnce();
        expect(prefsService.lastBackupExportedAt()).not.toBeNull();
      } finally {
        clickSpy.mockRestore();
        URL.createObjectURL = originalCreateObjectUrl;
        URL.revokeObjectURL = originalRevokeObjectUrl;
      }
    });

    it('exports and decrypts encrypted JSON and ZIP backups through the standard preview pipeline', async () => {
      const password = 'Str0ngBackup!Password';

      const encryptedJson = await service.exportEncryptedJsonBackup(password);
      expect(service.detectEncryptedBackup(encryptedJson)).toBe(true);
      expect(service.detectEncryptedBackup('{"app":"BookStack"}')).toBe(false);

      const jsonPreview = await service.decryptBackupFile(
        'bookstack-backup-encrypted.enc.json',
        encryptedJson,
        password
      );
      expect(jsonPreview.format).toBe('json');
      expect(jsonPreview.validBooks).toHaveLength(1);
      expect(jsonPreview.validBooks[0].title).toBe('El Quijote');

      const encryptedZip = await service.exportEncryptedZipBackup(password);
      expect(service.detectEncryptedBackup(encryptedZip)).toBe(true);

      const zipPreview = await service.decryptBackupFile(
        'bookstack-bundle-encrypted.enc.json',
        encryptedZip,
        password
      );
      expect(zipPreview.format).toBe('zip');
      expect(zipPreview.validBooks).toHaveLength(1);
      expect(zipPreview.validReadingLogs).toHaveLength(1);

      await expect(
        service.decryptBackupFile(
          'bookstack-backup-encrypted.enc.json',
          encryptedJson,
          'WrongPass!'
        )
      ).rejects.toMatchObject({ code: 'INVALID_PASSWORD_OR_CORRUPTED' });
    });

    it('normalizes external JSON and CSV tags/genres aliases into deduplicated Book.genre', async () => {
      const jsonPayload = JSON.stringify([
        {
          title: 'Dune',
          author: 'Frank Herbert',
          totalPages: 412,
          tags: ['#Sci-Fi', 'sci-fi', 'Classic'],
        },
      ]);

      const jsonPreview = service.analyzeImportFile('external.json', jsonPayload);
      expect(jsonPreview.validBooks).toHaveLength(1);
      expect(jsonPreview.validBooks[0].genre).toEqual(['Sci-Fi', 'Classic']);

      const csvPayload =
        'title,author,totalPages,tags\n"Neuromancer","William Gibson",271,"#Cyberpunk; cyberpunk, Sci-Fi"';
      const csvPreview = service.analyzeImportFile('external.csv', csvPayload);
      expect(csvPreview.validBooks).toHaveLength(1);
      expect(csvPreview.validBooks[0].genre).toEqual(['Cyberpunk', 'Sci-Fi']);
    });
  });

  describe('Phase 21.4: Full .ZIP Backup Round-Trip Parity & Hardening', () => {
    it('round-trips full .ZIP bundle including covers, seriesMetadata, goals, preferences, and confirmSuppressions in overwrite and merge modes', async () => {
      const tinyWebpBase64 =
        'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
      booksSignal.set([
        makeBook({
          id: 'zip-rt-1',
          title: 'Elantris',
          author: 'Brandon Sanderson',
          series: { id: 'cosmere', name: 'Cosmere', volumeNumber: 1 },
          coverUrl: tinyWebpBase64,
        }),
      ]);
      logsSignal.set([makeLog({ id: 'zip-log-1', bookId: 'zip-rt-1', pagesRead: 42 })]);
      seriesMetadataSignal.set([
        {
          id: 'saga-cosmere',
          normalizedKey: 'cosmere',
          name: 'Cosmere',
          publicationStatus: 'ongoing',
          notes: 'Fantasy universe',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ]);
      goalsSignal.set({ year: 2026, targetBooks: 36, targetPages: 12000 });
      const confirmDialog = TestBed.inject(ConfirmDialogService);
      confirmDialog.setSuppressed('deleteReadingLog', true);

      const zipBytes = await service.exportZipBundle();

      // Reset all state to verify clean overwrite restoration
      booksSignal.set([]);
      logsSignal.set([]);
      seriesMetadataSignal.set([]);
      goalsSignal.set({ year: 2026, targetBooks: 12, targetPages: 3000 });
      confirmDialog.resetSuppressed();

      const preview = await service.analyzeImportZipFile('full-roundtrip.zip', zipBytes);
      expect(preview.format).toBe('zip');
      expect(preview.validBooks).toHaveLength(1);
      expect(preview.validBooks[0].coverUrl).toMatch(/^data:image\/webp;base64,/);
      expect(preview.validReadingLogs).toHaveLength(1);
      expect(preview.validSeriesMetadata).toHaveLength(1);
      expect(preview.rehydratedCoversCount).toBe(1);
      expect(preview.preferences?.confirmSuppressions).toEqual(['deleteReadingLog']);

      const overwriteResult = await service.executeImport(preview, 'overwrite');
      expect(overwriteResult.booksImported).toBe(1);
      expect(overwriteResult.logsImported).toBe(1);
      expect(overwriteResult.seriesMetadataImported).toBe(1);
      expect(overwriteResult.goalsRestored).toBe(true);
      expect(overwriteResult.preferencesRestored).toBe(true);
      expect(booksSignal()).toHaveLength(1);
      expect(booksSignal()[0].coverUrl).toMatch(/^data:image\/webp;base64,/);
      expect(seriesMetadataSignal()[0].name).toBe('Cosmere');
      expect(goalsSignal().targetBooks).toBe(36);
      expect(confirmDialog.suppressedKeys()).toEqual(['deleteReadingLog']);

      // Verify merge mode also preserves and updates cleanly
      const mergeResult = await service.executeImport(preview, 'merge');
      expect(mergeResult.mode).toBe('merge');
      expect(booksSignal()).toHaveLength(1);
      expect(seriesMetadataSignal()).toHaveLength(1);
    });

    it('resolves covers inside nested ZIP folders and preserves books whose cover file is missing', async () => {
      const { createZipArchive } = await import('../utils/zip-archive.utils');
      const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
      const backupPayload = {
        schemaVersion: 1,
        app: 'BookStack',
        exportedAt: '2026-04-01T00:00:00.000Z',
        books: [
          makeBook({
            id: 'nested-1',
            title: 'Nested Cover Book',
            coverUrl: 'covers/nested-1.png',
          }),
          makeBook({
            id: 'missing-cover-1',
            title: 'Missing Cover Book',
            coverUrl: 'covers/missing-cover-1.webp',
          }),
        ],
        readingLogs: [],
        seriesMetadata: [],
      };

      const zipBytes = createZipArchive([
        { path: 'my-backup/backup.json', data: JSON.stringify(backupPayload) },
        { path: 'my-backup/covers/nested-1.png', data: pngBytes },
      ]);

      const preview = await service.analyzeImportZipFile('nested.zip', zipBytes);
      expect(preview.invalidBooksCount).toBe(0);
      expect(preview.validBooks).toHaveLength(2);
      expect(preview.rehydratedCoversCount).toBe(1);

      const nestedBook = preview.validBooks.find((b) => b.id === 'nested-1');
      const missingCoverBook = preview.validBooks.find((b) => b.id === 'missing-cover-1');
      expect(nestedBook?.coverUrl).toMatch(/^data:image\/png;base64,/);
      expect(missingCoverBook?.coverUrl).toBeUndefined();
    });
  });

  describe('Phase 22A.5: eBook ZIP Backup Parity & Structured Library Export', () => {
    it('exports eBook binaries in full .ZIP bundle when includeEbooks is true and round-trips in overwrite and merge modes', async () => {
      const ebookStorage = TestBed.inject(EbookStorageService);
      const book1 = makeBook({
        id: 'book-epub-1',
        title: 'El camino de los reyes',
        author: 'Brandon Sanderson',
        ebook: {
          format: 'epub',
          fileName: 'camino.epub',
          sizeBytes: 4,
          uploadedAt: '2026-12-01T10:00:00.000Z',
        },
      });
      booksSignal.set([book1]);

      const epubBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x01, 0x02]);
      await ebookStorage.saveFile({
        bookId: 'book-epub-1',
        fileName: 'camino.epub',
        mimeType: 'application/epub+zip',
        format: 'epub',
        sizeBytes: epubBytes.byteLength,
        uploadedAt: '2026-12-01T10:00:00.000Z',
        blob: new Blob([epubBytes], { type: 'application/epub+zip' }),
      });

      const zipBytes = await service.exportZipBundle({ includeEbooks: true });
      const entries = await readZipArchive(zipBytes);
      expect(entries.has('ebooks/book-epub-1.epub')).toBe(true);
      expect(entries.get('ebooks/book-epub-1.epub')).toEqual(epubBytes);

      // Clear local state before overwrite restore
      booksSignal.set([]);
      await ebookStorage.clearAll();
      expect(ebookStorage.fileCount()).toBe(0);

      const preview = await service.analyzeImportZipFile('bundle-with-ebooks.zip', zipBytes);
      expect(preview.ebookFilesCount).toBe(1);
      expect(preview.ebookTotalBytes).toBe(epubBytes.byteLength);

      const overwriteResult = await service.executeImport(preview, 'overwrite');
      expect(overwriteResult.ebooksImported).toBe(1);
      expect(ebookStorage.fileCount()).toBe(1);
      const restored = await ebookStorage.getFile('book-epub-1');
      expect(restored?.fileName).toBe('camino.epub');

      // Merge mode preserves existing local binary if already attached
      const customLocalBytes = new Uint8Array([9, 9, 9]);
      await ebookStorage.saveFile({
        bookId: 'book-epub-1',
        fileName: 'local-custom.epub',
        mimeType: 'application/epub+zip',
        format: 'epub',
        sizeBytes: customLocalBytes.byteLength,
        uploadedAt: '2026-12-02T10:00:00.000Z',
        blob: new Blob([customLocalBytes], { type: 'application/epub+zip' }),
      });

      const mergeResult = await service.executeImport(preview, 'merge');
      expect(mergeResult.ebooksImported).toBe(0);
      expect((await ebookStorage.getFile('book-epub-1'))?.fileName).toBe('local-custom.epub');
    });

    it('exports encrypted .ZIP backup with eBook binaries and decrypts through analyzeImportFile', async () => {
      const ebookStorage = TestBed.inject(EbookStorageService);
      booksSignal.set([
        makeBook({ id: 'enc-ebook-1', title: 'Elantris', author: 'Brandon Sanderson' }),
      ]);
      await ebookStorage.saveFile({
        bookId: 'enc-ebook-1',
        fileName: 'elantris.epub',
        mimeType: 'application/epub+zip',
        format: 'epub',
        sizeBytes: 3,
        uploadedAt: '2026-12-01T10:00:00.000Z',
        blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'application/epub+zip' }),
      });

      const encryptedJson = await service.exportEncryptedZipBackup('Secret!1234', {
        includeEbooks: true,
      });
      const preview = await service.decryptBackupFile(
        'encrypted-with-ebooks.enc.json',
        encryptedJson,
        'Secret!1234'
      );

      expect(preview.format).toBe('zip');
      expect(preview.ebookFilesCount).toBe(1);
      expect(preview.ebookTotalBytes).toBe(3);
    });

    it('exports structured eBook library ZIP organized by Author and Saga without JSON noise', async () => {
      const ebookStorage = TestBed.inject(EbookStorageService);
      booksSignal.set([
        makeBook({
          id: 'saga-1',
          title: 'El camino de los reyes',
          author: 'Brandon Sanderson',
          series: { id: 's1', name: 'El Archivo de las Tormentas', volumeNumber: 1 },
        }),
        makeBook({
          id: 'standalone-1',
          title: 'Elantris',
          author: 'Brandon Sanderson',
        }),
      ]);

      await ebookStorage.saveFile({
        bookId: 'saga-1',
        fileName: 'way.epub',
        mimeType: 'application/epub+zip',
        format: 'epub',
        sizeBytes: 2,
        uploadedAt: '2026-12-01T10:00:00.000Z',
        blob: new Blob([new Uint8Array([11, 22])], { type: 'application/epub+zip' }),
      });
      await ebookStorage.saveFile({
        bookId: 'standalone-1',
        fileName: 'elantris.azw3',
        mimeType: 'application/vnd.amazon.ebook',
        format: 'azw3',
        sizeBytes: 2,
        uploadedAt: '2026-12-01T10:00:00.000Z',
        blob: new Blob([new Uint8Array([33, 44])], { type: 'application/vnd.amazon.ebook' }),
      });

      const libraryZip = await service.exportStructuredEbooksZip();
      const entries = await readZipArchive(libraryZip);

      expect(Array.from(entries.keys()).sort()).toEqual([
        'Brandon Sanderson/El Archivo de las Tormentas/01 - El camino de los reyes.epub',
        'Brandon Sanderson/Elantris.azw3',
      ]);
      expect(entries.has('backup.json')).toBe(false);
    });

    it('preserves previous books and eBook binaries if overwrite import fails mid-eBook-write', async () => {
      const ebookStorage = TestBed.inject(EbookStorageService);
      booksSignal.set([makeBook({ id: 'prev-book', title: 'Previous Book' })]);
      await ebookStorage.saveFile({
        bookId: 'prev-book',
        fileName: 'prev.epub',
        mimeType: 'application/epub+zip',
        format: 'epub',
        sizeBytes: 3,
        uploadedAt: '2026-12-01T10:00:00.000Z',
        blob: new Blob([new Uint8Array([7, 8, 9])], { type: 'application/epub+zip' }),
      });

      const incomingZip = await service.exportZipBundle({ includeEbooks: true });
      const preview = await service.analyzeImportZipFile('incoming.zip', incomingZip);
      // Replace preview books with a new book and stage a new eBook
      preview.validBooks = [makeBook({ id: 'new-book', title: 'Incoming Book' })];
      preview.stagedEbooks = [
        {
          bookId: 'new-book',
          fileName: 'new.epub',
          mimeType: 'application/epub+zip',
          format: 'epub',
          sizeBytes: 4,
          uploadedAt: '2026-12-10T10:00:00.000Z',
          bytes: new Uint8Array([1, 2, 3, 4]),
        },
      ];

      vi.spyOn(ebookStorage, 'saveManyFiles').mockRejectedValueOnce(
        new Error('STORAGE_QUOTA_EXCEEDED')
      );

      await expect(service.executeImport(preview, 'overwrite')).rejects.toThrow(
        'STORAGE_QUOTA_EXCEEDED'
      );

      expect(booksSignal().map((b) => b.id)).toEqual(['prev-book']);
      expect(ebookStorage.hasFile('prev-book')).toBe(true);
    });
  });

  describe('Phase 23C.1: IndexedDB v5 bookCovers Blob Store Parity', () => {
    it('exports idb-cover:// books directly from bookCovers blobs in .ZIP bundles and includes blob stats in breakdown', async () => {
      const { CoverBlobService } = await import('../../../core/services/cover-blob.service');
      const coverBlobService = TestBed.inject(CoverBlobService);
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const pngBlob = new Blob([pngBytes], { type: 'image/png' });

      vi.spyOn(coverBlobService, 'getCoverRecord').mockResolvedValue({
        bookId: 'idb-book-1',
        blob: pngBlob,
        mimeType: 'image/png',
        sizeBytes: pngBytes.byteLength,
        updatedAt: '2026-12-13T10:00:00.000Z',
      });
      vi.spyOn(coverBlobService, 'getCoverStorageStats').mockResolvedValue({
        count: 1,
        totalBytes: 2048,
      });

      booksSignal.set([makeBook({ id: 'idb-book-1', coverUrl: 'idb-cover://idb-book-1' })]);

      const breakdown = await service.computeStorageBreakdown();
      expect(breakdown.coversCount).toBe(1);
      expect(breakdown.coversBase64Bytes).toBe(2048);

      const zipBytes = await service.exportZipBundle();
      const preview = await service.analyzeImportZipFile('idb-covers.zip', zipBytes);
      expect(preview.rehydratedCoversCount).toBe(1);
      expect(preview.validBooks[0].coverUrl).toMatch(/^data:image\/png;base64,/);
    });
  });

  describe('Phase 25B.2: ReadingAnnotations Portability & Factory Reset', () => {
    it('round-trips readingAnnotations in JSON and .ZIP backups and clears them on factoryResetAllData', async () => {
      const annotation: ReadingAnnotation = {
        id: 'ann-1',
        bookId: 'book-1',
        type: 'quote',
        content: 'En un lugar de la Mancha',
        pageNumber: 1,
        createdAt: '2026-03-01T10:00:00.000Z',
        updatedAt: '2026-03-01T10:00:00.000Z',
      };
      annotationsSignal.set([annotation]);

      const jsonRaw = await service.exportJsonBackup();
      const zipBytes = await service.exportZipBundle();

      await service.factoryResetAllData();
      expect(annotationsSignal()).toEqual([]);

      const jsonPreview = service.analyzeImportFile('backup.json', jsonRaw);
      expect(jsonPreview.validAnnotations).toEqual([annotation]);
      const jsonResult = await service.executeImport(jsonPreview, 'overwrite');
      expect(jsonResult.annotationsImported).toBe(1);
      expect(annotationsSignal()).toEqual([annotation]);

      annotationsSignal.set([]);
      const zipPreview = await service.analyzeImportZipFile('backup.zip', zipBytes);
      expect(zipPreview.validAnnotations).toEqual([annotation]);
      await service.executeImport(zipPreview, 'merge');
      expect(annotationsSignal()).toEqual([annotation]);
    });

    it('imports legacy JSON backups omitting annotations without errors', async () => {
      const legacyPayload = JSON.stringify({
        schemaVersion: 1,
        app: 'BookStack',
        exportedAt: '2026-01-10T00:00:00.000Z',
        books: [makeBook({ id: 'legacy-book', title: 'Legacy Book' })],
        readingLogs: [],
      });

      const preview = service.analyzeImportFile('legacy.json', legacyPayload);
      expect(preview.validAnnotations).toEqual([]);
      const result = await service.executeImport(preview, 'overwrite');
      expect(result.booksImported).toBe(1);
      expect(result.annotationsImported).toBe(0);
      expect(annotationsSignal()).toEqual([]);
    });
  });

  describe('Phase 27B portability parity (readHistory, shelves, loan)', () => {
    it('round-trips readHistory, shelves, and loan losslessly via JSON and ZIP across overwrite and merge', async () => {
      const richBook = makeBook({
        id: 'book-27b-rich',
        title: 'Dune',
        author: 'Frank Herbert',
        status: 'reading',
        currentPage: 120,
        totalPages: 688,
        shelves: ['Sci-Fi', 'Favorites'],
        loan: {
          borrower: 'Elena',
          lentDate: '2026-04-01',
          notes: 'Hardcover copy',
        },
        readHistory: [
          {
            id: 'reread-1',
            startDate: '2024-02-01',
            finishDate: '2024-02-20',
            rating: 10,
            notes: 'First read',
          },
        ],
      });

      booksSignal.set([richBook]);

      const jsonRaw = await service.exportJsonBackup();
      const zipBytes = await service.exportZipBundle({ includeEbooks: false });

      await service.factoryResetAllData();
      expect(booksSignal()).toEqual([]);

      const jsonPreview = service.analyzeImportFile('backup.json', jsonRaw);
      expect(jsonPreview.invalidBooksCount).toBe(0);
      await service.executeImport(jsonPreview, 'overwrite');
      expect(booksSignal()[0]).toMatchObject({
        id: 'book-27b-rich',
        shelves: ['Sci-Fi', 'Favorites'],
        loan: { borrower: 'Elena', lentDate: '2026-04-01', notes: 'Hardcover copy' },
        readHistory: richBook.readHistory,
      });

      booksSignal.set([]);
      const zipPreview = await service.analyzeImportZipFile('backup.zip', zipBytes);
      expect(zipPreview.invalidBooksCount).toBe(0);
      await service.executeImport(zipPreview, 'merge');
      expect(booksSignal()[0]).toMatchObject({
        id: 'book-27b-rich',
        shelves: ['Sci-Fi', 'Favorites'],
        loan: { borrower: 'Elena', lentDate: '2026-04-01', notes: 'Hardcover copy' },
        readHistory: richBook.readHistory,
      });
    });

    it('round-trips shelves and loan fields losslessly in native CSV export/import', () => {
      const lentBook = makeBook({
        id: 'book-27b-csv',
        title: 'Foundation',
        author: 'Isaac Asimov',
        shelves: ['Classics', 'TBR'],
        loan: {
          borrower: 'Marcos',
          lentDate: '2026-04-10',
          notes: 'Signed edition',
        },
      });

      booksSignal.set([lentBook]);
      const csv = service.exportCsvCatalog();
      expect(csv).toContain('shelves,lentTo,lentDate,lentNotes');

      const preview = service.analyzeImportFile('catalog.csv', csv);
      expect(preview.invalidBooksCount).toBe(0);
      expect(preview.validBooks[0].shelves).toEqual(['Classics', 'TBR']);
      expect(preview.validBooks[0].loan).toEqual({
        borrower: 'Marcos',
        lentDate: '2026-04-10',
        notes: 'Signed edition',
      });
    });
  });

  describe('BackgroundTaskService lifecycle integration', () => {
    it('tracks a single backup task for exportZipBundle, respects suppressBackgroundTask, and avoids duplicates for encrypted ZIP', async () => {
      const backgroundTasks = TestBed.inject(BackgroundTaskService);
      booksSignal.set([makeBook({ id: 'b-task-1', title: 'Dune', author: 'Frank Herbert' })]);

      await service.exportZipBundle({}, { suppressBackgroundTask: true });
      expect(backgroundTasks.tasks()).toHaveLength(0);

      await service.exportZipBundle();
      expect(backgroundTasks.tasks()).toHaveLength(1);
      expect(backgroundTasks.tasks()[0].category).toBe('backup');
      expect(backgroundTasks.tasks()[0].status).toBe('completed');

      backgroundTasks.clearFinished();
      await service.exportEncryptedZipBackup('secret-passphrase-123');
      expect(backgroundTasks.tasks()).toHaveLength(1);
      expect(backgroundTasks.tasks()[0].category).toBe('backup');
      expect(backgroundTasks.tasks()[0].status).toBe('completed');
    });

    it('tracks an import task for executeImport with summary counts', async () => {
      const backgroundTasks = TestBed.inject(BackgroundTaskService);
      const preview = service.analyzeImportFile(
        'books.json',
        JSON.stringify([makeBook({ id: 'b-imp-1', title: 'Foundation', author: 'Isaac Asimov' })])
      );

      await service.executeImport(preview, 'merge');
      expect(backgroundTasks.tasks()).toHaveLength(1);
      expect(backgroundTasks.tasks()[0].category).toBe('import');
      expect(backgroundTasks.tasks()[0].status).toBe('completed');
      expect(backgroundTasks.tasks()[0].subtitle).toContain('1');
    });
  });
});
