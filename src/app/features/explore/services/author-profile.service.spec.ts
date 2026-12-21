import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { METADATA_CACHE_TTL_MS } from '@core/models/metadata-cache.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import {
  extractYearFromDateString,
  inferCountryFromWikipediaDescription,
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

    const entry = await metadataCache.getEntry('author', 'brandon sanderson', 'en');
    expect(entry).not.toBeNull();
    expect((entry?.expiresAt ?? 0) - (entry?.createdAt ?? 0)).toBe(METADATA_CACHE_TTL_MS.author);
  });

  it('hydrates cached photo URLs without hitting the network', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    await metadataCache.set(
      'author',
      normalizeSearchText('Ursula K. Le Guin'),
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
});
