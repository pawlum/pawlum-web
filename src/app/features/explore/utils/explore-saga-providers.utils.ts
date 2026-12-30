import { getLocaleCollator } from '@core/utils/date-formatter';
import * as z from 'zod';
import type { Book } from '@domain/books/models/book.model';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import { sanitizeSynopsisText } from '../../books/schemas/metadata/metadata-common.schema';
import {
  normalizeTextForComparison,
  scoreCandidateRelevance,
} from '../../books/utils/metadata-matching.utils';
import {
  fetchGoogleBooksSearchCandidates,
  fetchJsonWithTimeout,
  fetchOpenLibrarySearchCandidates,
} from '../../books/utils/metadata-providers.utils';
import type { SagaMetadataCandidate } from '../../series/models/series-metadata-lookup.model';
import { WikidataSeriesSparqlResponseSchema } from '../../series/schemas/series-metadata-lookup.schema';
import {
  extractSeriesOrdinal,
  isGenericSeriesNoise,
  mapWikidataSeriesBindings,
  OPEN_LIBRARY_SEARCH_ENDPOINT,
  OPEN_LIBRARY_SERIES_TIMEOUT_MS,
  WIKIDATA_SERIES_TIMEOUT_MS,
  WIKIDATA_SPARQL_ENDPOINT,
} from '../../series/utils/series-metadata-providers.utils';
import type {
  ExploreSagaItem,
  ExploreSagaRecommendationReason,
  ExploreSagaSource,
  ExploreSagaVolume,
  ExploreSagaVolumeMatch,
} from '../models/explore-saga.model';
import { buildTitleAuthorKey, normalizeBookIsbn } from './reader-taste-profile.utils';

const MAX_DESCRIPTION_LENGTH = 500;
const MAX_COVER_URLS = 4;
const MAX_VOLUMES_PER_SAGA = 100;
const VOLUME_HYDRATION_TIMEOUT_MS = 3500;
const VOLUME_HYDRATION_CONCURRENCY = 3;
const COVER_BACKFILL_CONCURRENCY = 2;
const COVER_BACKFILL_TIMEOUT_MS = 3000;

function escapeSparqlLiteral(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\s+/g, ' ').trim();
}

