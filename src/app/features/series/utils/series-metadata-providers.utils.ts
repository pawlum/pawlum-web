import { getLocaleCollator } from '@core/utils/date-formatter';
import { SeriesPublicationStatus } from '@domain/series/models/series.model';
import { sanitizeSynopsisText } from '../../books/schemas/metadata/metadata-common.schema';
import {
  computeAuthorSimilarityScore,
  computeTitleSimilarityScore,
  normalizeTextForComparison,
} from '../../books/utils/metadata-matching.utils';
import { fetchJsonWithTimeout } from '../../books/utils/metadata-providers.utils';
import { SagaMetadataCandidate, SagaVolumeReference } from '../models/series-metadata-lookup.model';
import {
  OpenLibrarySeriesDoc,
  OpenLibrarySeriesSearchResponseSchema,
  WikidataSeriesBinding,
  WikidataSeriesSparqlResponseSchema,
} from '../schemas/series-metadata-lookup.schema';

export const WIKIDATA_SPARQL_ENDPOINT = 'https://query.wikidata.org/sparql';
export const OPEN_LIBRARY_SEARCH_ENDPOINT = 'https://openlibrary.org/search.json';
export const WIKIDATA_SERIES_TIMEOUT_MS = 4500;
export const OPEN_LIBRARY_SERIES_TIMEOUT_MS = 3500;
const MAX_EXPECTED_VOLUMES = 500;

const GENERIC_SERIES_NOISE_TERMS = new Set<string>([
  'misterio',
  'mystery',
  'thriller',
  'ficcion',
  'fiction',
  'novela',
  'novel',
  'romance',
  'fantasia',
  'fantasy',
  'ciencia ficcion',
  'science fiction',
  'terror',
  'horror',
  'historia',
  'history',
  'biografia',
  'biography',
  'clasicos',
  'classics',
  'bestseller',
  'coleccion',
  'collection',
  'pocket',
  'debolsillo',
  'bolsillo',
]);

const SERIES_ORDINAL_REGEX = /(?:^|[\s,(:-])(?:#|book|libro|vol\.?|tomo)\s*(\d{1,3})\b/i;

export function isGenericSeriesNoise(rawName: string): boolean {
  const normalized = normalizeTextForComparison(rawName);
  if (!normalized || normalized.length < 2) return true;
  return GENERIC_SERIES_NOISE_TERMS.has(normalized);
}

export function extractSeriesOrdinal(raw?: string): number | undefined {
  if (!raw) return undefined;
  const match = SERIES_ORDINAL_REGEX.exec(raw);
  if (!match) return undefined;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > MAX_EXPECTED_VOLUMES) {
    return undefined;
  }
  return parsed;
}

function escapeSparqlLiteral(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\s+/g, ' ').trim();
}

export function buildWikidataSeriesSparqlQuery(
  seriesName: string,
  preferredLang: 'es' | 'en' = 'es'
): string {
  const escaped = escapeSparqlLiteral(seriesName);
  const langOrder = preferredLang === 'es' ? 'es,en' : 'en,es';

  return `
SELECT DISTINCT ?series ?seriesLabel ?seriesDescription ?authorLabel ?volumeCount ?startTime ?endTime ?hasPartLabel ?ordinal ?partYear WHERE {
  SERVICE wikibase:mwapi {
    bd:serviceParam wikibase:api "EntitySearch";
                    wikibase:endpoint "www.wikidata.org";
                    mwapi:search "${escaped}";
                    mwapi:language "${preferredLang}".
    ?series wikibase:apiOutputItem mwapi:item.
  }
  VALUES ?seriesType { wd:Q277759 wd:Q1667921 wd:Q14897293 wd:Q14406742 wd:Q21198342 }
  ?series wdt:P31 ?seriesType .
  OPTIONAL { ?series wdt:P50 ?author . }
  OPTIONAL { ?series wdt:P2635 ?volumeCount . }
  OPTIONAL { ?series wdt:P571 ?startTime . }
  OPTIONAL {
    { ?series wdt:P582 ?endTime . }
    UNION
    { ?series wdt:P576 ?endTime . }
  }
  OPTIONAL {
    {
      ?series p:P527 ?partStmt .
      ?partStmt ps:P527 ?hasPart .
      OPTIONAL { ?partStmt pq:P1545 ?ordinal . }
    }
    UNION
    {
      ?hasPart p:P179 ?partStmt .
      ?partStmt ps:P179 ?series .
      OPTIONAL { ?partStmt pq:P1545 ?ordinal . }
    }
    FILTER NOT EXISTS { ?hasPart wdt:P31 wd:Q11424 }
    FILTER NOT EXISTS { ?hasPart wdt:P31 wd:Q5398426 }
    OPTIONAL { ?hasPart wdt:P577 ?partYear . }
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "${langOrder}". }
}
LIMIT 60`.trim();
}

