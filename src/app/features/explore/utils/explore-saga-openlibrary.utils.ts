import * as z from 'zod';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import { normalizeTextForComparison } from '../../books/utils/metadata-matching.utils';
import { fetchJsonWithTimeout } from '../../books/utils/metadata-providers.utils';
import {
  extractSeriesOrdinal,
  isGenericSeriesNoise,
  OPEN_LIBRARY_SEARCH_ENDPOINT,
  OPEN_LIBRARY_SERIES_TIMEOUT_MS,
} from '../../series/utils/series-metadata-providers.utils';
import type { ExploreSagaItem, ExploreSagaVolume } from '../models/explore-saga.model';

const MAX_COVER_URLS = 4;
const MAX_VOLUMES_PER_SAGA = 100;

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