function truncateDescription(text?: string): string | undefined {
  const sanitized = sanitizeSynopsisText(text);
  if (!sanitized) return undefined;
  return sanitized.length > MAX_DESCRIPTION_LENGTH
    ? sanitized.slice(0, MAX_DESCRIPTION_LENGTH).trim()
    : sanitized;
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

const OpenLibraryAuthorSagaDocSchema = z.object({
  key: z.string().max(256).optional(),
  title: z.string().max(300).optional(),
  author_name: z.array(z.string().max(200)).max(20).optional(),
  first_publish_year: z.number().int().min(0).max(3000).optional(),
  series: z.array(z.string().max(200)).max(20).optional(),
  cover_i: z.number().int().positive().optional(),
  isbn: z.array(z.string().max(32)).max(20).optional(),
});

const OpenLibraryAuthorSagaResponseSchema = z.object({
  docs: z.array(OpenLibraryAuthorSagaDocSchema).max(60).optional(),
});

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

export async function fetchOpenLibraryAuthorSagas(
  authorName: string,
  options: { signal?: AbortSignal } = {}
): Promise<ExploreSagaItem[]> {
  const trimmedAuthor = authorName.trim();
  if (!trimmedAuthor) return [];

  const params = new URLSearchParams({
    q: `author:"${trimmedAuthor}"`,
    limit: '30',
    fields: 'key,title,author_name,first_publish_year,series,cover_i,isbn',
  });
  const url = `${OPEN_LIBRARY_SEARCH_ENDPOINT}?${params.toString()}`;
  const raw = await fetchJsonWithTimeout(url, OPEN_LIBRARY_SERIES_TIMEOUT_MS, options.signal);
  const parsed = OpenLibraryAuthorSagaResponseSchema.safeParse(raw);
  if (!parsed.success || !parsed.data.docs) return [];

  const now = Date.now();
  const grouped = new Map<
    string,
    {
      title: string;
      authors: Set<string>;
      volumesByKey: Map<string, ExploreSagaVolume>;
      coverUrls: Set<string>;
    }
  >();

  for (const rawDoc of parsed.data.docs) {
    const seriesNames = rawDoc.series ?? [];
    if (seriesNames.length === 0 || !rawDoc.title) continue;

    for (const rawSeries of seriesNames) {
      const volumeNumber = extractSeriesOrdinal(rawSeries) ?? extractSeriesOrdinal(rawDoc.title);
      const cleaned = rawSeries.replace(/\s*#?\d+.*$/, '').trim();
      if (isGenericSeriesNoise(cleaned)) continue;
      const normalizedKey = normalizeSeriesKey(cleaned);
      if (!normalizedKey || cleaned.length < 2) continue;

      let group = grouped.get(normalizedKey);
      if (!group) {
        group = {
          title: cleaned,
          authors: new Set<string>([trimmedAuthor]),
          volumesByKey: new Map<string, ExploreSagaVolume>(),
          coverUrls: new Set<string>(),
        };
        grouped.set(normalizedKey, group);
      }

      for (const a of rawDoc.author_name ?? []) {
        if (a.trim()) group.authors.add(a.trim());
      }

      const volKey = normalizeTextForComparison(rawDoc.title);
      if (!volKey || group.volumesByKey.has(volKey)) continue;

      const coverUrl = rawDoc.cover_i
        ? `https://covers.openlibrary.org/b/id/${rawDoc.cover_i}-M.jpg`
        : undefined;
      if (coverUrl && group.coverUrls.size < MAX_COVER_URLS) {
        group.coverUrls.add(coverUrl);
      }

      group.volumesByKey.set(volKey, {
        id: `${normalizedKey}:${volKey}`,
        title: rawDoc.title.trim(),
        author: rawDoc.author_name?.[0]?.trim() || trimmedAuthor,
        ...(volumeNumber !== undefined ? { volumeNumber } : {}),
        publicationYear: rawDoc.first_publish_year,
        isbn: rawDoc.isbn?.[0],
        coverUrl,
        workKey: rawDoc.key,
      });
    }
  }

  const results: ExploreSagaItem[] = [];
  for (const [normalizedKey, group] of grouped.entries()) {
    const volumes = Array.from(group.volumesByKey.values()).slice(0, MAX_VOLUMES_PER_SAGA);
    if (volumes.length < 2) continue;
    results.push({
      id: `ol-series:${normalizedKey}`,
      title: group.title,
      normalizedKey,
      authors: Array.from(group.authors).slice(0, 20),
      expectedVolumes: volumes.length,
      genres: [],
      coverUrls: Array.from(group.coverUrls).slice(0, MAX_COVER_URLS),
      volumes,
      source: 'openlibrary',
      fetchedAt: now,
    });
  }

  return results;
}

export function mapSagaCandidateToExploreSagaItem(
  candidate: SagaMetadataCandidate,
  reason?: ExploreSagaRecommendationReason,
  fetchedAt: number = Date.now(),
  genres: readonly string[] = []
): ExploreSagaItem {
  const normalizedKey =
    normalizeSeriesKey(candidate.title) || normalizeTextForComparison(candidate.id);
  const primaryAuthor = candidate.authors[0] ?? '';

  const volumes: ExploreSagaVolume[] = candidate.volumes
    .slice(0, MAX_VOLUMES_PER_SAGA)
    .map((vol, index) => ({
      id: `${normalizedKey}:${normalizeTextForComparison(vol.title) || index + 1}`,
      title: vol.title.trim(),
      author: primaryAuthor,
      ...(vol.volumeNumber !== undefined ? { volumeNumber: vol.volumeNumber } : {}),
      ...(vol.publicationYear !== undefined ? { publicationYear: vol.publicationYear } : {}),
    }));

  return {
    id: candidate.id,
    title: candidate.title.trim(),
    normalizedKey,
    authors: candidate.authors.slice(0, 20),
    ...(candidate.description ? { description: truncateDescription(candidate.description) } : {}),
    ...(candidate.expectedVolumes !== undefined
      ? { expectedVolumes: candidate.expectedVolumes }
      : {}),
    ...(candidate.publicationStatus ? { publicationStatus: candidate.publicationStatus } : {}),
    genres: genres.slice(0, 20),
    coverUrls: [],
    volumes,
    source: candidate.source,
    ...(reason ? { reason } : {}),
    ...(candidate.externalUrl ? { externalUrl: candidate.externalUrl } : {}),
    fetchedAt,
  };
}

function mergeVolumes(
  base: readonly ExploreSagaVolume[],
  incoming: readonly ExploreSagaVolume[]
): ExploreSagaVolume[] {
  const byKey = new Map<string, ExploreSagaVolume>();
  for (const vol of [...base, ...incoming]) {
    const key = normalizeTextForComparison(vol.title);
    if (!key) continue;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, vol);
      continue;
    }
    byKey.set(key, {
      ...prev,
      author: prev.author || vol.author,
      volumeNumber: prev.volumeNumber ?? vol.volumeNumber,
      publicationYear: prev.publicationYear ?? vol.publicationYear,
      isbn: prev.isbn ?? vol.isbn,
      coverUrl: prev.coverUrl ?? vol.coverUrl,
      totalPages: prev.totalPages ?? vol.totalPages,
      synopsis: prev.synopsis ?? vol.synopsis,
      genres: prev.genres?.length ? prev.genres : vol.genres,
      language: prev.language ?? vol.language,
      workKey: prev.workKey ?? vol.workKey,
    });
  }

  const collator = getLocaleCollator();
  return Array.from(byKey.values())
    .sort((a, b) => {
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
    })
    .slice(0, MAX_VOLUMES_PER_SAGA);
}

