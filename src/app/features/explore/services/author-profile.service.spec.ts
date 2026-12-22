import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { METADATA_CACHE_TTL_MS } from '@core/models/metadata-cache.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import {
  extractYearFromDateString,
  getAuthorInitials,
  inferCountryFromWikipediaDescription,
  isValidAuthorPhotoCacheRecord,
  parseOpenLibraryAuthorDetail,
  parseWikipediaAuthorSummary,
  pickBestOpenLibraryAuthorMatch,
  sanitizeAuthorPlainText,
} from '../schemas/explore-author.schema';
import { AuthorProfileService } from './author-profile.service';

describe('explore-author.schema helpers', () => {
  it('sanitizes HTML/markdown and bounds plain text length', () => {
    const cleaned = sanitizeAuthorPlainText(
      'An <b>author</b> of [Mistborn](https://example.com)   novels.',
      100
    );
    expect(cleaned).toBe('An author of Mistborn novels.');
  });

  it('extracts birth/death years and infers nationality from Wikipedia description', () => {
    expect(extractYearFromDateString('19 December 1975')).toBe(1975);
    expect(extractYearFromDateString('unknown')).toBeUndefined();
    expect(inferCountryFromWikipediaDescription('American writer')).toBe('American');
    expect(inferCountryFromWikipediaDescription('escritor español de fantasía')).toBe('Español');
  });

  it('picks best Open Library author match and parses author detail safely', () => {
    const match = pickBestOpenLibraryAuthorMatch(
      {
        docs: [
          { key: '/authors/OL1A', name: 'Other Author', work_count: 50 },
          {
            key: '/authors/OL1394865A',
            name: 'Brandon Sanderson',
            birth_date: '1975',
            work_count: 100,
            top_subjects: ['Fantasy', 'Epic fantasy'],
          },
        ],
      },
      'Brandon Sanderson'
    );
    expect(match?.key).toBe('OL1394865A');
    expect(match?.birthYear).toBe(1975);

    const detail = parseOpenLibraryAuthorDetail(
      {
        key: '/authors/OL1394865A',
        bio: { value: 'Fantasy author from Nebraska.' },
        birth_date: '1975-12-19',
        photos: [12345],
        remote_ids: { wikidata: 'Q457608' },
      },
      'OL1394865A'
    );
    expect(detail?.photoUrl).toBe('https://covers.openlibrary.org/a/id/12345-M.jpg');
    expect(detail?.wikidataId).toBe('Q457608');
  });

  it('rejects disambiguation and non-author Wikipedia summaries', () => {
    expect(
      parseWikipediaAuthorSummary({
        type: 'disambiguation',
        description: 'American writer',
        extract: 'May refer to...',
      })
    ).toBeNull();

    expect(
      parseWikipediaAuthorSummary({
        type: 'standard',
        description: 'City in France',
        extract: 'A commune in northern France.',
      })
    ).toBeNull();
  });

  it('computes circular initials monograms and validates AuthorPhotoCacheRecord', () => {
    expect(getAuthorInitials('Brandon Sanderson')).toBe('BS');
    expect(getAuthorInitials('Ursula K. Le Guin')).toBe('UG');
    expect(getAuthorInitials('Plato')).toBe('P');
    expect(getAuthorInitials('   ')).toBe('?');

    expect(
      isValidAuthorPhotoCacheRecord({
        photoUrl: 'https://upload.wikimedia.org/a.jpg',
        checkedAt: Date.now(),
      })
    ).toBe(true);
    expect(isValidAuthorPhotoCacheRecord({ photoUrl: null, checkedAt: Date.now() })).toBe(true);
    expect(
      isValidAuthorPhotoCacheRecord({ photoUrl: 'http://insecure.example/a.jpg', checkedAt: 1 })
    ).toBe(false);
  });
});