function parsePositiveInt(raw?: string): number | undefined {
  if (!raw) return undefined;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > MAX_EXPECTED_VOLUMES) {
    return undefined;
  }
  return parsed;
}

function parseYear(raw?: string): number | undefined {
  if (!raw) return undefined;
  const match = /^(\d{4})/.exec(raw.trim());
  if (!match) return undefined;
  const year = Number.parseInt(match[1], 10);
  return Number.isInteger(year) && year > 0 && year <= 3000 ? year : undefined;
}

function sortVolumesByOrdinal(volumes: SagaVolumeReference[]): SagaVolumeReference[] {
  const collator = getLocaleCollator();
  return [...volumes].sort((a, b) => {
    if (a.volumeNumber !== undefined && b.volumeNumber !== undefined) {
      if (a.volumeNumber !== b.volumeNumber) return a.volumeNumber - b.volumeNumber;
    } else if (a.volumeNumber !== undefined) {
      return -1;
    } else if (b.volumeNumber !== undefined) {
      return 1;
    }

    if (a.publicationYear !== undefined && b.publicationYear !== undefined) {
      if (a.publicationYear !== b.publicationYear) return a.publicationYear - b.publicationYear;
    }
    return collator.compare(a.title, b.title);
  });
}

function scoreSeriesCandidate(
  queryTitle: string,
  candidateTitle: string,
  queryAuthor: string | undefined,
  candidateAuthors: readonly string[],
  hasDescription: boolean,
  volumeCount: number
): number {
  let score = computeTitleSimilarityScore(queryTitle, candidateTitle);
  if (queryAuthor && candidateAuthors.length > 0) {
    const bestAuthorScore = Math.max(
      ...candidateAuthors.map((author) => computeAuthorSimilarityScore(queryAuthor, author))
    );
    score += bestAuthorScore * 0.4;
  }
  if (hasDescription) score += 10;
  if (volumeCount > 0) score += Math.min(volumeCount, 10);
  return Math.round(score);
}

interface WikidataSeriesAccumulator {
  id: string;
  externalUrl: string;
  title: string;
  description?: string;
  authors: Set<string>;
  explicitVolumeCount?: number;
  hasStartTime: boolean;
  hasEndTime: boolean;
  volumesByKey: Map<string, SagaVolumeReference>;
}

export function mapWikidataSeriesBindings(
  bindings: readonly WikidataSeriesBinding[],
  queryTitle: string,
  queryAuthor?: string
): SagaMetadataCandidate[] {
  const grouped = new Map<string, WikidataSeriesAccumulator>();

  for (const row of bindings) {
    const entityUri = row.series?.value;
    if (!entityUri) continue;

    const qidMatch = /(Q\d+)$/.exec(entityUri);
    const id = qidMatch ? `wikidata:${qidMatch[1]}` : `wikidata:${entityUri}`;
    const title = row.seriesLabel?.value?.trim();
    if (!title || /^Q\d+$/.test(title)) continue;

    let acc = grouped.get(id);
    if (!acc) {
      acc = {
        id,
        externalUrl: entityUri,
        title,
        authors: new Set<string>(),
        hasStartTime: false,
        hasEndTime: false,
        volumesByKey: new Map<string, SagaVolumeReference>(),
      };
      grouped.set(id, acc);
    }

    const description = sanitizeSynopsisText(row.seriesDescription?.value);
    if (description && (!acc.description || description.length > acc.description.length)) {
      acc.description = description;
    }

    const author = row.authorLabel?.value?.trim();
    if (author && !/^Q\d+$/.test(author)) {
      acc.authors.add(author);
    }

    const volCount = parsePositiveInt(row.volumeCount?.value);
    if (volCount !== undefined) {
      acc.explicitVolumeCount = Math.max(acc.explicitVolumeCount ?? 0, volCount);
    }

    if (row.startTime?.value) acc.hasStartTime = true;
    if (row.endTime?.value) acc.hasEndTime = true;

    const partTitle = row.hasPartLabel?.value?.trim();
    if (partTitle && !/^Q\d+$/.test(partTitle)) {
      const partKey = normalizeTextForComparison(partTitle);
      if (partKey) {
        const volumeNumber = parsePositiveInt(row.ordinal?.value);
        const publicationYear = parseYear(row.partYear?.value);
        const existingVol = acc.volumesByKey.get(partKey);
        acc.volumesByKey.set(partKey, {
          title: existingVol?.title ?? partTitle,
          volumeNumber: existingVol?.volumeNumber ?? volumeNumber,
          publicationYear: existingVol?.publicationYear ?? publicationYear,
        });
      }
    }
  }

  const candidates: SagaMetadataCandidate[] = [];
  for (const acc of grouped.values()) {
    const authors = Array.from(acc.authors);
    const volumes = sortVolumesByOrdinal(Array.from(acc.volumesByKey.values()));
    const expectedVolumes =
      acc.explicitVolumeCount ?? (volumes.length > 0 ? volumes.length : undefined);
    const publicationStatus: SeriesPublicationStatus | undefined = acc.hasEndTime
      ? 'completed'
      : acc.hasStartTime
        ? 'ongoing'
        : undefined;

    candidates.push({
      id: acc.id,
      source: 'wikidata',
      title: acc.title,
      authors,
      description: acc.description,
      expectedVolumes,
      publicationStatus,
      volumes,
      externalUrl: acc.externalUrl,
      matchScore: scoreSeriesCandidate(
        queryTitle,
        acc.title,
        queryAuthor,
        authors,
        Boolean(acc.description),
        volumes.length
      ),
    });
  }

  return candidates.sort((a, b) => b.matchScore - a.matchScore);
}