export function mergeExploreSagaItems(items: readonly ExploreSagaItem[]): ExploreSagaItem[] {
  const merged = new Map<string, ExploreSagaItem>();

  for (const item of items) {
    const key = item.normalizedKey || normalizeSeriesKey(item.title);
    if (!key) continue;

    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, item);
      continue;
    }

    const source: ExploreSagaSource = prev.source === item.source ? prev.source : 'hybrid';
    const authors = Array.from(new Set([...prev.authors, ...item.authors])).slice(0, 20);
    const genres = Array.from(new Set([...prev.genres, ...item.genres])).slice(0, 20);
    const coverUrls = Array.from(new Set([...prev.coverUrls, ...item.coverUrls])).slice(
      0,
      MAX_COVER_URLS
    );
    const volumes = mergeVolumes(prev.volumes, item.volumes);
    const description =
      (prev.description?.length ?? 0) >= (item.description?.length ?? 0)
        ? prev.description
        : item.description;

    merged.set(key, {
      ...prev,
      title: prev.title.length > 0 ? prev.title : item.title,
      authors,
      description,
      expectedVolumes: Math.max(prev.expectedVolumes ?? 0, item.expectedVolumes ?? 0) || undefined,
      publicationStatus: prev.publicationStatus ?? item.publicationStatus,
      genres,
      coverUrls,
      volumes,
      source,
      reason: prev.reason ?? item.reason,
      externalUrl: prev.externalUrl ?? item.externalUrl,
      fetchedAt: Math.max(prev.fetchedAt, item.fetchedAt),
    });
  }

  return Array.from(merged.values());
}

export function matchSagaVolumesWithLibrary(
  saga: ExploreSagaItem,
  libraryBooks: readonly Book[]
): ExploreSagaVolumeMatch[] {
  const byIsbn = new Map<string, Book>();
  const byTitleAuthor = new Map<string, Book>();
  const byTitleOnly = new Map<string, Book>();

  for (const book of libraryBooks) {
    const isbn = normalizeBookIsbn(book.isbn);
    if (isbn && !byIsbn.has(isbn)) byIsbn.set(isbn, book);
    if (book.title) {
      const taKey = buildTitleAuthorKey(book.title, book.author ?? '');
      if (!byTitleAuthor.has(taKey)) byTitleAuthor.set(taKey, book);
      const tKey = buildTitleAuthorKey(book.title, '');
      if (!byTitleOnly.has(tKey)) byTitleOnly.set(tKey, book);
    }
  }

  const targetSagaKey = saga.normalizedKey || normalizeSeriesKey(saga.title);
  return saga.volumes.map((volume) => {
    const isbn = normalizeBookIsbn(volume.isbn);
    const author = volume.author || saga.authors[0] || '';
    const existingBook =
      (isbn ? byIsbn.get(isbn) : undefined) ??
      byTitleAuthor.get(buildTitleAuthorKey(volume.title, author)) ??
      byTitleOnly.get(buildTitleAuthorKey(volume.title, ''));

    const alreadyLinkedToSaga = Boolean(
      existingBook?.series?.name && normalizeSeriesKey(existingBook.series.name) === targetSagaKey
    );

    return { volume, existingBook, alreadyLinkedToSaga };
  });
}

