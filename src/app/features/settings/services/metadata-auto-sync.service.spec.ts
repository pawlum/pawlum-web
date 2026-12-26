import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { NetworkStatusService } from '@core/services/network-status.service';
import { BookMetadataService } from '../../books/services/book-metadata.service';
import { ImageOptimizerService } from '../../books/services/image-optimizer.service';
import { CoverEnrichmentService } from './cover-enrichment.service';
import {
  DEFAULT_METADATA_AUTO_SYNC_BATCH_SIZE,
  MetadataAutoSyncService,
  isMetadataAutoSyncDue,
} from './metadata-auto-sync.service';

const DAY_MS = 24 * 60 * 60 * 1000;

function makeIncompleteBook(id: string, title = `Book ${id}`): Book {
  return {
    id,
    title,
    author: 'Test Author',
    format: 'physical',
    status: 'pending',
    totalPages: 0,
    currentPage: 0,
    isbn: '9780141439518',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('isMetadataAutoSyncDue', () => {
  const now = Date.UTC(2026, 11, 15, 12, 0, 0);

  it('returns false when frequency is off', () => {
    expect(isMetadataAutoSyncDue('off', null, now)).toBe(false);
    expect(isMetadataAutoSyncDue('off', new Date(now - 60 * DAY_MS).toISOString(), now)).toBe(
      false
    );
  });

  it('returns true when enabled and never run before or timestamp is invalid', () => {
    expect(isMetadataAutoSyncDue('daily', null, now)).toBe(true);
    expect(isMetadataAutoSyncDue('weekly', 'not-a-date', now)).toBe(true);
  });

  it('enforces 24h daily, 7d weekly, and 30d monthly due windows', () => {
    expect(isMetadataAutoSyncDue('daily', new Date(now - (DAY_MS - 1000)).toISOString(), now)).toBe(
      false
    );
    expect(isMetadataAutoSyncDue('daily', new Date(now - DAY_MS).toISOString(), now)).toBe(true);

    expect(
      isMetadataAutoSyncDue('weekly', new Date(now - (7 * DAY_MS - 1000)).toISOString(), now)
    ).toBe(false);
    expect(isMetadataAutoSyncDue('weekly', new Date(now - 7 * DAY_MS).toISOString(), now)).toBe(
      true
    );

    expect(
      isMetadataAutoSyncDue('monthly', new Date(now - (30 * DAY_MS - 1000)).toISOString(), now)
    ).toBe(false);
    expect(isMetadataAutoSyncDue('monthly', new Date(now - 30 * DAY_MS).toISOString(), now)).toBe(
      true
    );
  });
});

describe('MetadataAutoSyncService', () => {
  let service: MetadataAutoSyncService;
  let booksSignal: ReturnType<typeof signal<Book[]>>;
  let isOnlineSignal: ReturnType<typeof signal<boolean>>;
  let isBusySignal: ReturnType<typeof signal<boolean>>;
  let updateManySpy: ReturnType<typeof vi.fn>;
  let lookupByIsbnSpy: ReturnType<typeof vi.fn>;
  let searchByQuerySpy: ReturnType<typeof vi.fn>;
  let appPreferences: AppPreferencesService;

  beforeEach(() => {
    localStorage.clear();
    booksSignal = signal<Book[]>([makeIncompleteBook('b-1')]);
    isOnlineSignal = signal<boolean>(true);
    isBusySignal = signal<boolean>(false);
    updateManySpy = vi.fn().mockResolvedValue(undefined);
    lookupByIsbnSpy = vi.fn().mockResolvedValue({
      title: 'Enriched Title',
      author: 'Test Author',
      totalPages: 320,
      publicationYear: 2020,
      publisher: 'Penguin',
      synopsis: 'A great synopsis.',
      genre: ['Fiction'],
      source: 'googlebooks',
    });
    searchByQuerySpy = vi.fn().mockResolvedValue([]);

    TestBed.configureTestingModule({
      providers: [
        MetadataAutoSyncService,
        {
          provide: BooksService,
          useValue: {
            books: booksSignal.asReadonly(),
            updateMany: updateManySpy,
          },
        },
        {
          provide: NetworkStatusService,
          useValue: {
            isOnline: isOnlineSignal.asReadonly(),
            isOffline: () => !isOnlineSignal(),
          },
        },
        {
          provide: BookMetadataService,
          useValue: {
            lookupByIsbn: lookupByIsbnSpy,
            searchByQuery: searchByQuerySpy,
            verifyStrictTitleAuthorCandidate: vi.fn().mockReturnValue(null),
            enrichCandidateOnApply: vi.fn().mockImplementation(async (c) => c),
          },
        },
        {
          provide: ImageOptimizerService,
          useValue: {
            optimizeRemoteUrl: vi.fn().mockResolvedValue(null),
          },
        },
        {
          provide: CoverEnrichmentService,
          useValue: {
            isBusy: isBusySignal.asReadonly(),
            missingCoverSummary: () => ({
              booksWithoutCovers: [],
              booksWithIsbn: [],
              booksWithoutIsbn: [],
              incompleteBooks: booksSignal(),
              totalIncomplete: booksSignal().length,
              withValidIsbnCount: 0,
              withoutValidIsbnCount: 0,
              missingPagesCount: 0,
              missingYearCount: 0,
              missingPublisherCount: 0,
              missingIsbnCount: 0,
              missingSynopsisCount: 0,
              missingGenreCount: 0,
            }),
          },
        },
      ],
    });

    appPreferences = TestBed.inject(AppPreferencesService);
    service = TestBed.inject(MetadataAutoSyncService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('skips sync when frequency is off, offlineMode is enabled, or browser is offline', async () => {
    expect(await service.runIfDue()).toBe(0);
    expect(lookupByIsbnSpy).not.toHaveBeenCalled();

    appPreferences.setMetadataAutoSyncFrequency('daily');
    appPreferences.setPreference('offlineMode', true);
    expect(await service.runIfDue()).toBe(0);
    expect(lookupByIsbnSpy).not.toHaveBeenCalled();

    appPreferences.setPreference('offlineMode', false);
    isOnlineSignal.set(false);
    expect(await service.runIfDue()).toBe(0);
    expect(lookupByIsbnSpy).not.toHaveBeenCalled();
  });

  it('skips sync when manual CoverEnrichmentService is busy', async () => {
    appPreferences.setMetadataAutoSyncFrequency('daily');
    isBusySignal.set(true);

    expect(await service.runIfDue()).toBe(0);
    expect(lookupByIsbnSpy).not.toHaveBeenCalled();
  });

  it('caps each background batch at maxBatch (default 10), persists updates, and stamps lastMetadataAutoSyncAt', async () => {
    const manyBooks = Array.from({ length: 15 }, (_, idx) => makeIncompleteBook(`b-${idx + 1}`));
    booksSignal.set(manyBooks);
    appPreferences.setMetadataAutoSyncFrequency('weekly');

    const nowMs = Date.UTC(2026, 11, 15, 14, 0, 0);
    const updatedCount = await service.runIfDue({
      nowMs,
      maxBatch: DEFAULT_METADATA_AUTO_SYNC_BATCH_SIZE,
    });

    expect(updatedCount).toBe(DEFAULT_METADATA_AUTO_SYNC_BATCH_SIZE);
    expect(lookupByIsbnSpy).toHaveBeenCalledTimes(DEFAULT_METADATA_AUTO_SYNC_BATCH_SIZE);
    expect(updateManySpy).toHaveBeenCalledTimes(1);
    expect(updateManySpy.mock.calls[0][0]).toHaveLength(DEFAULT_METADATA_AUTO_SYNC_BATCH_SIZE);
    expect(appPreferences.lastMetadataAutoSyncAt()).toBe(new Date(nowMs).toISOString());
  }, 15000);

  it('tracks an enrichment background task during runIfDue and supports cancellation', async () => {
    const backgroundTasks = TestBed.inject(BackgroundTaskService);
    booksSignal.set([makeIncompleteBook('auto-1'), makeIncompleteBook('auto-2')]);
    appPreferences.setMetadataAutoSyncFrequency('daily');

    const deferred = { resolve: (): void => undefined };
    lookupByIsbnSpy.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          deferred.resolve = () => resolve(null);
        })
    );

    const runPromise = service.runIfDue({ nowMs: Date.UTC(2026, 11, 20) });
    await vi.waitFor(() => {
      expect(backgroundTasks.activeTasks()).toHaveLength(1);
    });
    const active = backgroundTasks.activeTasks()[0];
    expect(active.category).toBe('enrichment');
    expect(active.cancellable).toBe(true);

    backgroundTasks.cancelTask(active.id);
    deferred.resolve();
    await runPromise;

    expect(backgroundTasks.tasks()[0].status).toBe('cancelled');
  });
});
