import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Book } from '@domain/books/models/book.model';
import type { ExploreSagaItem } from '../models/explore-saga.model';
import { isValidExploreSagaItemArray } from '../schemas/explore-saga.schema';
import {
  buildWikidataAuthorSagasSparqlQuery,
  fetchOpenLibraryAuthorSagas,
  hydrateExploreSagaVolumes,
  mapSagaCandidateToExploreSagaItem,
  matchSagaVolumesWithLibrary,
  mergeExploreSagaItems,
} from './explore-saga-providers.utils';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'b-1',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 600,
    currentPage: 150,
    status: 'reading',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeSaga(overrides: Partial<ExploreSagaItem> = {}): ExploreSagaItem {
  return {
    id: 'wikidata:Q123',
    title: 'Dune',
    normalizedKey: 'dune',
    authors: ['Frank Herbert'],
    genres: ['Sci-Fi'],
    coverUrls: [],
    volumes: [
      { id: 'v1', title: 'Dune', author: 'Frank Herbert', volumeNumber: 1, isbn: '9780441172719' },
      { id: 'v2', title: 'Dune Messiah', author: 'Frank Herbert', volumeNumber: 2 },
    ],
    source: 'wikidata',
    fetchedAt: 1_700_000_000_000,
    ...overrides,
  };
}