async function hydrateSingleVolume(
  volume: ExploreSagaVolume,
  fallbackAuthor: string,
  options: { signal?: AbortSignal; preferredLang?: 'es' | 'en' } = {}
): Promise<ExploreSagaVolume> {
  if (volume.coverUrl && volume.isbn && volume.totalPages && volume.totalPages > 0) {
    return volume;
  }

  const query = [volume.title, volume.author || fallbackAuthor].filter(Boolean).join(' ').trim();
  if (!query) return volume;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), VOLUME_HYDRATION_TIMEOUT_MS);
  const onAbort = (): void => controller.abort();
  options.signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const hint = {
      query,
      title: volume.title,
      author: volume.author || fallbackAuthor || undefined,
    };
    const [olRes, gbRes] = await Promise.allSettled([
      fetchOpenLibrarySearchCandidates(hint, controller.signal),
      fetchGoogleBooksSearchCandidates(hint, controller.signal),
    ]);
    const candidates = [
      ...(gbRes.status === 'fulfilled' ? gbRes.value : []),
      ...(olRes.status === 'fulfilled' ? olRes.value : []),
    ];
    if (candidates.length === 0) return volume;

    const context = {
      query,
      title: volume.title,
      author: volume.author || fallbackAuthor || undefined,
      preferredLanguage: options.preferredLang,
    };
    let best = candidates[0];
    let bestScore = scoreCandidateRelevance(best, context);
    for (let i = 1; i < candidates.length; i++) {
      const score = scoreCandidateRelevance(candidates[i], context);
      if (score > bestScore) {
        best = candidates[i];
        bestScore = score;
      }
    }

    return {
      ...volume,
      author: volume.author || best.author || fallbackAuthor,
      isbn: volume.isbn ?? best.isbn,
      coverUrl: volume.coverUrl ?? best.coverUrl,
      totalPages: volume.totalPages && volume.totalPages > 0 ? volume.totalPages : best.totalPages,
      synopsis: volume.synopsis ?? best.synopsis,
      genres: volume.genres?.length ? volume.genres : best.genre,
      language: volume.language ?? best.language,
      workKey: volume.workKey ?? best.workKey,
      publicationYear: volume.publicationYear ?? best.publicationYear,
    };
  } catch {
    return volume;
  } finally {
    clearTimeout(timeoutId);
    options.signal?.removeEventListener('abort', onAbort);
  }
}

function hasAnySagaCover(saga: ExploreSagaItem): boolean {
  return saga.coverUrls.length > 0 || saga.volumes.some((v) => Boolean(v.coverUrl));
}

export function backfillSagaCoversFromLibrary(
  sagas: readonly ExploreSagaItem[],
  libraryBooks: readonly Book[]
): ExploreSagaItem[] {
  if (sagas.length === 0 || libraryBooks.length === 0) {
    return [...sagas];
  }

  const bySeriesKey = new Map<string, { url: string; vol: number }>();
  const byTitleAuthor = new Map<string, string>();
  const byTitleOnly = new Map<string, string>();

  for (const book of libraryBooks) {
    const coverUrl = book.coverUrl?.trim();
    if (!coverUrl) continue;

    if (book.series?.name) {
      const sKey = normalizeSeriesKey(book.series.name);
      if (sKey) {
        const volNum = book.series.volumeNumber ?? Number.MAX_SAFE_INTEGER;
        const prev = bySeriesKey.get(sKey);
        if (!prev || volNum < prev.vol) {
          bySeriesKey.set(sKey, { url: coverUrl, vol: volNum });
        }
      }
    }

    if (book.title) {
      const taKey = buildTitleAuthorKey(book.title, book.author ?? '');
      if (!byTitleAuthor.has(taKey)) byTitleAuthor.set(taKey, coverUrl);
      const tKey = buildTitleAuthorKey(book.title, '');
      if (!byTitleOnly.has(tKey)) byTitleOnly.set(tKey, coverUrl);
    }
  }

  return sagas.map((saga) => {
    if (hasAnySagaCover(saga)) return saga;

    const sagaKey = saga.normalizedKey || normalizeSeriesKey(saga.title);
    let fallbackCover = sagaKey ? bySeriesKey.get(sagaKey)?.url : undefined;

    if (!fallbackCover) {
      for (const vol of saga.volumes) {
        const author = vol.author || saga.authors[0] || '';
        fallbackCover =
          byTitleAuthor.get(buildTitleAuthorKey(vol.title, author)) ??
          byTitleOnly.get(buildTitleAuthorKey(vol.title, ''));
        if (fallbackCover) break;
      }
    }

    if (!fallbackCover) return saga;
    return { ...saga, coverUrls: [fallbackCover] };
  });
}

