import type { Book } from '@domain/books/models/book.model';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import { scoreCandidateRelevance } from '../../books/utils/metadata-matching.utils';
import {
  fetchGoogleBooksSearchCandidates,
  fetchOpenLibrarySearchCandidates,
} from '../../books/utils/metadata-providers.utils';
import type { ExploreSagaItem, ExploreSagaVolume } from '../models/explore-saga.model';
import { buildTitleAuthorKey } from './reader-taste-profile.utils';

const MAX_COVER_URLS = 4;
const VOLUME_HYDRATION_TIMEOUT_MS = 3500;
const VOLUME_HYDRATION_CONCURRENCY = 3;
const COVER_BACKFILL_CONCURRENCY = 2;
const COVER_BACKFILL_TIMEOUT_MS = 3000;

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
