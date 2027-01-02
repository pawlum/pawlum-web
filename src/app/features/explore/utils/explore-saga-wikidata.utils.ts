import { fetchJsonWithTimeout } from '../../books/utils/metadata-providers.utils';
import type { SagaMetadataCandidate } from '../../series/models/series-metadata-lookup.model';
import { WikidataSeriesSparqlResponseSchema } from '../../series/schemas/series-metadata-lookup.schema';
import {
  mapWikidataSeriesBindings,
  WIKIDATA_SERIES_TIMEOUT_MS,
  WIKIDATA_SPARQL_ENDPOINT,
} from '../../series/utils/series-metadata-providers.utils';

function escapeSparqlLiteral(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\s+/g, ' ').trim();
}

export function buildWikidataAuthorSagasSparqlQuery(
  authorName: string,
  wikidataId?: string,
  preferredLang: 'es' | 'en' = 'es'
): string {
  const langOrder = preferredLang === 'es' ? 'es,en' : 'en,es';
  const cleanQid = wikidataId?.trim().match(/^Q\d+$/)?.[0];

  const authorClause = cleanQid
    ? `?series wdt:P50 wd:${cleanQid} .`
    : `SERVICE wikibase:mwapi {\n    bd:serviceParam wikibase:api "EntitySearch";\n                    wikibase:endpoint "www.wikidata.org";\n                    mwapi:search "${escapeSparqlLiteral(authorName)}";\n                    mwapi:language "${preferredLang}".\n    ?author wikibase:apiOutputItem mwapi:item.\n  }\n  ?series wdt:P50 ?author .`;

  return `
SELECT DISTINCT ?series ?seriesLabel ?seriesDescription ?authorLabel ?volumeCount ?startTime ?endTime ?hasPartLabel ?ordinal ?partYear WHERE {
  ${authorClause}
  VALUES ?seriesType { wd:Q277759 wd:Q1667921 wd:Q14897293 wd:Q14406742 wd:Q21198342 }
  ?series wdt:P31 ?seriesType .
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
LIMIT 120`.trim();
}

export async function fetchWikidataAuthorSagas(
  authorName: string,
  options: {
    wikidataId?: string;
    preferredLang?: 'es' | 'en';
    signal?: AbortSignal;
  } = {}
): Promise<SagaMetadataCandidate[]> {
  const trimmedAuthor = authorName.trim();
  if (!trimmedAuthor && !options.wikidataId) return [];

  const query = buildWikidataAuthorSagasSparqlQuery(
    trimmedAuthor,
    options.wikidataId,
    options.preferredLang ?? 'es'
  );
  const url = `${WIKIDATA_SPARQL_ENDPOINT}?format=json&query=${encodeURIComponent(query)}`;
  const raw = await fetchJsonWithTimeout(url, WIKIDATA_SERIES_TIMEOUT_MS, options.signal);
  const parsed = WikidataSeriesSparqlResponseSchema.safeParse(raw);
  if (!parsed.success || !parsed.data.results?.bindings) return [];

  return mapWikidataSeriesBindings(parsed.data.results.bindings, trimmedAuthor, trimmedAuthor);
}
