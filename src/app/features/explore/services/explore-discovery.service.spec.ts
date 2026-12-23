import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import { ExploreDiscoveryService, getExploreTtlMs } from './explore-discovery.service';

function makeJsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as Response;
}

describe('ExploreDiscoveryService', () => {
  let service: ExploreDiscoveryService;
  let preferences: AppPreferencesService;
  let metadataCache: MetadataCacheService;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [ExploreDiscoveryService, AppPreferencesService, MetadataCacheService],
    });
    preferences = TestBed.inject(AppPreferencesService);
    metadataCache = TestBed.inject(MetadataCacheService);
    service = TestBed.inject(ExploreDiscoveryService);
    await metadataCache.clearAll();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('derives daily (24h) and weekly (7d) TTLs accurately', () => {
    expect(getExploreTtlMs('daily')).toBe(24 * 60 * 60 * 1000);
    expect(getExploreTtlMs('weekly')).toBe(7 * 24 * 60 * 60 * 1000);
    expect(getExploreTtlMs('off')).toBe(0);
  });

  it('loads trending from network, caches in IndexedDB, and serves cache within TTL', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('openlibrary.org/search.json')) {
        return makeJsonResponse({
          docs: [
            {
              key: '/works/OL99W',
              title: 'Cached Trending Book',
              author_name: ['Author X'],
              first_publish_year: 2025,
              language: ['spa'],
            },
          ],
        });
      }
      return makeJsonResponse({ items: [], results: [] });
    });

    const first = await service.loadTrending();
    expect(first.origin).toBe('network');
    expect(first.items).toHaveLength(1);
    expect(service.trendingItems()).toHaveLength(1);
    expect(service.lastUpdatedAt()).not.toBeNull();
    const callsAfterFirst = fetchSpy.mock.calls.length;
    expect(callsAfterFirst).toBeGreaterThan(0);

    // Clear L1 mirror to prove persistence in IndexedDB
    metadataCache.clearMemoryCache();

    const second = await service.loadTrending();
    expect(second.origin).toBe('cache');
    expect(second.items[0].title).toBe('Cached Trending Book');
    expect(fetchSpy).toHaveBeenCalledTimes(callsAfterFirst);
  });

  it('fires zero network requests when offlineMode is enabled', async () => {
    preferences.setPreference('offlineMode', true);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const trending = await service.loadTrending({ forceRefresh: true });
    const releases = await service.loadNewReleases({ forceRefresh: true });
    const author = await service.searchAuthorWorks('Ursula K. Le Guin');

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(trending.origin).toBe('empty');
    expect(releases.origin).toBe('empty');
    expect(author).toBeNull();
  });

  it('fires zero network requests when exploreRefreshFrequency is off', async () => {
    preferences.setPreference('exploreRefreshFrequency', 'off');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const trending = await service.loadTrending({ forceRefresh: true });
    const releases = await service.loadNewReleases({ forceRefresh: true });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(trending.origin).toBe('empty');
    expect(releases.origin).toBe('empty');
  });

  it('skips auto-fetch when manual mode is set, but fetches on explicit forceRefresh', async () => {
    preferences.setPreference('exploreRefreshFrequency', 'manual');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('openlibrary.org/search.json')) {
        return makeJsonResponse({
          docs: [
            { key: '/works/OL5W', title: 'Manual Book', author_name: ['A'], language: ['spa'] },
          ],
        });
      }
      return makeJsonResponse({ items: [], results: [] });
    });

    const autoLoad = await service.loadTrending();
    expect(autoLoad.origin).toBe('empty');
    expect(fetchSpy).not.toHaveBeenCalled();

    const manualLoad = await service.loadTrending({ forceRefresh: true });
    expect(manualLoad.origin).toBe('network');
    expect(manualLoad.items).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalled();
  });

  it('clears only explore cache entries and resets signals on clearExploreCache()', async () => {
    await metadataCache.set('book', 'isbn:123', { title: 'Keep Me' }, 'es');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('openlibrary.org/search.json')) {
        return makeJsonResponse({
          docs: [{ key: '/works/OL7W', title: 'Drop Me', author_name: ['B'], language: ['spa'] }],
        });
      }
      return makeJsonResponse({ items: [], results: [] });
    });

    await service.loadTrending();
    expect(service.trendingItems()).toHaveLength(1);

    const removed = await service.clearExploreCache();
    expect(removed).toBeGreaterThanOrEqual(1);
    expect(service.trendingItems()).toEqual([]);
    expect(service.lastUpdatedAt()).toBeNull();
    expect(await metadataCache.get<{ title: string }>('book', 'isbn:123', 'es')).toEqual({
      title: 'Keep Me',
    });
  });

  it('expires cached entries past daily TTL and refetches', async () => {
    const start = new Date('2026-06-01T00:00:00.000Z').getTime();
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(start);
    let callCount = 0;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('openlibrary.org/search.json')) {
        callCount += 1;
        return makeJsonResponse({
          docs: [
            {
              key: `/works/OL${callCount}W`,
              title: callCount === 1 ? 'Day 1 Book' : 'Day 2 Book',
              author_name: ['A'],
              language: ['spa'],
            },
          ],
        });
      }
      return makeJsonResponse({ items: [], results: [] });
    });

    try {
      const day1 = await service.loadTrending();
      expect(day1.items[0].title).toBe('Day 1 Book');

      nowSpy.mockReturnValue(start + getExploreTtlMs('daily') + 1000);
      const day2 = await service.loadTrending();
      expect(day2.origin).toBe('network');
      expect(day2.items[0].title).toBe('Day 2 Book');
      expect(callCount).toBe(2);
      expect(fetchSpy.mock.calls.length).toBeGreaterThan(1);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('serves repeated calls synchronously from the in-memory session cache without querying IndexedDB', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('openlibrary.org/search.json')) {
        return makeJsonResponse({
          docs: [
            {
              key: '/works/OL42W',
              title: 'Instant RAM Book',
              author_name: ['A'],
              language: ['spa'],
            },
          ],
        });
      }
      return makeJsonResponse({ items: [], results: [] });
    });
    const getEntrySpy = vi.spyOn(metadataCache, 'getEntry');

    await service.loadTrending();
    const callsAfterFirst = getEntrySpy.mock.calls.length;
    const fetchCallsAfterFirst = fetchSpy.mock.calls.length;
    expect(fetchCallsAfterFirst).toBeGreaterThan(0);

    const second = await service.loadTrending();
    expect(second.origin).toBe('cache');
    expect(second.items[0].title).toBe('Instant RAM Book');
    expect(getEntrySpy).toHaveBeenCalledTimes(callsAfterFirst);
    expect(fetchSpy).toHaveBeenCalledTimes(fetchCallsAfterFirst);

    service.clearSessionCache();
    expect(service.trendingItems()).toEqual([]);
  });

  it('clears stale trending items immediately when starting an uncached genre network fetch', async () => {
    let resolveFantasy!: (res: Response) => void;
    const fantasyPromise = new Promise<Response>((resolve) => {
      resolveFantasy = resolve;
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('openlibrary.org/search.json') && url.includes('fantasy')) {
        return fantasyPromise;
      }
      if (url.includes('openlibrary.org/search.json')) {
        return Promise.resolve(
          makeJsonResponse({
            docs: [
              {
                key: '/works/OL10W',
                title: 'Initial Trending',
                author_name: ['A'],
                language: ['spa'],
              },
            ],
          })
        );
      }
      return Promise.resolve(makeJsonResponse({ items: [], results: [] }));
    });

    await service.loadTrending();
    expect(service.trendingItems()).toHaveLength(1);

    const pendingFantasy = service.loadTrending({ genre: 'fantasy' });
    await vi.waitFor(() => {
      expect(service.isLoadingTrending()).toBe(true);
    });
    expect(service.trendingItems()).toEqual([]);

    resolveFantasy(
      makeJsonResponse({
        docs: [
          {
            key: '/works/OL11W',
            title: 'Fantasy Pick',
            author_name: ['B'],
            language: ['spa'],
          },
        ],
      })
    );
    const result = await pendingFantasy;
    expect(result.origin).toBe('network');
    expect(service.isLoadingTrending()).toBe(false);
    expect(service.trendingItems().map((item) => item.title)).toEqual(['Fantasy Pick']);
  });

  it('aborts superseded trending requests and ignores stale responses on rapid genre switch', async () => {
    let fantasyOlSignal: AbortSignal | undefined;
    let historyOlSignal: AbortSignal | undefined;
    let resolveFantasy!: (res: Response) => void;
    let resolveHistory!: (res: Response) => void;

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.includes('openlibrary.org/search.json') && url.includes('fantasy')) {
        fantasyOlSignal = init?.signal ?? undefined;
        return new Promise<Response>((resolve) => {
          resolveFantasy = resolve;
        });
      }
      if (url.includes('openlibrary.org/search.json') && url.includes('history')) {
        historyOlSignal = init?.signal ?? undefined;
        return new Promise<Response>((resolve) => {
          resolveHistory = resolve;
        });
      }
      return Promise.resolve(makeJsonResponse({ items: [] }));
    });

    const req1 = service.loadTrending({ genre: 'fantasy' });
    await vi.waitFor(() => expect(fantasyOlSignal).toBeDefined());

    const req2 = service.loadTrending({ genre: 'history' });
    await vi.waitFor(() => expect(historyOlSignal).toBeDefined());

    expect(fantasyOlSignal!.aborted).toBe(true);
    expect(historyOlSignal!.aborted).toBe(false);

    resolveHistory(
      makeJsonResponse({
        docs: [
          {
            key: '/works/OL22W',
            title: 'History Winner',
            author_name: ['H'],
            language: ['spa'],
          },
        ],
      })
    );
    await req2;
    expect(service.trendingItems().map((item) => item.title)).toEqual(['History Winner']);
    expect(service.isLoadingTrending()).toBe(false);

    // Late stale response must never overwrite fresh results
    resolveFantasy(
      makeJsonResponse({
        docs: [
          {
            key: '/works/OL21W',
            title: 'Stale Fantasy',
            author_name: ['F'],
            language: ['spa'],
          },
        ],
      })
    );
    await req1;
    expect(service.trendingItems().map((item) => item.title)).toEqual(['History Winner']);
    expect(service.isLoadingTrending()).toBe(false);
  });

  it('swaps synchronously from session cache with zero loading flicker', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('openlibrary.org/search.json') && url.includes('science')) {
        return Promise.resolve(
          makeJsonResponse({
            docs: [
              {
                key: '/works/OL32W',
                title: 'Sci-Fi Trending',
                author_name: ['S'],
                language: ['spa'],
              },
            ],
          })
        );
      }
      if (url.includes('openlibrary.org/search.json')) {
        return Promise.resolve(
          makeJsonResponse({
            docs: [
              {
                key: '/works/OL31W',
                title: 'All Trending',
                author_name: ['A'],
                language: ['spa'],
              },
            ],
          })
        );
      }
      return Promise.resolve(makeJsonResponse({ items: [], results: [] }));
    });

    await service.loadTrending();
    await service.loadTrending({ genre: 'science fiction' });
    expect(service.trendingItems()[0].title).toBe('Sci-Fi Trending');

    const cachedPromise = service.loadTrending();
    expect(service.isLoadingTrending()).toBe(false);
    expect(service.trendingItems()[0].title).toBe('All Trending');
    const cachedResult = await cachedPromise;
    expect(cachedResult.origin).toBe('cache');
  });
});
