import type { ConfigurableMetadataProvider } from '../../../core/models/app-preferences.model';
import type { AppPreferencesService } from '../../../core/services/app-preferences.service';
import type { I18nService } from '@core/i18n/i18n.service';
import type { MetadataCacheService } from '@core/services/metadata-cache.service';
import type {
  BookMetadataCandidate,
  MetadataProviderSource,
  MetadataSearchOptions,
} from '../models/book-metadata.model';
import { isValidIsbn } from './isbn.utils';
import {
  fuseEquivalentCandidates,
  parseStructuredSearchHint,
  rankBalancedCandidates,
  type SearchQueryHints,
} from './metadata-fusion.utils';
import {
  fetchAppleBooksSearchCandidates,
  fetchArchiveAndCrossrefCandidates,
  fetchGoogleBooksSearchCandidates,
  fetchOpenLibrarySearchCandidates,
  fetchWikidataSearchCandidates,
} from './metadata-providers.utils';

export type BookMetadataErrorCode = 'INVALID_ISBN' | 'LOOKUP_FAILED' | 'OFFLINE_MODE';

export class BookMetadataError extends Error {
  constructor(
    public readonly code: BookMetadataErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'BookMetadataError';
  }
}

export function isBookMetadataCandidate(value: unknown): value is BookMetadataCandidate {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { title?: unknown }).title === 'string' &&
    typeof (value as { author?: unknown }).author === 'string'
  );
}

function isBookMetadataCandidateArray(value: unknown): value is BookMetadataCandidate[] {
  return Array.isArray(value) && value.every(isBookMetadataCandidate);
}