async function resolveFirstVolumeRemoteCover(
  saga: ExploreSagaItem,
  options: { signal?: AbortSignal; preferredLang?: 'es' | 'en' } = {}
): Promise<string | undefined> {
  const firstVolume = saga.volumes[0];
  const title = firstVolume?.title?.trim() || saga.title.trim();
  const author = firstVolume?.author?.trim() || saga.authors[0]?.trim() || '';
  const query = [title, author].filter(Boolean).join(' ').trim();
  if (!query) return undefined;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), COVER_BACKFILL_TIMEOUT_MS);
  const onAbort = (): void => controller.abort();
  options.signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const hint = { query, title, author: author || undefined };
    const [olRes, gbRes] = await Promise.allSettled([
      fetchOpenLibrarySearchCandidates(hint, controller.signal),
      fetchGoogleBooksSearchCandidates(hint, controller.signal),
    ]);
    const candidates = [
      ...(gbRes.status === 'fulfilled' ? gbRes.value : []),
      ...(olRes.status === 'fulfilled' ? olRes.value : []),
    ].filter((c) => Boolean(c.coverUrl));
    if (candidates.length === 0) return undefined;

    const context = {
      query,
      title,
      author: author || undefined,
      preferredLanguage: options.preferredLang,
    };
    let best = candidates[0];
    let bestScore = scoreCandidateRelevance(best, context);
    for (let i = 1; i < candidates.length; i++) {
      const score = scoreCandidateRelevance(candidates[i], context);
      if (score > bestScore) {
        best = candidates[i];
        bestScore = score;
      }
    }
    return best.coverUrl;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeoutId);
    options.signal?.removeEventListener('abort', onAbort);
  }
}

export async function backfillSagaCoversRemotely(
  sagas: readonly ExploreSagaItem[],
  options: { signal?: AbortSignal; preferredLang?: 'es' | 'en' } = {}
): Promise<ExploreSagaItem[]> {
  if (sagas.length === 0 || options.signal?.aborted) {
    return [...sagas];
  }

  const missingIndices: number[] = [];
  for (let i = 0; i < sagas.length; i++) {
    if (!hasAnySagaCover(sagas[i])) {
      missingIndices.push(i);
    }
  }
  if (missingIndices.length === 0) {
    return [...sagas];
  }

  const result = [...sagas];
  let cursor = 0;

  const runWorker = async (): Promise<void> => {
    while (cursor < missingIndices.length) {
      if (options.signal?.aborted) break;
      const idx = missingIndices[cursor++];
      const saga = result[idx];
      const coverUrl = await resolveFirstVolumeRemoteCover(saga, options);
      if (coverUrl) {
        result[idx] = { ...saga, coverUrls: [coverUrl] };
      }
    }
  };

  const workerCount = Math.min(COVER_BACKFILL_CONCURRENCY, missingIndices.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return result;
}

export async function hydrateExploreSagaVolumes(
  saga: ExploreSagaItem,
  options: { signal?: AbortSignal; preferredLang?: 'es' | 'en' } = {}
): Promise<ExploreSagaItem> {
  const volumes = saga.volumes;
  if (volumes.length === 0 || options.signal?.aborted) return saga;

  const fallbackAuthor = saga.authors[0] ?? '';
  const hydrated: ExploreSagaVolume[] = new Array(volumes.length);
  let cursor = 0;

  const runWorker = async (): Promise<void> => {
    while (cursor < volumes.length) {
      if (options.signal?.aborted) break;
      const idx = cursor++;
      hydrated[idx] = await hydrateSingleVolume(volumes[idx], fallbackAuthor, options);
    }
  };

  const workerCount = Math.min(VOLUME_HYDRATION_CONCURRENCY, volumes.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

  const finalVolumes = volumes.map((vol, i) => hydrated[i] ?? vol);
  const coverUrls = Array.from(
    new Set([
      ...finalVolumes.map((v) => v.coverUrl).filter((url): url is string => Boolean(url)),
      ...saga.coverUrls,
    ])
  ).slice(0, MAX_COVER_URLS);

  const genres =
    saga.genres.length > 0
      ? saga.genres
      : Array.from(new Set(finalVolumes.flatMap((v) => v.genres ?? []))).slice(0, 20);

  return {
    ...saga,
    volumes: finalVolumes,
    coverUrls,
    genres,
    fetchedAt: Date.now(),
  };
}
