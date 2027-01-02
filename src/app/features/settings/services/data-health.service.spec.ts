import { OrphanCleanupPlan } from '@core/utils/storage-adapter-orphan-cleanup.utils';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '../../../core/i18n/i18n.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { CoverBlobService } from '../../../core/services/cover-blob.service';
import { CoverColorService } from '../../../core/services/cover-color.service';
import { StorageAdapterService } from '../../../core/services/storage-adapter.service';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { SeriesMetadata } from '@domain/series/models/series.model';
import { SeriesService } from '@domain/series/services/series.service';
import { DataHealthService } from './data-health.service';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'El camino de los reyes',
    author: 'Brandon Sanderson',
    totalPages: 1200,
    currentPage: 1200,
    status: 'completed',
    publicationYear: 2010,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeLog(overrides: Partial<ReadingLog> = {}): ReadingLog {
  return {
    id: 'log-1',
    bookId: 'book-1',
    date: '2025-02-10',
    pagesRead: 40,
    createdAt: '2025-02-10T10:00:00.000Z',
    ...overrides,
  };
}

describe('DataHealthService', () => {
  let service: DataHealthService;
  let booksSignal: ReturnType<typeof signal<Book[]>>;
  let logsSignal: ReturnType<typeof signal<ReadingLog[]>>;
  let annotationsSignal: ReturnType<typeof signal<ReadingAnnotation[]>>;
  let metadataSignal: ReturnType<typeof signal<SeriesMetadata[]>>;
  let deleteManyAnnotationsMock: ReturnType<typeof vi.fn>;
  const commitOrphansMock =
    vi.fn<
      (
        plan: OrphanCleanupPlan
      ) => Promise<{
        ebookIds: string[];
        audiobookIds: string[];
        coverIds: string[];
        annotationIds: string[];
        protectedBookIds: string[];
      } | null>
    >();
  const revokeCoverMock = vi.fn<(id: string) => void>();

  const updateBookMock = vi.fn<(id: string, book: Book) => Promise<void>>();
  const updateManyMock = vi.fn<(books: Book[]) => Promise<boolean>>();
  const removeBookMock = vi.fn<(id: string) => Promise<void>>();
  const removeManyMock = vi.fn<(ids: string[]) => Promise<void>>();
  const updateLogMock = vi.fn<(id: string, log: ReadingLog) => Promise<void>>();
  const updateManyLogsMock = vi.fn<(logs: ReadingLog[]) => Promise<boolean>>();
  const confirmMock = vi.fn<() => Promise<boolean>>();
  const persistRepairsMock = vi.fn<() => Promise<boolean>>();
  const replaceBooksMock = vi.fn<() => Promise<void>>();
  const replaceLogsMock = vi.fn<() => Promise<void>>();
  const listEbookFileSizesMock =
    vi.fn<() => Promise<Array<{ bookId: string; sizeBytes: number }>>>();
  const listEbookFileInfosMock =
    vi.fn<() => Promise<Array<{ bookId: string; sizeBytes: number }>>>();
  const listAudiobookFileSizesMock =
    vi.fn<() => Promise<Array<{ bookId: string; sizeBytes: number }>>>();
  const listAudiobookMetadataMock =
    vi.fn<() => Promise<Array<{ bookId: string; totalSizeBytes: number }>>>();
  const deleteManyAudiobooksMock = vi.fn<(bookIds: string[]) => Promise<void>>();
  const listBookCoverSizesMock =
    vi.fn<() => Promise<Array<{ bookId: string; sizeBytes: number }>>>();
  const deleteManyEbookFilesMock = vi.fn<(bookIds: string[]) => Promise<void>>();
  const cleanupEbookOrphansMock = vi.fn<(validBookIds: Set<string>) => Promise<number>>();
  const deleteManyCoversMock = vi.fn<(bookIds: string[]) => Promise<void>>();
  const getCachedTintKeysMock = vi.fn<() => string[]>();
  const pruneOrphanTintKeysMock = vi.fn<(validBookIds: ReadonlySet<string>) => number>();

  beforeEach(() => {
    vi.clearAllMocks();
    booksSignal = signal<Book[]>([]);
    logsSignal = signal<ReadingLog[]>([]);
    metadataSignal = signal<SeriesMetadata[]>([]);

    updateBookMock.mockResolvedValue(undefined);
    updateManyMock.mockResolvedValue(true);
    removeBookMock.mockResolvedValue(undefined);
    removeManyMock.mockResolvedValue(undefined);
    updateLogMock.mockResolvedValue(undefined);
    updateManyLogsMock.mockResolvedValue(true);
    confirmMock.mockResolvedValue(true);
    persistRepairsMock.mockResolvedValue(true);
    replaceBooksMock.mockResolvedValue(undefined);
    replaceLogsMock.mockResolvedValue(undefined);
    commitOrphansMock.mockImplementation(async (plan) => ({
      ebookIds: plan.ebookIds,
      audiobookIds: plan.audiobookIds,
      coverIds: plan.coverIds,
      annotationIds: plan.annotations.map((item) => item.id),
      protectedBookIds: [],
    }));
    listEbookFileSizesMock.mockResolvedValue([]);
    listEbookFileInfosMock.mockResolvedValue([]);
    listAudiobookFileSizesMock.mockResolvedValue([]);
    listAudiobookMetadataMock.mockResolvedValue([]);
    deleteManyAudiobooksMock.mockResolvedValue(undefined);
    listBookCoverSizesMock.mockResolvedValue([]);
    deleteManyEbookFilesMock.mockResolvedValue(undefined);
    cleanupEbookOrphansMock.mockResolvedValue(0);
    deleteManyCoversMock.mockResolvedValue(undefined);
    getCachedTintKeysMock.mockReturnValue([]);
    pruneOrphanTintKeysMock.mockReturnValue(0);
    annotationsSignal = signal<ReadingAnnotation[]>([]);
    deleteManyAnnotationsMock = vi.fn().mockResolvedValue(0);

    TestBed.configureTestingModule({
      providers: [
        DataHealthService,
        {
          provide: BooksService,
          useValue: {
            books: booksSignal.asReadonly(),
            replaceAll: replaceBooksMock,
            update: updateBookMock,
            updateMany: updateManyMock,
            remove: removeBookMock,
            removeMany: removeManyMock,
          },
        },
        {
          provide: ReadingLogService,
          useValue: {
            readingLogs: logsSignal.asReadonly(),
            replaceAll: replaceLogsMock,
            update: updateLogMock,
            updateMany: updateManyLogsMock,
          },
        },
        {
          provide: ReadingAnnotationsService,
          useValue: {
            annotations: annotationsSignal.asReadonly(),
            ensureInitialized: async () => undefined,
            replaceAll: async (items: ReadingAnnotation[]) => {
              annotationsSignal.set(items);
              return true;
            },
            deleteMany: deleteManyAnnotationsMock,
          },
        },
        {
          provide: SeriesService,
          useValue: {
            metadata: metadataSignal.asReadonly(),
          },
        },
        {
          provide: ConfirmDialogService,
          useValue: {
            confirm: confirmMock,
          },
        },
        {
          provide: StorageAdapterService,
          useValue: {
            persistHealthRepairs: persistRepairsMock,
            commitOrphanCleanup: commitOrphansMock,
            listEbookFileSizes: listEbookFileSizesMock,
            listEbookFileInfos: listEbookFileInfosMock,
            listAudiobookFileSizes: listAudiobookFileSizesMock,
            listAudiobookMetadata: listAudiobookMetadataMock,
            deleteManyAudiobooks: deleteManyAudiobooksMock,
            listBookCoverSizes: listBookCoverSizesMock,
            deleteManyEbookFiles: deleteManyEbookFilesMock,
          },
        },
        {
          provide: EbookStorageService,
          useValue: {
            cleanupOrphans: cleanupEbookOrphansMock,
            ebookIndex: signal(new Map()),
            ensureInitialized: async () => undefined,
          },
        },
        {
          provide: CoverBlobService,
          useValue: {
            deleteManyCovers: deleteManyCoversMock,
            revokeCoverUrl: revokeCoverMock,
          },
        },
        {
          provide: CoverColorService,
          useValue: {
            getCachedKeys: getCachedTintKeysMock,
            pruneOrphanKeys: pruneOrphanTintKeysMock,
          },
        },
      ],
    });

    TestBed.inject(I18nService).setLocale('es');
    service = TestBed.inject(DataHealthService);
  });

  it('reports 100% healthy when library has no anomalies', () => {
    booksSignal.set([makeBook()]);
    logsSignal.set([makeLog()]);

    const report = service.report();
    expect(report.totalIssuesCount).toBe(0);
    expect(report.autoFixableCount).toBe(0);
    expect(report.healthScorePercent).toBe(100);
  });

  it('detects and fixes temporal anomalies (2925 year, inverted dates, anomalous log date)', async () => {
    const anomalousBook = makeBook({
      id: 'b-temp',
      publicationYear: 2925,
      startDate: '2925-04-12',
      endDate: '2024-03-01',
    });
    const invertedBook = makeBook({
      id: 'b-inv',
      startDate: '2025-06-15',
      endDate: '2025-05-01',
    });
    const anomalousLog = makeLog({
      id: 'l-temp',
      bookId: 'b-inv',
      date: '2925-05-10',
    });

    booksSignal.set([anomalousBook, invertedBook]);
    logsSignal.set([anomalousLog]);

    const report = service.report();
    const temporal = report.issuesByCategory['temporal-anomaly'];
    expect(temporal.length).toBe(5);
    expect(temporal.every((issue) => issue.canAutoFix)).toBe(true);

    expect(await service.applyIssueFix('temporal-book-pubyear:b-temp')).toBe(true);
    expect(updateBookMock).toHaveBeenCalledWith(
      'b-temp',
      expect.objectContaining({ publicationYear: 2025 })
    );

    expect(await service.applyIssueFix('temporal-book-startdate:b-temp')).toBe(true);
    expect(updateBookMock).toHaveBeenCalledWith(
      'b-temp',
      expect.objectContaining({ startDate: '2025-04-12' })
    );

    expect(await service.applyIssueFix('temporal-book-inverted:b-inv')).toBe(true);
    expect(updateBookMock).toHaveBeenCalledWith(
      'b-inv',
      expect.objectContaining({ startDate: '2025-05-01', endDate: '2025-06-15' })
    );

    expect(await service.applyIssueFix('temporal-log-date:l-temp')).toBe(true);
    expect(updateLogMock).toHaveBeenCalledWith(
      'l-temp',
      expect.objectContaining({ date: '2025-05-10' })
    );
  });

  it('detects progress mismatches and distinguishes auto-fixable vs manual issues', async () => {
    const completedBehind = makeBook({
      id: 'b-behind',
      status: 'completed',
      totalPages: 500,
      currentPage: 320,
    });
    const placeholderBook = makeBook({
      id: 'b-placeholder',
      status: 'completed',
      totalPages: 1,
      currentPage: 1,
    });
    const pendingWithProgress = makeBook({
      id: 'b-pending',
      status: 'pending',
      totalPages: 400,
      currentPage: 45,
    });

    booksSignal.set([completedBehind, placeholderBook, pendingWithProgress]);

    const progressIssues = service.report().issuesByCategory['progress-mismatch'];
    expect(progressIssues.length).toBe(3);

    const placeholderIssue = progressIssues.find(
      (i) => i.id === 'progress-completed-placeholder:b-placeholder'
    );
    expect(placeholderIssue?.canAutoFix).toBe(false);
    expect(await service.applyIssueFix('progress-completed-placeholder:b-placeholder')).toBe(false);

    expect(await service.applyIssueFix('progress-completed-pages:b-behind')).toBe(true);
    expect(updateBookMock).toHaveBeenCalledWith(
      'b-behind',
      expect.objectContaining({ currentPage: 500 })
    );

    expect(await service.applyIssueFix('progress-pending-progress:b-pending')).toBe(true);
    expect(updateBookMock).toHaveBeenCalledWith(
      'b-pending',
      expect.objectContaining({ status: 'reading' })
    );
  });

  it('detects probable duplicates by ISBN and title+author and removes redundant copy only after confirmation', async () => {
    const completeIsbnBook = makeBook({
      id: 'b-isbn-best',
      isbn: '978-84-666-5766-2',
      coverUrl: 'data:image/png;base64,abc',
      totalPages: 1200,
      currentPage: 1200,
    });
    const sparseIsbnDuplicate = makeBook({
      id: 'b-isbn-dup',
      isbn: '9788466657662',
      totalPages: 0,
      currentPage: 0,
    });
    const titleAuthorA = makeBook({
      id: 'b-ta-1',
      title: 'Dune',
      author: 'Frank Herbert',
      coverUrl: 'data:image/png;base64,dune',
    });
    const titleAuthorB = makeBook({
      id: 'b-ta-2',
      title: '  dune ',
      author: 'frank herbert',
      totalPages: 1,
      currentPage: 0,
    });

    booksSignal.set([sparseIsbnDuplicate, completeIsbnBook, titleAuthorB, titleAuthorA]);

    const dupIssues = service.report().issuesByCategory['duplicate-book'];
    expect(dupIssues.length).toBe(2);
    expect(dupIssues.every((i) => !i.canAutoFix)).toBe(true);

    const isbnIssue = dupIssues.find((i) => i.id.startsWith('duplicate-book:isbn:'));
    expect(isbnIssue?.affectedBookIds).toEqual(['b-isbn-best', 'b-isbn-dup']);

    confirmMock.mockResolvedValueOnce(false);
    expect(await service.applyIssueFix(isbnIssue!.id)).toBe(false);
    expect(removeManyMock).not.toHaveBeenCalled();

    logsSignal.set([
      makeLog({ id: 'log-dup-1', bookId: 'b-isbn-dup', pagesRead: 25 }),
      makeLog({ id: 'log-keep-1', bookId: 'b-isbn-best', pagesRead: 50 }),
    ]);

    confirmMock.mockResolvedValueOnce(true);
    expect(await service.applyIssueFix(isbnIssue!.id)).toBe(true);
    expect(updateManyLogsMock).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'log-dup-1', bookId: 'b-isbn-best' }),
    ]);
    expect(removeManyMock).toHaveBeenCalledWith(['b-isbn-dup']);
  });

  it('detects fragmented saga names and missing volume numbers and unifies saga names', async () => {
    const vol1 = makeBook({
      id: 'b-s1',
      series: { id: 'saga-1', name: 'El Archivo de las Tormentas', volumeNumber: 1 },
    });
    const vol2 = makeBook({
      id: 'b-s2',
      series: { id: 'saga-1', name: 'el archivo de las tormentas ', volumeNumber: 2 },
    });
    const volMissing = makeBook({
      id: 'b-s3',
      series: { id: 'saga-1', name: 'El Archivo de las Tormentas' },
    });

    booksSignal.set([vol1, vol2, volMissing]);

    const sagaIssues = service.report().issuesByCategory['fragmented-saga'];
    expect(sagaIssues.length).toBe(2);

    const nameIssue = sagaIssues.find((i) => i.id.startsWith('saga-fragmented-name:'));
    expect(nameIssue?.canAutoFix).toBe(true);
    expect(nameIssue?.suggestedValueLabel).toBe('El Archivo de las Tormentas');

    expect(await service.applyIssueFix(nameIssue!.id)).toBe(true);
    expect(updateManyMock).toHaveBeenCalledWith([
      expect.objectContaining({
        id: 'b-s2',
        series: { id: 'saga-1', name: 'El Archivo de las Tormentas', volumeNumber: 2 },
      }),
    ]);
  });

  it('applies all auto-fixable issues after confirmation and skips manual ones', async () => {
    booksSignal.set([
      makeBook({ id: 'b1', publicationYear: 2925 }),
      makeBook({ id: 'b2', status: 'completed', totalPages: 1, currentPage: 1 }),
    ]);

    confirmMock.mockResolvedValueOnce(false);
    expect(await service.applyAllAutoFixes()).toBe(0);
    expect(updateManyMock).not.toHaveBeenCalled();

    confirmMock.mockResolvedValueOnce(true);
    expect(await service.applyAllAutoFixes()).toBe(1);
    expect(updateManyMock).toHaveBeenCalledTimes(1);
  });

  it('commits mixed book and log repairs together and leaves signals unchanged on failure', async () => {
    booksSignal.set([makeBook({ id: 'b1', publicationYear: 2925 })]);
    logsSignal.set([makeLog({ id: 'l1', bookId: 'b1', date: '2925-02-10' })]);
    persistRepairsMock.mockResolvedValueOnce(false);
    expect(await service.applyAllAutoFixes()).toBe(0);
    expect(replaceBooksMock).not.toHaveBeenCalled();
    expect(replaceLogsMock).not.toHaveBeenCalled();
    expect(updateManyMock).not.toHaveBeenCalled();
    expect(updateManyLogsMock).not.toHaveBeenCalled();
    expect(await service.applyAllAutoFixes()).toBe(2);
    expect(persistRepairsMock).toHaveBeenLastCalledWith(
      [expect.objectContaining({ id: 'b1', publicationYear: 2025 })],
      [expect.objectContaining({ id: 'l1', date: '2025-02-10' })]
    );
    expect(replaceBooksMock).toHaveBeenCalledOnce();
    expect(replaceLogsMock).toHaveBeenCalledOnce();
  });

  it('detects orphan ebookFiles, ebookMetadata, bookCovers, and CoverColorService keys and purges them in 1 click', async () => {
    booksSignal.set([makeBook({ id: 'book-1' })]);
    listEbookFileSizesMock.mockResolvedValue([
      { bookId: 'book-1', sizeBytes: 1000 },
      { bookId: 'orphan-ebook', sizeBytes: 4096 },
    ]);
    listEbookFileInfosMock.mockResolvedValue([{ bookId: 'orphan-meta', sizeBytes: 2048 }]);
    listBookCoverSizesMock.mockResolvedValue([
      { bookId: 'book-1', sizeBytes: 500 },
      { bookId: 'orphan-cover', sizeBytes: 1024 },
    ]);
    getCachedTintKeysMock.mockReturnValue(['book-1:fallback', 'orphan-tint:12:abc:xyz']);

    await service.refreshOrphanAssets();

    const orphanIssues = service.report().issuesByCategory['orphan-asset'];
    expect(orphanIssues).toHaveLength(1);
    expect(orphanIssues[0].canAutoFix).toBe(true);
    expect(orphanIssues[0].reclaimedBytes).toBe(4096 + 2048 + 1024 + 64);

    listEbookFileSizesMock.mockResolvedValue([{ bookId: 'book-1', sizeBytes: 1000 }]);
    listEbookFileInfosMock.mockResolvedValue([]);
    listBookCoverSizesMock.mockResolvedValue([{ bookId: 'book-1', sizeBytes: 500 }]);
    getCachedTintKeysMock.mockReturnValue(['book-1:fallback']);

    const fixed = await service.applyIssueFix(orphanIssues[0].id);
    expect(fixed).toBe(true);
    expect(commitOrphansMock).toHaveBeenCalledWith(
      expect.objectContaining({
        ebookIds: ['orphan-ebook', 'orphan-meta'],
        coverIds: ['orphan-cover'],
      })
    );
    expect(revokeCoverMock).toHaveBeenCalledWith('orphan-cover');
    expect(pruneOrphanTintKeysMock).toHaveBeenCalledWith(new Set(['book-1']));
    expect(service.lastReclaimedBytes()).toBe(4096 + 2048 + 1024 + 64);
    expect(service.report().issuesByCategory['orphan-asset']).toHaveLength(0);
  });

  it('detects orphan readingAnnotations and purges them in 1 click', async () => {
    booksSignal.set([makeBook({ id: 'book-1' })]);
    annotationsSignal.set([
      {
        id: 'ann-valid',
        bookId: 'book-1',
        type: 'quote',
        content: 'Viaje antes que destino',
        createdAt: '2026-04-01T10:00:00.000Z',
        updatedAt: '2026-04-01T10:00:00.000Z',
      },
      {
        id: 'ann-orphan',
        bookId: 'deleted-book-99',
        type: 'note',
        content: 'Nota huérfana',
        createdAt: '2026-04-01T10:00:00.000Z',
        updatedAt: '2026-04-01T10:00:00.000Z',
      },
    ]);
    deleteManyAnnotationsMock.mockImplementation(async (ids: readonly string[]) => {
      const idSet = new Set(ids);
      annotationsSignal.update((items) => items.filter((item) => !idSet.has(item.id)));
      return ids.length;
    });

    const orphanIssues = service.report().issuesByCategory['orphan-asset'];
    expect(orphanIssues).toHaveLength(1);
    expect(orphanIssues[0].id).toBe('orphan-annotations-cleanup');
    expect(orphanIssues[0].canAutoFix).toBe(true);

    const fixed = await service.applyIssueFix(orphanIssues[0].id);
    expect(fixed).toBe(true);
    expect(commitOrphansMock).toHaveBeenCalledWith(
      expect.objectContaining({ annotations: [{ id: 'ann-orphan', bookId: 'deleted-book-99' }] })
    );
    expect(annotationsSignal().map((item) => item.id)).toEqual(['ann-valid']);
    expect(service.report().issuesByCategory['orphan-asset']).toHaveLength(0);
  });

  it('leaves indexes, annotations, covers and repaired books untouched when orphan transaction fails', async () => {
    booksSignal.set([makeBook({ id: 'book-1', publicationYear: 2925 })]);
    annotationsSignal.set([
      {
        id: 'orphan',
        bookId: 'missing',
        type: 'note',
        content: 'note',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ]);
    listBookCoverSizesMock.mockResolvedValue([{ bookId: 'missing', sizeBytes: 100 }]);
    await service.refreshOrphanAssets();
    commitOrphansMock.mockResolvedValueOnce(null);
    expect(await service.applyAllAutoFixes()).toBe(0);
    expect(annotationsSignal()).toHaveLength(1);
    expect(revokeCoverMock).not.toHaveBeenCalled();
    expect(pruneOrphanTintKeysMock).not.toHaveBeenCalled();
    expect(replaceBooksMock).not.toHaveBeenCalled();
    expect(service.lastReclaimedBytes()).toBe(0);
  });

  it('detects orphan multi-track audiobookFiles and audiobookMetadata and sums track bytes per book', async () => {
    booksSignal.set([makeBook({ id: 'book-1' })]);
    listAudiobookFileSizesMock.mockResolvedValue([
      { bookId: 'book-1', sizeBytes: 1000 },
      { bookId: 'orphan-audio', sizeBytes: 3000 },
      { bookId: 'orphan-audio', sizeBytes: 5000 },
    ]);
    listAudiobookMetadataMock.mockResolvedValue([
      { bookId: 'orphan-audio-meta', totalSizeBytes: 4096 },
    ]);

    await service.refreshOrphanAssets();
    const orphanIssues = service.report().issuesByCategory['orphan-asset'];
    expect(orphanIssues).toHaveLength(1);
    expect(orphanIssues[0].reclaimedBytes).toBe(3000 + 5000 + 4096);
    expect(orphanIssues[0].description).toContain('Audiolibros: 3');

    listAudiobookFileSizesMock.mockResolvedValue([{ bookId: 'book-1', sizeBytes: 1000 }]);
    listAudiobookMetadataMock.mockResolvedValue([]);

    const fixed = await service.applyIssueFix(orphanIssues[0].id);
    expect(fixed).toBe(true);
    expect(commitOrphansMock).toHaveBeenCalledWith(
      expect.objectContaining({ audiobookIds: ['orphan-audio', 'orphan-audio-meta'] })
    );
    expect(service.report().issuesByCategory['orphan-asset']).toHaveLength(0);
  });
});