describe('explore-saga-providers.utils', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds Wikidata author sagas SPARQL using wikidataId when provided', () => {
    const query = buildWikidataAuthorSagasSparqlQuery('Brandon Sanderson', 'Q457608', 'es');
    expect(query).toContain('?series wdt:P50 wd:Q457608 .');
    expect(query).toContain('wikibase:language "es,en"');
  });

  it('builds Wikidata author sagas SPARQL using EntitySearch fallback without QID', () => {
    const query = buildWikidataAuthorSagasSparqlQuery('Brandon Sanderson', undefined, 'en');
    expect(query).toContain('SERVICE wikibase:mwapi');
    expect(query).toContain('bd:serviceParam wikibase:api "EntitySearch"');
    expect(query).toContain('mwapi:search "Brandon Sanderson"');
    expect(query).toContain('mwapi:language "en"');
    expect(query).toContain('wd:Q277759 wd:Q1667921 wd:Q14897293 wd:Q14406742 wd:Q21198342');
    expect(query).toContain('?hasPart p:P179 ?partStmt');
    expect(query).toContain('FILTER NOT EXISTS { ?hasPart wdt:P31 wd:Q11424 }');
    expect(query).toContain('wikibase:language "en,es"');
  });

  it('skips generic noise series labels and extracts volume ordinals from Open Library author sagas', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          docs: [
            {
              key: '/works/OL1W',
              title: 'El imperio final',
              author_name: ['Brandon Sanderson'],
              series: ['Fantasía', 'Mistborn #1'],
            },
            {
              key: '/works/OL2W',
              title: 'El pozo de la ascensión',
              author_name: ['Brandon Sanderson'],
              series: ['Fantasía', 'Mistborn #2'],
            },
          ],
        }),
        { status: 200 }
      )
    );

    const sagas = await fetchOpenLibraryAuthorSagas('Brandon Sanderson');
    expect(sagas).toHaveLength(1);
    expect(sagas[0].title).toBe('Mistborn');
    expect(sagas[0].volumes.map((v) => v.volumeNumber)).toEqual([1, 2]);
  });

  it('merges duplicate sagas by normalizedKey into hybrid source with richest metadata', () => {
    const first = makeSaga({
      source: 'wikidata',
      description: 'Short',
      volumes: [{ id: 'v1', title: 'Dune', author: 'Frank Herbert', volumeNumber: 1 }],
    });
    const second = makeSaga({
      id: 'ol-series:dune',
      source: 'openlibrary',
      description: 'A much richer description of the classic science fiction saga.',
      coverUrls: ['https://covers.openlibrary.org/b/id/1-M.jpg'],
      volumes: [
        {
          id: 'v1-ol',
          title: 'Dune',
          author: 'Frank Herbert',
          isbn: '9780441172719',
          coverUrl: 'https://covers.openlibrary.org/b/id/1-M.jpg',
        },
        { id: 'v2-ol', title: 'Dune Messiah', author: 'Frank Herbert', volumeNumber: 2 },
      ],
    });

    const merged = mergeExploreSagaItems([first, second]);
    expect(merged).toHaveLength(1);
    expect(merged[0].source).toBe('hybrid');
    expect(merged[0].description).toContain('much richer');
    expect(merged[0].volumes).toHaveLength(2);
    expect(merged[0].volumes[0].isbn).toBe('9780441172719');
    expect(merged[0].volumes[0].volumeNumber).toBe(1);
    expect(isValidExploreSagaItemArray(merged)).toBe(true);
  });

  it('matches saga volumes with local library books by ISBN or title+author', () => {
    const saga = makeSaga();
    const books = [
      makeBook({
        id: 'lib-1',
        title: 'Dune (Edición Especial)',
        isbn: '978-0-441-17271-9',
        series: { id: 's-1', name: 'Dune', volumeNumber: 1 },
      }),
      makeBook({
        id: 'lib-2',
        title: 'Dune Messiah',
        author: 'Frank Herbert',
        status: 'completed',
      }),
    ];

    const matches = matchSagaVolumesWithLibrary(saga, books);
    expect(matches[0].existingBook?.id).toBe('lib-1');
    expect(matches[0].alreadyLinkedToSaga).toBe(true);
    expect(matches[1].existingBook?.id).toBe('lib-2');
    expect(matches[1].alreadyLinkedToSaga).toBe(false);
  });

  it('maps SagaMetadataCandidate into a schema-valid ExploreSagaItem', () => {
    const item = mapSagaCandidateToExploreSagaItem({
      id: 'wikidata:Q1',
      source: 'wikidata',
      title: 'Mistborn',
      authors: ['Brandon Sanderson'],
      expectedVolumes: 3,
      publicationStatus: 'completed',
      volumes: [{ title: 'The Final Empire', volumeNumber: 1, publicationYear: 2006 }],
      matchScore: 100,
    });
    expect(item.normalizedKey).toBe('mistborn');
    expect(item.volumes[0].volumeNumber).toBe(1);
    expect(isValidExploreSagaItemArray([item])).toBe(true);
  });

  it('hydrates missing volume metadata from Open Library / Google Books', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('openlibrary.org')) {
        return new Response(
          JSON.stringify({
            docs: [
              {
                key: '/works/OL1W',
                title: 'Dune Messiah',
                author_name: ['Frank Herbert'],
                cover_i: 999,
                isbn: ['9780441172696'],
                number_of_pages_median: 336,
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    });

    const saga = makeSaga({
      volumes: [{ id: 'v2', title: 'Dune Messiah', author: 'Frank Herbert', volumeNumber: 2 }],
    });
    const hydrated = await hydrateExploreSagaVolumes(saga);
    expect(hydrated.volumes[0].coverUrl).toContain('999');
    expect(hydrated.volumes[0].totalPages).toBe(336);
    expect(hydrated.coverUrls).toHaveLength(1);
  });

  it('prefers candidates matching preferredLang during volume hydration', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('googleapis.com')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'en-1',
                volumeInfo: {
                  title: 'Dune Messiah',
                  authors: ['Frank Herbert'],
                  language: 'en',
                  pageCount: 300,
                  description: 'English synopsis',
                  industryIdentifiers: [{ type: 'ISBN_13', identifier: '9780441172696' }],
                  imageLinks: { thumbnail: 'https://example.com/en.jpg' },
                },
              },
              {
                id: 'es-1',
                volumeInfo: {
                  title: 'Dune Messiah',
                  authors: ['Frank Herbert'],
                  language: 'es',
                  pageCount: 320,
                  description: 'Sinopsis en español',
                  industryIdentifiers: [{ type: 'ISBN_13', identifier: '9788497596824' }],
                  imageLinks: { thumbnail: 'https://example.com/es.jpg' },
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ docs: [] }), { status: 200 });
    });

    const saga = makeSaga({
      volumes: [{ id: 'v2', title: 'Dune Messiah', author: 'Frank Herbert', volumeNumber: 2 }],
    });
    const hydrated = await hydrateExploreSagaVolumes(saga, { preferredLang: 'es' });
    expect(hydrated.volumes[0].language).toBe('es');
    expect(hydrated.volumes[0].isbn).toBe('9788497596824');
    expect(hydrated.volumes[0].totalPages).toBe(320);
  });
});
