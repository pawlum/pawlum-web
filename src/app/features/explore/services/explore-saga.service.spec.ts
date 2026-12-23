import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import type { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { SeriesService } from '@domain/series/services/series.service';
import { SeriesMetadataLookupService } from '../../series/services/series-metadata-lookup.service';
import type { ReaderTasteProfile } from '../models/explore-recommendations.model';
import type { ExploreSagaItem } from '../models/explore-saga.model';
import { ExploreSagaService } from './explore-saga.service';

function makeColdStartProfile(): ReaderTasteProfile {
  return {
    totalBooks: 0,
    eligibleBooksCount: 0,
    isColdStart: true,
    topGenres: [],
    favoriteAuthors: [],
    localAuthorCache: [],
    exclusionSet: new Set(),
    signature: 'cold-start',
  };
}

describe('ExploreSagaService', () => {
  const offlineMode = signal(false);
  const booksSignal = signal<Book[]>([]);
  const seriesLookupMock = { lookupSeries: vi.fn() };
  const metadataCacheMock = {
    get: vi.fn(async () => null),
    set: vi.fn(async () => undefined),
  };
  const seriesServiceMock = {
    sagas: signal([]),
    upsertSeriesMetadata: vi.fn(async (payload: { name: string }) => ({
      id: 'series-1',
      name: payload.name,
      normalizedKey: payload.name.toLowerCase(),
      updatedAt: '2026-01-01T00:00:00.000Z',
    })),
  };
  const booksServiceMock = {
    books: booksSignal,
    addMany: vi.fn(async (items: Book[]) => {
      booksSignal.update((curr) => [...curr, ...items]);
      return items;
    }),
    updateMany: vi.fn(async (items: Book[]) => {
      const byId = new Map(items.map((b) => [b.id, b]));
      booksSignal.update((curr) => curr.map((b) => byId.get(b.id) ?? b));
      return true;
    }),
  };

  beforeEach(() => {
    offlineMode.set(false);
    booksSignal.set([]);
    vi.clearAllMocks();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ docs: [], items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    TestBed.configureTestingModule({
      providers: [
        ExploreSagaService,
        {
          provide: AppPreferencesService,
          useValue: {
            offlineMode,
            exploreRefreshFrequency: signal('daily'),
          },
        },
        {
          provide: I18nService,
          useValue: { locale: signal<'es' | 'en'>('es') },
        },
        { provide: MetadataCacheService, useValue: metadataCacheMock },
        { provide: SeriesMetadataLookupService, useValue: seriesLookupMock },
        { provide: SeriesService, useValue: seriesServiceMock },
        { provide: BooksService, useValue: booksServiceMock },
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns offline origin without hitting network when offlineMode is enabled', async () => {
    offlineMode.set(true);
    const service = TestBed.inject(ExploreSagaService);
    const result = await service.searchSagas('Dune');
    expect(result.origin).toBe('offline');
    expect(result.items).toEqual([]);
    expect(seriesLookupMock.lookupSeries).not.toHaveBeenCalled();
  });

  it('searches sagas, caches results in session and IndexedDB, and serves cache hits', async () => {
    seriesLookupMock.lookupSeries.mockResolvedValue({
      status: 'success',
      candidates: [
        {
          id: 'wikidata:Q1',
          source: 'wikidata',
          title: 'Dune',
          authors: ['Frank Herbert'],
          volumes: [{ title: 'Dune', volumeNumber: 1 }],
          matchScore: 95,
        },
      ],
    });

    const service = TestBed.inject(ExploreSagaService);
    const first = await service.searchSagas('Dune');
    expect(first.origin).toBe('network');
    expect(first.items).toHaveLength(1);
    expect(metadataCacheMock.set).toHaveBeenCalledWith(
      'saga',
      'explore-saga:dune',
      expect.any(Array),
      'es',
      expect.any(Number)
    );

    const second = await service.searchSagas('Dune');
    expect(second.origin).toBe('cache');
    expect(seriesLookupMock.lookupSeries).toHaveBeenCalledTimes(1);
  });

  it('loads curated recommended sagas for cold-start profiles', async () => {
    seriesLookupMock.lookupSeries.mockImplementation(async (query: string) => ({
      status: 'success',
      candidates: [
        {
          id: `wikidata:${query}`,
          source: 'wikidata',
          title: query,
          authors: ['Author'],
          volumes: [
            { title: `${query} 1`, volumeNumber: 1 },
            { title: `${query} 2`, volumeNumber: 2 },
          ],
          matchScore: 90,
        },
      ],
    }));

    const service = TestBed.inject(ExploreSagaService);
    const res = await service.loadRecommendedSagas(makeColdStartProfile(), []);
    expect(res.origin).toBe('network');
    expect(res.items.length).toBeGreaterThan(0);
    expect(res.items[0].reason?.kind).toBe('curated');
    expect(metadataCacheMock.set).toHaveBeenCalledWith(
      'explore',
      'sagas:recommended:v2',
      expect.any(Array),
      'es',
      expect.any(Number)
    );
  });

  it('never passes raw genre names to searchSagas and combines author sagas with curated genre sagas', async () => {
    const profile: ReaderTasteProfile = {
      ...makeColdStartProfile(),
      isColdStart: false,
      totalBooks: 10,
      eligibleBooksCount: 10,
      topGenres: [
        { name: 'Misterio', normalizedName: 'misterio', score: 5, bookCount: 5 },
        { name: 'Thriller', normalizedName: 'thriller', score: 4, bookCount: 4 },
      ],
      favoriteAuthors: [
        {
          name: 'Agatha Christie',
          normalizedName: 'agatha christie',
          bookCount: 4,
          completedCount: 4,
          ratedCount: 4,
          averageRating: 4.5,
          score: 4,
          isFavorite: true,
        },
      ],
    };

    const service = TestBed.inject(ExploreSagaService);
    const searchSagasSpy = vi.spyOn(service, 'searchSagas');
    const loadAuthorSagasSpy = vi.spyOn(service, 'loadAuthorSagas').mockResolvedValue({
      items: [
        {
          id: 'wd:poirot',
          title: 'Hércules Poirot',
          normalizedKey: 'hercules poirot',
          authors: ['Agatha Christie'],
          expectedVolumes: 3,
          genres: [],
          coverUrls: [],
          volumes: [
            {
              id: 'p1',
              title: 'El misterioso caso de Styles',
              author: 'Agatha Christie',
              volumeNumber: 1,
            },
            {
              id: 'p2',
              title: 'Asesinato en el Orient Express',
              author: 'Agatha Christie',
              volumeNumber: 2,
            },
          ],
          source: 'wikidata',
          fetchedAt: Date.now(),
        },
      ],
      origin: 'network',
      fetchedAt: Date.now(),
    });

    seriesLookupMock.lookupSeries.mockImplementation(
      async (query: string, authorHint?: string) => ({
        status: 'success',
        candidates: [
          {
            id: `wikidata:${query}`,
            source: 'wikidata',
            title: query,
            authors: [authorHint ?? 'Author'],
            expectedVolumes: 3,
            volumes: [
              { title: `${query} 1`, volumeNumber: 1 },
              { title: `${query} 2`, volumeNumber: 2 },
            ],
            matchScore: 95,
          },
        ],
      })
    );

    const res = await service.loadRecommendedSagas(profile, []);
    expect(searchSagasSpy).not.toHaveBeenCalled();
    expect(loadAuthorSagasSpy).toHaveBeenCalledWith('Agatha Christie', expect.any(Object));
    expect(res.items.length).toBeGreaterThanOrEqual(6);
    expect(
      res.items.some((i) => i.reason?.kind === 'author' && i.title === 'Hércules Poirot')
    ).toBe(true);
    expect(res.items.some((i) => i.reason?.kind === 'genre')).toBe(true);
    expect(res.items.some((i) => i.title === 'Misterio' || i.title === 'Thriller')).toBe(false);
    expect(metadataCacheMock.set).toHaveBeenCalledWith(
      'explore',
      'sagas:recommended:v2',
      expect.any(Array),
      'es',
      expect.any(Number)
    );
  });

  it('excludes completed or dropped sagas and single-volume non-sagas from recommendations', async () => {
    seriesServiceMock.sagas.set([
      {
        id: 's1',
        name: 'Trilogía del Baztán',
        normalizedKey: 'trilogia del baztan',
        statusCategory: 'completed',
        isDropped: false,
      },
      {
        id: 's2',
        name: 'Reina Roja',
        normalizedKey: 'reina roja',
        statusCategory: 'in-progress',
        isDropped: true,
      },
    ] as never);

    const profile: ReaderTasteProfile = {
      ...makeColdStartProfile(),
      isColdStart: false,
      totalBooks: 6,
      eligibleBooksCount: 6,
      topGenres: [
        { name: 'Misterio', normalizedName: 'misterio', score: 4, bookCount: 4 },
        { name: 'Thriller', normalizedName: 'thriller', score: 3, bookCount: 3 },
      ],
      favoriteAuthors: [],
    };

    seriesLookupMock.lookupSeries.mockImplementation(async (query: string) => ({
      status: 'success',
      candidates: [
        {
          id: `wikidata:${query}`,
          source: 'wikidata',
          title: query,
          authors: ['Author'],
          expectedVolumes: query === 'Millennium' ? 1 : 3,
          volumes:
            query === 'Millennium'
              ? [{ title: 'Only One', volumeNumber: 1 }]
              : [
                  { title: `${query} 1`, volumeNumber: 1 },
                  { title: `${query} 2`, volumeNumber: 2 },
                ],
          matchScore: 90,
        },
      ],
    }));

    const service = TestBed.inject(ExploreSagaService);
    const res = await service.loadRecommendedSagas(profile, []);
    const keys = res.items.map((i) => i.normalizedKey);
    expect(keys).not.toContain('trilogia del baztan');
    expect(keys).not.toContain('reina roja');
    expect(keys).not.toContain('millennium');
    expect(res.items.length).toBeGreaterThanOrEqual(4);
  });

  it('imports saga atomically: links existing books without altering status and adds missing books as pending', async () => {
    booksSignal.set([
      {
        id: 'existing-1',
        title: 'Dune',
        author: 'Frank Herbert',
        isbn: '9780441172719',
        totalPages: 600,
        currentPage: 600,
        status: 'completed',
        rating: 5,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'already-linked',
        title: 'Dune Messiah',
        author: 'Frank Herbert',
        totalPages: 336,
        currentPage: 50,
        status: 'reading',
        series: { id: 'series-1', name: 'Dune', volumeNumber: 2 },
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);

    const saga: ExploreSagaItem = {
      id: 'wikidata:Q1',
      title: 'Dune',
      normalizedKey: 'dune',
      authors: ['Frank Herbert'],
      expectedVolumes: 3,
      genres: ['Sci-Fi'],
      coverUrls: [],
      volumes: [
        {
          id: 'v1',
          title: 'Dune',
          author: 'Frank Herbert',
          volumeNumber: 1,
          isbn: '9780441172719',
        },
        { id: 'v2', title: 'Dune Messiah', author: 'Frank Herbert', volumeNumber: 2 },
        {
          id: 'v3',
          title: 'Children of Dune',
          author: 'Frank Herbert',
          volumeNumber: 3,
          totalPages: 444,
        },
      ],
      source: 'wikidata',
      fetchedAt: Date.now(),
    };

    const service = TestBed.inject(ExploreSagaService);
    const result = await service.importSagaToLibrary(saga, ['v1', 'v2', 'v3']);

    expect(result).toEqual({
      seriesId: 'series-1',
      seriesName: 'Dune',
      addedCount: 1,
      linkedCount: 1,
      skippedCount: 1,
    });
    expect(seriesServiceMock.upsertSeriesMetadata).toHaveBeenCalledTimes(1);
    expect(booksServiceMock.updateMany).toHaveBeenCalledTimes(1);
    expect(booksServiceMock.addMany).toHaveBeenCalledTimes(1);

    const linked = booksSignal().find((b) => b.id === 'existing-1');
    expect(linked?.status).toBe('completed');
    expect(linked?.rating).toBe(5);
    expect(linked?.series).toEqual({ id: 'series-1', name: 'Dune', volumeNumber: 1 });

    const added = booksSignal().find((b) => b.title === 'Children of Dune');
    expect(added?.status).toBe('pending');
    expect(added?.currentPage).toBe(0);
    expect(added?.totalPages).toBe(444);
    expect(added?.series).toEqual({ id: 'series-1', name: 'Dune', volumeNumber: 3 });
  });

  it('backfills empty recommended saga covers from local library without extra network calls', async () => {
    booksSignal.set([
      {
        id: 'local-dune-1',
        title: 'Dune',
        author: 'Frank Herbert',
        coverUrl: 'idb-cover://local-dune-1',
        totalPages: 600,
        currentPage: 120,
        status: 'reading',
        series: { id: 's-dune', name: 'Dune', volumeNumber: 1 },
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ docs: [], items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    seriesLookupMock.lookupSeries.mockImplementation(async (query: string) => ({
      status: 'success',
      candidates: [
        {
          id: `wikidata:${query}`,
          source: 'wikidata',
          title: query,
          authors: ['Author'],
          volumes: [
            { title: `${query} 1`, volumeNumber: 1 },
            { title: `${query} 2`, volumeNumber: 2 },
          ],
          matchScore: 90,
        },
      ],
    }));

    const profile: ReaderTasteProfile = {
      ...makeColdStartProfile(),
      isColdStart: false,
      totalBooks: 1,
      eligibleBooksCount: 1,
      favoriteAuthors: [
        {
          name: 'Frank Herbert',
          normalizedName: 'frank herbert',
          bookCount: 1,
          completedCount: 0,
          ratedCount: 0,
          averageRating: 0,
          score: 1,
          isFavorite: true,
        },
      ],
      topGenres: [],
    };

    const service = TestBed.inject(ExploreSagaService);
    vi.spyOn(service, 'loadAuthorSagas').mockResolvedValue({
      items: [
        {
          id: 'wd:dune',
          title: 'Dune',
          normalizedKey: 'dune',
          authors: ['Frank Herbert'],
          expectedVolumes: 3,
          genres: [],
          coverUrls: [],
          volumes: [
            { id: 'd1', title: 'Dune', author: 'Frank Herbert', volumeNumber: 1 },
            { id: 'd2', title: 'Dune Messiah', author: 'Frank Herbert', volumeNumber: 2 },
          ],
          source: 'wikidata',
          fetchedAt: Date.now(),
        },
      ],
      origin: 'network',
      fetchedAt: Date.now(),
    });

    const res = await service.loadRecommendedSagas(profile, []);
    const dune = res.items.find((i) => i.normalizedKey === 'dune');
    expect(dune?.coverUrls).toEqual(['idb-cover://local-dune-1']);
    // Remote fallback may run for other curated sagas lacking local matches,
    // but Dune itself already resolved locally.
    const duneCalls = fetchSpy.mock.calls.filter(([url]) => String(url).includes('Dune'));
    expect(duneCalls.length).toBe(0);
  });
});