export interface MetadataContext {
  appPreferences: AppPreferencesService;
  i18n: I18nService;
  metadataCache: MetadataCacheService;
  isbnCache: Map<string, BookMetadataCandidate>;
  queryCache: Map<string, BookMetadataCandidate[]>;
  getEnabledOrderedProviders(): ConfigurableMetadataProvider[];
  assertOnline(): void;
  lookupByIsbn(isbn: string, signal?: AbortSignal): Promise<BookMetadataCandidate | null>;
  expandProviderQuotaOrder(
    providers: readonly ConfigurableMetadataProvider[]
  ): MetadataProviderSource[];
  getFromCache<T>(cache: Map<string, T>, key: string): T | undefined;
  setInCache<T>(cache: Map<string, T>, key: string, value: T): void;
}
export async function searchByQuery(
  ctx: MetadataContext,
  rawQuery: string,
  hints?: SearchQueryHints,
  options?: MetadataSearchOptions
): Promise<BookMetadataCandidate[]> {
  const signal = options?.signal;
  const onProgress = options?.onProgress;
  if (signal?.aborted) return [];

  const parsedHint = parseStructuredSearchHint(rawQuery, hints);
  const { query } = parsedHint;
  if (query.length < 2) {
    ctx.assertOnline();
    return [];
  }

  const enabledProviders = ctx.getEnabledOrderedProviders();

  if (isValidIsbn(query)) {
    const match = await ctx.lookupByIsbn(query, signal);
    if (signal?.aborted) return [];
    const results = match ? [match] : [];
    onProgress?.({
      candidates: results,
      completedProviders: enabledProviders.length,
      totalProviders: enabledProviders.length,
      isFinal: true,
    });
    return results;
  }

  if (enabledProviders.length === 0) {
    ctx.assertOnline();
    return [];
  }

  const quotaLimit = ctx.appPreferences.metadataSearchQuota();
  const preferredLanguage = ctx.i18n.locale();
  const baseKey =
    hints?.title || hints?.author
      ? `${query.toLowerCase()}|t:${parsedHint.title?.toLowerCase() ?? ''}|a:${parsedHint.author?.toLowerCase() ?? ''}`
      : query.toLowerCase();
  const cacheKey = `${baseKey}|p:${enabledProviders.join(',')}|q:${quotaLimit}|l:${preferredLanguage}`;
  const rankingContext = {
    query,
    title: parsedHint.title,
    author: parsedHint.author,
    preferredLanguage,
  };
  const cached = ctx.getFromCache(ctx.queryCache, cacheKey);
  if (cached) {
    onProgress?.({
      candidates: cached,
      completedProviders: enabledProviders.length,
      totalProviders: enabledProviders.length,
      isFinal: true,
    });
    return cached;
  }

  const persisted = await ctx.metadataCache.get<BookMetadataCandidate[]>(
    'book',
    `query:${cacheKey}`,
    preferredLanguage,
    isBookMetadataCandidateArray
  );
  if (persisted && persisted.length > 0) {
    ctx.setInCache(ctx.queryCache, cacheKey, persisted);
    onProgress?.({
      candidates: persisted,
      completedProviders: enabledProviders.length,
      totalProviders: enabledProviders.length,
      isFinal: true,
    });
    return persisted;
  }

  ctx.assertOnline();
  if (signal?.aborted) return [];

  const providerRequests: Record<
    ConfigurableMetadataProvider,
    () => Promise<BookMetadataCandidate[]>
  > = {
    openlibrary: () => fetchOpenLibrarySearchCandidates(parsedHint, signal),
    googlebooks: () => fetchGoogleBooksSearchCandidates(parsedHint, signal),
    applebooks: () => fetchAppleBooksSearchCandidates(query, signal),
    wikidata: () => fetchWikidataSearchCandidates(query, signal),
    archive: () => fetchArchiveAndCrossrefCandidates(query, signal),
  };

  const fetchOrder: readonly ConfigurableMetadataProvider[] = [
    'openlibrary',
    'googlebooks',
    'applebooks',
    'wikidata',
    'archive',
  ];
  const enabledSet = new Set(enabledProviders);
  const providersToQuery = fetchOrder.filter((provider) => enabledSet.has(provider));
  const expandedOrder = ctx.expandProviderQuotaOrder(enabledProviders);
  const totalProviders = providersToQuery.length;

  let completedProviders = 0;
  let failedProviders = 0;
  const collected: BookMetadataCandidate[] = [];

  const providerPromises = providersToQuery.map((provider) =>
    providerRequests[provider]().then(
      (candidates) => {
        completedProviders++;
        if (candidates.length > 0) {
          collected.push(...candidates);
        }
        if (!signal?.aborted && (candidates.length > 0 || completedProviders === totalProviders)) {
          const fused = fuseEquivalentCandidates(collected, preferredLanguage);
          const ranked = rankBalancedCandidates(fused, quotaLimit, expandedOrder, rankingContext);
          onProgress?.({
            candidates: ranked,
            completedProviders,
            totalProviders,
            isFinal: completedProviders === totalProviders,
          });
        }
        return candidates;
      },
      (err) => {
        completedProviders++;
        failedProviders++;
        if (
          !signal?.aborted &&
          completedProviders === totalProviders &&
          failedProviders < totalProviders
        ) {
          const fused = fuseEquivalentCandidates(collected, preferredLanguage);
          const ranked = rankBalancedCandidates(fused, quotaLimit, expandedOrder, rankingContext);
          onProgress?.({
            candidates: ranked,
            completedProviders,
            totalProviders,
            isFinal: true,
          });
        }
        throw err;
      }
    )
  );

  await Promise.allSettled(providerPromises);

  if (signal?.aborted) return [];

  if (failedProviders === totalProviders) {
    throw new BookMetadataError('LOOKUP_FAILED', 'All metadata providers failed during search.');
  }

  const fused = fuseEquivalentCandidates(collected, preferredLanguage);
  const ranked = rankBalancedCandidates(fused, quotaLimit, expandedOrder, rankingContext);

  ctx.setInCache(ctx.queryCache, cacheKey, ranked);
  if (ranked.length > 0) {
    void ctx.metadataCache.set('book', `query:${cacheKey}`, ranked, preferredLanguage);
  }
  return ranked;
}