export function mapOpenLibrarySeriesDocs(
  docs: readonly OpenLibrarySeriesDoc[],
  queryTitle: string,
  queryAuthor?: string
): SagaMetadataCandidate[] {
  if (docs.length === 0 || isGenericSeriesNoise(queryTitle)) return [];

  const authors = new Set<string>();
  const volumesByKey = new Map<string, SagaVolumeReference>();
  let firstKey: string | undefined;

  for (const doc of docs) {
    const docAuthors = (doc.author_name ?? []).map((a) => a.trim()).filter(Boolean);
    if (queryAuthor && docAuthors.length > 0) {
      const bestAuthorScore = Math.max(
        ...docAuthors.map((author) => computeAuthorSimilarityScore(queryAuthor, author))
      );
      if (bestAuthorScore < 2) continue;
    }

    if (!firstKey && doc.key) firstKey = doc.key;
    for (const author of docAuthors) {
      authors.add(author);
    }

    const title = doc.title?.trim();
    if (!title) continue;
    const key = normalizeTextForComparison(title);
    if (!key || volumesByKey.has(key)) continue;

    const volumeNumber = extractSeriesOrdinal(title);
    volumesByKey.set(key, {
      title,
      ...(volumeNumber !== undefined ? { volumeNumber } : {}),
      publicationYear: doc.first_publish_year,
    });
  }

  const volumes = sortVolumesByOrdinal(Array.from(volumesByKey.values()));
  if (volumes.length === 0) return [];

  const authorList = Array.from(authors).slice(0, 5);
  const expectedVolumes =
    volumes.length >= 2 && volumes.length <= MAX_EXPECTED_VOLUMES ? volumes.length : undefined;

  return [
    {
      id: `openlibrary:series:${normalizeTextForComparison(queryTitle) || 'lookup'}`,
      source: 'openlibrary',
      title: queryTitle.trim(),
      authors: authorList,
      expectedVolumes,
      volumes,
      externalUrl: `https://openlibrary.org/search?q=${encodeURIComponent(`series:"${queryTitle.trim()}"`)}`,
      matchScore: scoreSeriesCandidate(
        queryTitle,
        queryTitle,
        queryAuthor,
        authorList,
        false,
        volumes.length
      ),
    },
  ];
}

export async function fetchWikidataSeriesCandidates(
  seriesName: string,
  authorHint: string | undefined,
  preferredLang: 'es' | 'en',
  signal?: AbortSignal
): Promise<SagaMetadataCandidate[]> {
  const sparql = buildWikidataSeriesSparqlQuery(seriesName, preferredLang);
  const url = `${WIKIDATA_SPARQL_ENDPOINT}?format=json&query=${encodeURIComponent(sparql)}`;
  const raw = await fetchJsonWithTimeout(url, WIKIDATA_SERIES_TIMEOUT_MS, signal);
  const parsed = WikidataSeriesSparqlResponseSchema.safeParse(raw);
  if (!parsed.success) return [];

  const bindings = parsed.data.results?.bindings ?? [];
  return mapWikidataSeriesBindings(bindings, seriesName, authorHint);
}

export async function fetchOpenLibrarySeriesCandidates(
  seriesName: string,
  authorHint: string | undefined,
  signal?: AbortSignal
): Promise<SagaMetadataCandidate[]> {
  const cleanName = seriesName.trim().replace(/"/g, '');
  const cleanAuthor = authorHint?.trim().replace(/"/g, '');
  const queryParts = [`series:"${cleanName}"`];
  if (cleanAuthor) {
    queryParts.push(`author:"${cleanAuthor}"`);
  }

  const url = `${OPEN_LIBRARY_SEARCH_ENDPOINT}?q=${encodeURIComponent(queryParts.join(' '))}&fields=key,title,author_name,first_publish_year&limit=15`;
  const raw = await fetchJsonWithTimeout(url, OPEN_LIBRARY_SERIES_TIMEOUT_MS, signal);
  const parsed = OpenLibrarySeriesSearchResponseSchema.safeParse(raw);
  if (!parsed.success) return [];

  const docs = parsed.data.docs ?? [];
  return mapOpenLibrarySeriesDocs(docs, seriesName, authorHint);
}
