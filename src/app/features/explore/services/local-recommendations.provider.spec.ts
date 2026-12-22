import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import type { Book } from '@domain/books/models/book.model';
import { EXPLORE_RECOMMENDATIONS_PROVIDER } from '../models/explore-recommendations.model';
import { buildReaderTasteProfile } from '../utils/reader-taste-profile.utils';
import { LocalHeuristicRecommendationsProvider } from './local-recommendations.provider';

function makeJsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as Response;
}

function makeBook(overrides: Partial<Book> & { id: string; title: string; author: string }): Book {
  return {
    totalPages: 300,
    currentPage: 0,
    status: 'completed',
    rating: 5,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('LocalHeuristicRecommendationsProvider', () => {
  let provider: LocalHeuristicRecommendationsProvider;
  let preferences: AppPreferencesService;
  let metadataCache: MetadataCacheService;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        LocalHeuristicRecommendationsProvider,
        AppPreferencesService,
        MetadataCacheService,
      ],
    });
    preferences = TestBed.inject(AppPreferencesService);
    metadataCache = TestBed.inject(MetadataCacheService);
    provider = TestBed.inject(LocalHeuristicRecommendationsProvider);
    await metadataCache.clearAll();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exposes the default provider via EXPLORE_RECOMMENDATIONS_PROVIDER token', () => {
    const injected = TestBed.inject(EXPLORE_RECOMMENDATIONS_PROVIDER);
    expect(injected.id).toBe('local-heuristic');
  });

  it('returns disabled result when exploreRecommendationsEnabled is false', async () => {
    preferences.setPreference('exploreRecommendationsEnabled', false);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const profile = buildReaderTasteProfile([
      makeBook({ id: '1', title: 'A', author: 'Auth', genre: ['Fantasy'] }),
      makeBook({ id: '2', title: 'B', author: 'Auth', genre: ['Fantasy'] }),
    ]);

    const result = await provider.loadRecommendations(profile, 'app');
    expect(result.disabled).toBe(true);
    expect(result.items).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns cold start result without fetching when eligible books < 2', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const profile = buildReaderTasteProfile([
      makeBook({ id: '1', title: 'Only One', author: 'Auth', genre: ['Fantasy'] }),
    ]);

    const result = await provider.loadRecommendations(profile, 'app');
    expect(result.isColdStart).toBe(true);
    expect(result.items).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('queries favorite author and top genres, excludes owned/discarded books, attaches reasons, and caches', async () => {
    const profile = buildReaderTasteProfile([
      makeBook({
        id: '1',
        title: 'Owned Book',
        author: 'Brandon Sanderson',
        isbn: '9780000000001',
        genre: ['Fantasy'],
      }),
      makeBook({
        id: '1b',
        title: 'Second Owned Book',
        author: 'Brandon Sanderson',
        isbn: '9780000000009',
        genre: ['Fantasy'],
      }),
      makeBook({
        id: '2',
        title: 'Discarded Book',
        author: 'Frank Herbert',
        status: 'discarded',
        rating: undefined,
        genre: ['Sci-Fi'],
      }),
      makeBook({
        id: '3',
        title: 'Dune',
        author: 'Frank Herbert',
        genre: ['Sci-Fi'],
      }),
    ]);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('author=') || url.includes('author%3A')) {
        return makeJsonResponse({
          docs: [
            {
              key: '/works/OL1W',
              title: 'Owned Book',
              author_name: ['Brandon Sanderson'],
              isbn: ['9780000000001'],
            },
            {
              key: '/works/OL2W',
              title: 'Elantris',
              author_name: ['Brandon Sanderson'],
              isbn: ['9780000000002'],
              language: ['spa'],
            },
          ],
        });
      }
      if (url.includes('googleapis.com')) {
        return makeJsonResponse({ items: [] });
      }
      return makeJsonResponse({
        docs: [
          {
            key: '/works/OL3W',
            title: 'Discarded Book',
            author_name: ['Frank Herbert'],
          },
          {
            key: '/works/OL4W',
            title: 'El Nombre del Viento',
            author_name: ['Patrick Rothfuss'],
            isbn: ['9780000000003'],
            language: ['spa'],
          },
        ],
      });
    });

    const first = await provider.loadRecommendations(profile, 'app');
    expect(first.origin).toBe('network');
    expect(first.items.map((i) => i.title)).toEqual(['Elantris', 'El Nombre del Viento']);
    expect(first.items[0].reason).toEqual({ kind: 'author', seed: 'Brandon Sanderson' });
    expect(first.items[1].reason.kind).toBe('genre');
    const callsAfterFirst = fetchSpy.mock.calls.length;
    expect(callsAfterFirst).toBeGreaterThan(0);

    // Clear L1 mirror to prove IndexedDB persistence
    metadataCache.clearMemoryCache();

    const second = await provider.loadRecommendations(profile, 'app');
    expect(second.origin).toBe('cache');
    expect(second.items.length).toBe(2);
    expect(fetchSpy).toHaveBeenCalledTimes(callsAfterFirst);
  });

  it('skips network in offlineMode and returns empty when uncached', async () => {
    preferences.setPreference('offlineMode', true);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const profile = buildReaderTasteProfile([
      makeBook({ id: '1', title: 'A', author: 'Auth', genre: ['Fantasy'] }),
      makeBook({ id: '2', title: 'B', author: 'Auth', genre: ['Fantasy'] }),
    ]);

    const result = await provider.loadRecommendations(profile, 'app');
    expect(result.origin).toBe('empty');
    expect(result.items).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('retains recommendations signal in RAM, skips IDB on repeat calls, and clears via clearSessionCache()', async () => {
    const profile = buildReaderTasteProfile([
      makeBook({ id: '1', title: 'Seed A', author: 'Auth X', genre: ['Fantasy'] }),
      makeBook({ id: '2', title: 'Seed B', author: 'Auth X', genre: ['Fantasy'] }),
    ]);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      makeJsonResponse({
        docs: [
          {
            key: '/works/OL90W',
            title: 'Warm Rec',
            author_name: ['Auth X'],
            isbn: ['9780000000090'],
          },
        ],
      })
    );

    const getEntrySpy = vi.spyOn(metadataCache, 'getEntry');
    const first = await provider.loadRecommendations(profile, 'app');
    expect(first.origin).toBe('network');
    expect(provider.recommendations().map((r) => r.title)).toEqual(['Warm Rec']);
    const callsAfterFirst = getEntrySpy.mock.calls.length;

    const second = await provider.loadRecommendations(profile, 'app');
    expect(second.origin).toBe('cache');
    expect(second.items.map((r) => r.title)).toEqual(['Warm Rec']);
    expect(getEntrySpy).toHaveBeenCalledTimes(callsAfterFirst);

    provider.clearSessionCache();
    expect(provider.recommendations()).toEqual([]);
  });
});
