import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_EXPLORE_FEED_ITEMS,
  isValidExploreFeedResult,
  parseGoogleBooksExploreResponse,
  parseOpenLibraryTrendingResponse,
} from '../schemas/explore.schema';
import {
  buildExploreGenrePills,
  formatGoogleBooksSubjectQuery,
  formatOpenLibrarySubjectQuery,
} from './explore-genre-normalization.utils';
import {
  deduplicateExploreBooks,
  fetchAuthorWorks,
  fetchNewReleases,
  fetchOpenLibraryTrending,
  resolveExploreLanguage,
} from './explore-providers.utils';

function makeJsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => body,
  } as Response;
}

describe('explore-providers.utils', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves language scope against app locale', () => {
    expect(resolveExploreLanguage('app', 'es')).toBe('es');
    expect(resolveExploreLanguage('app', 'en')).toBe('en');
    expect(resolveExploreLanguage('es', 'en')).toBe('es');
    expect(resolveExploreLanguage('global', 'es')).toBe('global');
  });

  it('parses Open Library trending response with safe HTTPS covers and bounds', () => {
    const payload = {
      works: [
        {
          key: '/works/OL123W',
          title: '<b>Dune</b>',
          author_name: ['Frank Herbert', 'Frank Herbert'],
          first_publish_year: 1965,
          cover_i: 999,
          edition_count: 120,
          language: ['spa'],
          isbn: ['978-0441172719'],
          subject: ['Science fiction', 'Desert'],
        },
        {
          // Missing title -> skipped
          key: '/works/OL456W',
        },
      ],
    };

    const items = parseOpenLibraryTrendingResponse(payload, MAX_EXPLORE_FEED_ITEMS);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      title: 'Dune',
      author: 'Frank Herbert',
      authors: ['Frank Herbert'],
      publicationYear: 1965,
      language: 'es',
      rank: 1,
      trendScore: 120,
      coverUrl: 'https://covers.openlibrary.org/b/id/999-L.jpg',
      source: 'openlibrary',
    });
  });

  it('upgrades http Google Books covers to https and strips edge=curl', () => {
    const payload = {
      items: [
        {
          id: 'gb1',
          volumeInfo: {
            title: 'El nombre del viento',
            authors: ['Patrick Rothfuss'],
            publishedDate: '2007-03-27',
            pageCount: 662,
            language: 'es',
            imageLinks: {
              thumbnail: 'http://books.google.com/books/content?id=gb1&edge=curl&source=gbs_api',
            },
            industryIdentifiers: [{ type: 'ISBN_13', identifier: '9788401337208' }],
          },
        },
      ],
    };

    const items = parseGoogleBooksExploreResponse(payload);
    expect(items).toHaveLength(1);
    expect(items[0].coverUrl).toBe('https://books.google.com/books/content?id=gb1&source=gbs_api');
    expect(items[0].isbn).toBe('9788401337208');
  });

  it('rejects malformed cached feeds via Zod validator', () => {
    expect(isValidExploreFeedResult({ section: 'invalid' })).toBe(false);
    expect(
      isValidExploreFeedResult({
        section: 'trending',
        language: 'es',
        items: [],
        fetchedAt: 100,
        expiresAt: 200,
        origin: 'cache',
      })
    ).toBe(true);
  });

  it('deduplicates books by ISBN and normalized title+author while merging metadata', () => {
    const deduped = deduplicateExploreBooks([
      {
        id: 'ol:1',
        title: 'El Señor de los Anillos',
        author: 'J.R.R. Tolkien',
        authors: ['J.R.R. Tolkien'],
        isbn: '9788445073728',
        source: 'openlibrary',
      },
      {
        id: 'gb:1',
        title: 'El señor de los anillos',
        author: 'J.R.R. Tolkien',
        authors: ['J.R.R. Tolkien'],
        isbn: '9788445073728',
        coverUrl: 'https://covers.example.com/lotr.jpg',
        synopsis: 'Una aventura épica.',
        source: 'googlebooks',
      },
      {
        id: 'ol:2',
        title: 'Cien años de soledad',
        author: 'Gabriel García Márquez',
        authors: ['Gabriel García Márquez'],
        source: 'openlibrary',
      },
      {
        id: 'gb:2',
        title: 'Cien anos de soledad!',
        author: 'Gabriel Garcia Marquez',
        authors: ['Gabriel Garcia Marquez'],
        publicationYear: 1967,
        source: 'googlebooks',
      },
    ]);

    expect(deduped).toHaveLength(2);
    expect(deduped[0].coverUrl).toBe('https://covers.example.com/lotr.jpg');
    expect(deduped[0].synopsis).toBe('Una aventura épica.');
    expect(deduped[1].publicationYear).toBe(1967);
  });

  it('falls back from daily to weekly trending when daily returns empty or fails', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(makeJsonResponse({}, false, 503))
      .mockResolvedValueOnce(
        makeJsonResponse({
          works: [
            {
              key: '/works/OL1W',
              title: 'Weekly Hit',
              author_name: ['Author A'],
              first_publish_year: 2024,
              language: ['eng'],
            },
          ],
        })
      );

    const items = await fetchOpenLibraryTrending({ language: 'en', limit: 10 });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(String(fetchSpy.mock.calls[0][0])).toContain('/trending/daily.json');
    expect(String(fetchSpy.mock.calls[1][0])).toContain('/trending/weekly.json');
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Weekly Hit');
  });

  it('merges and deduplicates new releases from Google Books and Open Library', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        makeJsonResponse({
          items: [
            {
              id: 'g1',
              volumeInfo: {
                title: 'New Book 2026',
                authors: ['Writer One'],
                publishedDate: '2026-01-10',
                language: 'es',
                industryIdentifiers: [{ type: 'ISBN_13', identifier: '9788401337208' }],
              },
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        makeJsonResponse({
          docs: [
            {
              key: '/works/OL9W',
              title: 'New Book 2026',
              author_name: ['Writer One'],
              isbn: ['9788401337208'],
              first_publish_year: 2026,
              language: ['spa'],
            },
            {
              key: '/works/OL10W',
              title: 'Older Release 2025',
              author_name: ['Writer Two'],
              first_publish_year: 2025,
              language: ['spa'],
            },
          ],
        })
      );

    const items = await fetchNewReleases({ language: 'es', limit: 10 });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(String(fetchSpy.mock.calls[0][0])).toContain('langRestrict=es');
    expect(items).toHaveLength(2);
    expect(items[0].title).toBe('New Book 2026');
    expect(items[1].title).toBe('Older Release 2025');
  });

  it('fetches and aggregates author works summary', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        makeJsonResponse({
          docs: [
            {
              key: '/works/OL1W',
              title: 'Mistborn',
              author_name: ['Brandon Sanderson'],
              subject: ['Fantasy', 'Epic'],
              cover_i: 1234,
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        makeJsonResponse({
          items: [
            {
              id: 'gb2',
              volumeInfo: {
                title: 'The Way of Kings',
                authors: ['Brandon Sanderson'],
                categories: ['Fantasy'],
              },
            },
          ],
        })
      );

    const result = await fetchAuthorWorks('Brandon Sanderson', { language: 'global' });
    expect(result.author.name).toBe('Brandon Sanderson');
    expect(result.author.workCount).toBe(2);
    expect(result.author.topGenres[0]).toBe('Fantasy');
    expect(result.author.sampleCoverUrl).toBe('https://covers.openlibrary.org/b/id/1234-L.jpg');
  });

  it('falls back from Open Library daily and weekly trending to Google Books popular fiction', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(makeJsonResponse({}, false, 503))
      .mockResolvedValueOnce(makeJsonResponse({ works: [] }))
      .mockResolvedValueOnce(makeJsonResponse({ items: [] }))
      .mockResolvedValueOnce(
        makeJsonResponse({
          items: [
            {
              id: 'gb-pop-1',
              volumeInfo: {
                title: 'Popular Fallback Novel',
                authors: ['Popular Author'],
                language: 'en',
                publishedDate: '2025-05-01',
              },
            },
          ],
        })
      );

    const items = await fetchOpenLibraryTrending({ language: 'es', limit: 10 });
    expect(fetchSpy).toHaveBeenCalledTimes(4);
    expect(String(fetchSpy.mock.calls[2][0])).toContain('googleapis.com/books/v1/volumes');
    expect(String(fetchSpy.mock.calls[3][0])).not.toContain('langRestrict=');
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Popular Fallback Novel');
  });

  it('quotes multi-word subjects and maps localized Spanish genres for provider queries', async () => {
    expect(formatOpenLibrarySubjectQuery('Ciencia Ficción')).toBe('subject:"science fiction"');
    expect(formatGoogleBooksSubjectQuery('Fantasía')).toBe('subject:fantasy');

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(makeJsonResponse({ docs: [] }))
      .mockResolvedValueOnce(
        makeJsonResponse({
          items: [
            {
              id: 'gb-sf-1',
              volumeInfo: {
                title: 'Hyperion',
                authors: ['Dan Simmons'],
                categories: ['Science Fiction'],
                language: 'en',
              },
            },
          ],
        })
      );

    const items = await fetchOpenLibraryTrending({
      language: 'es',
      genre: 'Ciencia Ficción',
      limit: 10,
    });
    expect(decodeURIComponent(String(fetchSpy.mock.calls[0][0]))).toContain(
      'subject:"science fiction"'
    );
    expect(decodeURIComponent(String(fetchSpy.mock.calls[1][0]))).toContain(
      'subject:"science fiction"'
    );
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Hyperion');
  });

  it('deduplicates bilingual genre pills and localizes display labels', () => {
    const esPills = buildExploreGenrePills(
      ['Fantasía', 'Ciencia Ficción', 'fantasy'],
      ['fantasy', 'science fiction', 'mystery', 'history'],
      'es',
      6
    );
    expect(esPills.map((p) => p.key)).toEqual(['fantasy', 'science fiction', 'mystery', 'history']);
    expect(esPills.map((p) => p.label)).toEqual([
      'Fantasía',
      'Ciencia ficción',
      'Misterio',
      'Historia',
    ]);

    const enPills = buildExploreGenrePills(['Fantasía'], ['fantasy', 'science fiction'], 'en', 4);
    expect(enPills.map((p) => p.label)).toEqual(['Fantasy', 'Science Fiction']);
  });

  it('retries unrestricted Google Books query when language-restricted author lookup is empty', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('openlibrary.org/search.json')) {
        return makeJsonResponse({ docs: [] });
      }
      if (url.includes('langRestrict=es')) {
        return makeJsonResponse({ items: [] });
      }
      return makeJsonResponse({
        items: [
          {
            id: 'sk-1',
            volumeInfo: {
              title: 'It',
              authors: ['Stephen King'],
              language: 'en',
            },
          },
        ],
      });
    });

    const result = await fetchAuthorWorks('Stephen King', { language: 'es', limit: 10 });
    const urls = fetchSpy.mock.calls.map(([input]) => String(input));
    expect(urls.some((url) => url.includes('language%3Aspa'))).toBe(true);
    expect(urls.some((url) => url.includes('langRestrict=es'))).toBe(true);
    expect(
      urls.some(
        (url) => url.includes('googleapis.com/books/v1/volumes') && !url.includes('langRestrict=')
      )
    ).toBe(true);
    expect(result.books).toHaveLength(1);
    expect(result.books[0].title).toBe('It');
  });

  it('fuses duplicate editions across providers by stripped title+author keeping richest fields', () => {
    const deduped = deduplicateExploreBooks(
      [
        {
          id: 'ol:shining',
          title: 'El resplandor (Edición de bolsillo)',
          author: 'Stephen King',
          authors: ['Stephen King'],
          isbn: '9788497593793',
          workKey: '/works/OL81626W',
          publicationYear: 2003,
          totalPages: 1,
          coverUrl: 'https://covers.openlibrary.org/b/id/100-M.jpg',
          genres: ['Terror'],
          language: 'es',
          source: 'openlibrary',
        },
        {
          id: 'gb:shining',
          title: 'El resplandor',
          author: 'Stephen King',
          authors: ['Stephen King'],
          isbn: '9788497593799',
          publisher: 'Debolsillo',
          publicationYear: 1977,
          totalPages: 688,
          coverUrl: 'https://covers.openlibrary.org/b/id/100-L.jpg',
          synopsis: 'Danny Torrance llega al aislado hotel Overlook junto a sus padres.',
          genres: ['Horror', 'Thriller'],
          language: 'es',
          source: 'googlebooks',
        },
      ],
      10,
      'es'
    );

    expect(deduped).toHaveLength(1);
    expect(deduped[0]).toMatchObject({
      title: 'El resplandor',
      workKey: '/works/OL81626W',
      publisher: 'Debolsillo',
      publicationYear: 1977,
      totalPages: 688,
      coverUrl: 'https://covers.openlibrary.org/b/id/100-L.jpg',
      synopsis: 'Danny Torrance llega al aislado hotel Overlook junto a sus padres.',
    });
    expect(deduped[0].genres).toEqual(['Terror', 'Thriller']);
  });
});
