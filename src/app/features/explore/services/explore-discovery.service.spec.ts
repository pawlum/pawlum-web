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
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      makeJsonResponse({
        works: [
          {
            key: '/works/OL99W',
            title: 'Cached Trending Book',
            author_name: ['Author X'],
            first_publish_year: 2025,
            language: ['spa'],
          },
        ],
      })
    );

    const first = await service.loadTrending();
    expect(first.origin).toBe('network');
    expect(first.items).toHaveLength(1);
    expect(service.trendingItems()).toHaveLength(1);
    expect(service.lastUpdatedAt()).not.toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Clear L1 mirror to prove persistence in IndexedDB
    metadataCache.clearMemoryCache();

    const second = await service.loadTrending();
    expect(second.origin).toBe('cache');
    expect(second.items[0].title).toBe('Cached Trending Book');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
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
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      makeJsonResponse({
        works: [{ key: '/works/OL5W', title: 'Manual Book', author_name: ['A'] }],
      })
    );

    const autoLoad = await service.loadTrending();
    expect(autoLoad.origin).toBe('empty');
    expect(fetchSpy).not.toHaveBeenCalled();

    const manualLoad = await service.loadTrending({ forceRefresh: true });
    expect(manualLoad.origin).toBe('network');
    expect(manualLoad.items).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('clears only explore cache entries and resets signals on clearExploreCache()', async () => {
    await metadataCache.set('book', 'isbn:123', { title: 'Keep Me' }, 'es');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      makeJsonResponse({
        works: [{ key: '/works/OL7W', title: 'Drop Me', author_name: ['B'] }],
      })
    );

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
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        makeJsonResponse({
          works: [{ key: '/works/OL1W', title: 'Day 1 Book', author_name: ['A'] }],
        })
      )
      .mockResolvedValueOnce(
        makeJsonResponse({
          works: [{ key: '/works/OL2W', title: 'Day 2 Book', author_name: ['B'] }],
        })
      );

    try {
      const day1 = await service.loadTrending();
      expect(day1.items[0].title).toBe('Day 1 Book');

      nowSpy.mockReturnValue(start + getExploreTtlMs('daily') + 1000);
      const day2 = await service.loadTrending();
      expect(day2.origin).toBe('network');
      expect(day2.items[0].title).toBe('Day 2 Book');
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('serves repeated calls synchronously from the in-memory session cache without querying IndexedDB', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      makeJsonResponse({
        works: [{ key: '/works/OL42W', title: 'Instant RAM Book', author_name: ['A'] }],
      })
    );
    const getEntrySpy = vi.spyOn(metadataCache, 'getEntry');

    await service.loadTrending();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const callsAfterFirst = getEntrySpy.mock.calls.length;

    const second = await service.loadTrending();
    expect(second.origin).toBe('cache');
    expect(second.items[0].title).toBe('Instant RAM Book');
    expect(getEntrySpy).toHaveBeenCalledTimes(callsAfterFirst);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    service.clearSessionCache();
    expect(service.trendingItems()).toEqual([]);
  });
});