describe('AuthorProfileService', () => {
  let service: AuthorProfileService;
  let metadataCache: MetadataCacheService;
  let appPreferences: AppPreferencesService;
  let i18n: I18nService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [AuthorProfileService, MetadataCacheService, AppPreferencesService, I18nService],
    });
    service = TestBed.inject(AuthorProfileService);
    metadataCache = TestBed.inject(MetadataCacheService);
    appPreferences = TestBed.inject(AppPreferencesService);
    i18n = TestBed.inject(I18nService);
    await i18n.setLocale('en');
    appPreferences.updatePreferences({ offlineMode: false });
    service.clearSessionCache();
    await metadataCache.clearAll();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('fires zero fetches when offlineMode is enabled and uncached', async () => {
    appPreferences.updatePreferences({ offlineMode: true });
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const result = await service.loadAuthorProfile('Brandon Sanderson');
    expect(result).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('enriches from Open Library + Wikipedia, caches for 14 days in IndexedDB, and serves session/cache hits', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/search/authors.json')) {
        return new Response(
          JSON.stringify({
            docs: [
              {
                key: 'OL1394865A',
                name: 'Brandon Sanderson',
                birth_date: '1975',
                work_count: 80,
                top_subjects: ['Epic Fantasy'],
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/authors/OL1394865A.json')) {
        return new Response(
          JSON.stringify({
            key: '/authors/OL1394865A',
            bio: { value: 'Author of Mistborn.' },
            birth_date: '1975',
            photos: [999],
            remote_ids: { wikidata: 'Q457608' },
          }),
          { status: 200 }
        );
      }
      if (url.includes('wikipedia.org/api/rest_v1/page/summary/')) {
        return new Response(
          JSON.stringify({
            type: 'standard',
            title: 'Brandon Sanderson',
            description: 'American fantasy author',
            extract:
              'Brandon Sanderson is an American author of high fantasy and science fiction known for the Cosmere universe.',
            thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/sanderson.jpg' },
          }),
          { status: 200 }
        );
      }
      if (url.includes('openlibrary.org/search.json')) {
        return new Response(
          JSON.stringify({
            docs: [
              {
                key: '/works/OL1W',
                title: 'Mistborn',
                author_name: ['Brandon Sanderson'],
                first_publish_year: 2006,
                subject: ['Fantasy'],
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('googleapis.com/books/v1/volumes')) {
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await service.loadAuthorProfile('Brandon Sanderson');
    expect(first).not.toBeNull();
    expect(first?.author.name).toBe('Brandon Sanderson');
    expect(first?.author.birthYear).toBe(1975);
    expect(first?.author.country).toBe('American');
    expect(first?.author.photoUrl).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/sanderson.jpg'
    );
    expect(first?.books.length).toBe(1);
    expect(service.getPhotoUrl('Brandon Sanderson')).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/sanderson.jpg'
    );

    const callsAfterFirst = fetchMock.mock.calls.length;
    expect(callsAfterFirst).toBeGreaterThan(0);

    // Clear session memory and verify IndexedDB 'author' cache hit with 14-day TTL
    service.clearSessionCache();
    appPreferences.updatePreferences({ offlineMode: true });
    const cached = await service.loadAuthorProfile('Brandon Sanderson');
    expect(cached?.author.name).toBe('Brandon Sanderson');
    expect(fetchMock.mock.calls.length).toBe(callsAfterFirst);

    const entry = await metadataCache.getEntry('author', 'brandon sanderson:en', 'en');
    expect(entry).not.toBeNull();
    expect((entry?.expiresAt ?? 0) - (entry?.createdAt ?? 0)).toBe(METADATA_CACHE_TTL_MS.author);
  });

  it('keys author cache entries by resolved explore language so es and en scopes stay isolated', async () => {
    const requestedUrls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes('openlibrary.org/search.json')) {
        const isSpa = url.includes('language%3Aspa');
        return new Response(
          JSON.stringify({
            docs: [
              {
                key: '/works/OL1W',
                title: isSpa ? 'El Imperio Final' : 'The Final Empire',
                author_name: ['Brandon Sanderson'],
                language: isSpa ? ['spa'] : ['eng'],
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('googleapis.com/books/v1/volumes')) {
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const esProfile = await service.loadAuthorProfile('Brandon Sanderson', { scopeOverride: 'es' });
    const enProfile = await service.loadAuthorProfile('Brandon Sanderson', { scopeOverride: 'en' });

    expect(esProfile?.books[0]?.title).toBe('El Imperio Final');
    expect(enProfile?.books[0]?.title).toBe('The Final Empire');
    expect(requestedUrls.some((url) => url.includes('language%3Aspa'))).toBe(true);
    expect(requestedUrls.some((url) => url.includes('language%3Aeng'))).toBe(true);

    const esEntry = await metadataCache.getEntry('author', 'brandon sanderson:es', 'en');
    const enEntry = await metadataCache.getEntry('author', 'brandon sanderson:en', 'en');
    expect(esEntry).not.toBeNull();
    expect(enEntry).not.toBeNull();
  });

  it('hydrates cached photo URLs without hitting the network', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    await metadataCache.set(
      'author',
      `${normalizeSearchText('Ursula K. Le Guin')}:en`,
      {
        author: {
          name: 'Ursula K. Le Guin',
          normalizedName: normalizeSearchText('Ursula K. Le Guin'),
          workCount: 1,
          topGenres: ['Sci-Fi'],
          photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/leguin.jpg',
        },
        books: [],
        fetchedAt: Date.now(),
      },
      i18n.locale()
    );

    await service.hydrateCachedPhotoUrls(['Ursula K. Le Guin']);
    expect(service.getPhotoUrl('Ursula K. Le Guin')).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/leguin.jpg'
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('prefetchAuthorPhotos skips network calls when offlineMode is enabled', async () => {
    appPreferences.updatePreferences({ offlineMode: true });
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    await service.prefetchAuthorPhotos(['Brandon Sanderson', 'Frank Herbert']);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('prefetchAuthorPhotos limits concurrency to 2, caps batch size, and avoids fetching bibliographies', async () => {
    let activeRequests = 0;
    let maxActiveRequests = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      activeRequests += 1;
      maxActiveRequests = Math.max(maxActiveRequests, activeRequests);
      await new Promise((resolve) => setTimeout(resolve, 15));
      activeRequests -= 1;

      if (url.includes('wikipedia.org/api/rest_v1/page/summary/')) {
        const slug = decodeURIComponent(url.split('/').pop() ?? 'author');
        return new Response(
          JSON.stringify({
            type: 'standard',
            title: slug.replace(/_/g, ' '),
            description: 'American writer',
            extract: 'Notable writer of fiction.',
            thumbnail: { source: `https://upload.wikimedia.org/${slug}.jpg` },
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await service.prefetchAuthorPhotos(
      ['Author One', 'Author Two', 'Author Three', 'Author Four', 'Author Five'],
      { maxCount: 4, concurrency: 2 }
    );

    expect(maxActiveRequests).toBeLessThanOrEqual(2);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes('openlibrary.org/search.json'))
    ).toBe(false);
    expect(service.getPhotoUrl('Author One')).toBe('https://upload.wikimedia.org/Author_One.jpg');
    expect(service.getPhotoUrl('Author Five')).toBeUndefined();
  });

  it('prefetchAuthorPhotos falls back to Open Library when Wikipedia has no photo', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('wikipedia.org/api/rest_v1/page/summary/')) {
        return new Response('{}', { status: 404 });
      }
      if (url.includes('/search/authors.json')) {
        return new Response(
          JSON.stringify({
            docs: [{ key: 'OL777A', name: 'Robin Hobb', work_count: 30 }],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/authors/OL777A.json')) {
        return new Response(JSON.stringify({ key: '/authors/OL777A', photos: [4242] }), {
          status: 200,
        });
      }
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await service.prefetchAuthorPhotos(['Robin Hobb']);

    expect(service.getPhotoUrl('Robin Hobb')).toBe(
      'https://covers.openlibrary.org/a/id/4242-M.jpg'
    );
    const entry = await metadataCache.getEntry('author-photo', 'robin hobb', 'en');
    expect(entry).not.toBeNull();
    expect((entry?.expiresAt ?? 0) - (entry?.createdAt ?? 0)).toBe(14 * 24 * 60 * 60 * 1000);
  });

  it('negative-caches misses for 7 days and hydrates them without re-fetching', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);

    await service.prefetchAuthorPhotos(['Unknown Indie Author']);
    expect(service.getPhotoUrl('Unknown Indie Author')).toBeUndefined();
    const callsAfterFirst = fetchMock.mock.calls.length;
    expect(callsAfterFirst).toBeGreaterThan(0);

    const entry = await metadataCache.getEntry('author-photo', 'unknown indie author', 'en');
    expect(entry).not.toBeNull();
    expect((entry?.expiresAt ?? 0) - (entry?.createdAt ?? 0)).toBe(7 * 24 * 60 * 60 * 1000);

    // Clear session memory and verify IDB negative cache stops re-fetching
    service.clearSessionCache();
    await service.hydrateCachedPhotoUrls(['Unknown Indie Author']);
    await service.prefetchAuthorPhotos(['Unknown Indie Author']);
    expect(fetchMock.mock.calls.length).toBe(callsAfterFirst);
  });

  it('aborts in-flight prefetch cleanly without writing a negative cache entry', async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    const promise = service.prefetchAuthorPhotos(['Slow Author'], { signal: controller.signal });
    await Promise.resolve();
    controller.abort();
    await promise;

    const entry = await metadataCache.getEntry('author-photo', 'slow author', 'en');
    expect(entry).toBeNull();
  });
});
