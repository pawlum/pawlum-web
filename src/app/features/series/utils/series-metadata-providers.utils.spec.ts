import { describe, expect, it } from 'vitest';
import {
  OpenLibrarySeriesSearchResponseSchema,
  WikidataSeriesSparqlResponseSchema,
} from '../schemas/series-metadata-lookup.schema';
import {
  buildWikidataSeriesSparqlQuery,
  extractSeriesOrdinal,
  isGenericSeriesNoise,
  mapOpenLibrarySeriesDocs,
  mapWikidataSeriesBindings,
} from './series-metadata-providers.utils';

describe('series-metadata-providers.utils', () => {
  it('builds a fast Wikidata EntitySearch SPARQL query with bidirectional volumes and media exclusions', () => {
    const query = buildWikidataSeriesSparqlQuery('Nacidos de la "bruma"', 'es');
    expect(query).toContain('SERVICE wikibase:mwapi');
    expect(query).toContain('bd:serviceParam wikibase:api "EntitySearch"');
    expect(query).toContain('mwapi:search "Nacidos de la \\"bruma\\""');
    expect(query).toContain('mwapi:language "es"');
    expect(query).toContain('wd:Q277759 wd:Q1667921 wd:Q14897293 wd:Q14406742 wd:Q21198342');
    expect(query).toContain('?series p:P527 ?partStmt');
    expect(query).toContain('?hasPart p:P179 ?partStmt');
    expect(query).toContain('FILTER NOT EXISTS { ?hasPart wdt:P31 wd:Q11424 }');
    expect(query).toContain('FILTER NOT EXISTS { ?hasPart wdt:P31 wd:Q5398426 }');
    expect(query).toContain('bd:serviceParam wikibase:language "es,en"');
  });

  it('flags generic genre/editorial labels as series noise and parses ordinals', () => {
    expect(isGenericSeriesNoise('Misterio')).toBe(true);
    expect(isGenericSeriesNoise('Thriller')).toBe(true);
    expect(isGenericSeriesNoise('Fantasy')).toBe(true);
    expect(isGenericSeriesNoise('Ficción')).toBe(true);
    expect(isGenericSeriesNoise('Debolsillo')).toBe(true);
    expect(isGenericSeriesNoise('Los juegos del hambre')).toBe(false);

    expect(extractSeriesOrdinal('Los juegos del hambre #1')).toBe(1);
    expect(extractSeriesOrdinal('Dune, Book 2')).toBe(2);
    expect(extractSeriesOrdinal('Mistborn - Libro 3')).toBe(3);
    expect(extractSeriesOrdinal('Akira Vol. 4')).toBe(4);
    expect(extractSeriesOrdinal('El imperio final')).toBeUndefined();
  });

  it('parses Wikidata SPARQL bindings, sorts volumes by ordinal, and detects completed status', () => {
    const rawPayload = {
      results: {
        bindings: [
          {
            series: { type: 'uri', value: 'http://www.wikidata.org/entity/Q12345' },
            seriesLabel: { value: 'Nacidos de la bruma' },
            seriesDescription: { value: '<p>Trilogía de fantasía épica.</p>' },
            authorLabel: { value: 'Brandon Sanderson' },
            volumeCount: { value: '3' },
            startTime: { value: '2006-07-17T00:00:00Z' },
            endTime: { value: '2008-10-14T00:00:00Z' },
            hasPartLabel: { value: 'El héroe de las eras' },
            ordinal: { value: '3' },
            partYear: { value: '2008-10-14T00:00:00Z' },
          },
          {
            series: { type: 'uri', value: 'http://www.wikidata.org/entity/Q12345' },
            seriesLabel: { value: 'Nacidos de la bruma' },
            hasPartLabel: { value: 'El imperio final' },
            ordinal: { value: '1' },
            partYear: { value: '2006-07-17T00:00:00Z' },
          },
          {
            series: { type: 'uri', value: 'http://www.wikidata.org/entity/Q12345' },
            seriesLabel: { value: 'Nacidos de la bruma' },
            hasPartLabel: { value: 'El pozo de la ascensión' },
            ordinal: { value: '2' },
            partYear: { value: '2007-08-21T00:00:00Z' },
          },
        ],
      },
    };

    const parsed = WikidataSeriesSparqlResponseSchema.safeParse(rawPayload);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const candidates = mapWikidataSeriesBindings(
      parsed.data.results?.bindings ?? [],
      'Nacidos de la bruma',
      'Brandon Sanderson'
    );

    expect(candidates).toHaveLength(1);
    const candidate = candidates[0];
    expect(candidate.id).toBe('wikidata:Q12345');
    expect(candidate.source).toBe('wikidata');
    expect(candidate.description).toBe('Trilogía de fantasía épica.');
    expect(candidate.expectedVolumes).toBe(3);
    expect(candidate.publicationStatus).toBe('completed');
    expect(candidate.authors).toEqual(['Brandon Sanderson']);
    expect(candidate.volumes.map((v) => v.volumeNumber)).toEqual([1, 2, 3]);
    expect(candidate.volumes.map((v) => v.title)).toEqual([
      'El imperio final',
      'El pozo de la ascensión',
      'El héroe de las eras',
    ]);
  });

  it('maps Open Library docs into a deduplicated series candidate', () => {
    const rawOl = {
      numFound: 2,
      docs: [
        {
          key: '/works/OL1W',
          title: 'The Final Empire',
          author_name: ['Brandon Sanderson'],
          first_publish_year: 2006,
        },
        {
          key: '/works/OL2W',
          title: 'The Well of Ascension',
          author_name: ['Brandon Sanderson'],
          first_publish_year: 2007,
        },
      ],
    };

    const parsed = OpenLibrarySeriesSearchResponseSchema.safeParse(rawOl);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const candidates = mapOpenLibrarySeriesDocs(
      parsed.data.docs ?? [],
      'Mistborn',
      'Brandon Sanderson'
    );

    expect(candidates).toHaveLength(1);
    expect(candidates[0].source).toBe('openlibrary');
    expect(candidates[0].expectedVolumes).toBe(2);
    expect(candidates[0].volumes).toHaveLength(2);
    expect(candidates[0].authors).toEqual(['Brandon Sanderson']);
  });

  it('returns empty array for generic noise queries in Open Library and drops conflicting authors', () => {
    const docs = [
      {
        key: '/works/OL1W',
        title: 'Murder on the Orient Express',
        author_name: ['Agatha Christie'],
      },
      { key: '/works/OL2W', title: 'Some Unrelated Book', author_name: ['Completely Different'] },
    ];
    expect(mapOpenLibrarySeriesDocs(docs, 'Misterio')).toEqual([]);
    expect(mapOpenLibrarySeriesDocs(docs, 'Thriller')).toEqual([]);
    expect(mapOpenLibrarySeriesDocs(docs, 'Fantasy')).toEqual([]);

    const filtered = mapOpenLibrarySeriesDocs(
      [
        { key: '/works/OL1W', title: 'The Hunger Games #1', author_name: ['Suzanne Collins'] },
        { key: '/works/OL2W', title: 'Unrelated Book', author_name: ['John Doe'] },
      ],
      'The Hunger Games',
      'Suzanne Collins'
    );
    expect(filtered).toHaveLength(1);
    expect(filtered[0].volumes).toHaveLength(1);
    expect(filtered[0].volumes[0].volumeNumber).toBe(1);
  });
});
