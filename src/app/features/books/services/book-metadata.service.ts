import { lookupBatchByIsbns } from '../utils/book-metadata-batch.utils';
import {
  BookMetadataError,
  isBookMetadataCandidate,
  searchByQuery,
} from '../utils/book-metadata-cache.utils';
export { BookMetadataError } from '../utils/book-metadata-cache.utils';
export type { BookMetadataErrorCode } from '../utils/book-metadata-cache.utils';
import { Injectable, inject } from '@angular/core';
import { ConfigurableMetadataProvider } from '../../../core/models/app-preferences.model';
import { AppPreferencesService } from '../../../core/services/app-preferences.service';
import { I18nService } from '@core/i18n/i18n.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import {
  BookMetadataCandidate,
  DuplicateLibraryMatch,
  MetadataProviderSource,
  MetadataSearchOptions,
} from '../models/book-metadata.model';
import { normalizeIsbn } from '../utils/isbn.utils';
import {
  findDuplicateBookInLibrary,
  hasAllKeyFields,
  mergeCandidates,
  SearchQueryHints,
  verifyStrictTitleAuthorCandidate,
} from '../utils/metadata-fusion.utils';
import {
  fetchCrossrefIsbnCandidates,
  fetchGoogleBooksIsbnCandidate,
  fetchOpenLibraryIsbnCandidate,
  fetchOpenLibraryWorkDetails,
  fetchOpenLibraryWorkEditions,
  fetchWikidataIsbnCandidates,
  probeOpenLibraryIsbnCover,
} from '../utils/metadata-providers.utils';
import { BooksService } from '@domain/books/services/books.service';
import { ImageOptimizerService } from './image-optimizer.service';

export { mergeCandidates } from '../utils/metadata-fusion.utils';
export type { SearchQueryHints } from '../utils/metadata-fusion.utils';

const MAX_CACHE_ENTRIES = 50;

@Injectable({ providedIn: 'root' })
export class BookMetadataService {
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly i18n = inject(I18nService);
  private readonly booksService = inject(BooksService);
  private readonly imageOptimizer = inject(ImageOptimizerService);
  private readonly metadataCache = inject(MetadataCacheService);

  private readonly isbnCache = new Map<string, BookMetadataCandidate>();
  private readonly queryCache = new Map<string, BookMetadataCandidate[]>();

  private assertOnline(): void {
    if (this.appPreferences.offlineMode()) {
      throw new BookMetadataError(
        'OFFLINE_MODE',
        '100% Offline Mode is active. Outbound metadata requests are blocked.'
      );
    }
  }

  private getEnabledOrderedProviders(): ConfigurableMetadataProvider[] {
    return this.appPreferences
      .metadataProviders()
      .filter((provider) => provider.enabled)
      .map((provider) => provider.id);
  }

  private expandProviderQuotaOrder(
    enabledProviders: readonly ConfigurableMetadataProvider[]
  ): MetadataProviderSource[] {
    const expanded: MetadataProviderSource[] = [];
    for (const id of enabledProviders) {
      if (id === 'archive') expanded.push('archive', 'crossref');
      else expanded.push(id);
    }
    return expanded;
  }

  clearSessionCache(): void {
    this.isbnCache.clear();
    this.queryCache.clear();
  }

  async lookupByIsbn(rawIsbn: string, signal?: AbortSignal): Promise<BookMetadataCandidate | null> {
    if (signal?.aborted) return null;

    const normalizedIsbn = normalizeIsbn(rawIsbn);
    if (!normalizedIsbn) {
      this.assertOnline();
      throw new BookMetadataError('INVALID_ISBN', 'Invalid ISBN checksum or format.');
    }

    const enabledProviders = this.getEnabledOrderedProviders();
    if (enabledProviders.length === 0) {
      this.assertOnline();
      return null;
    }

    const enabledSet = new Set(enabledProviders);
    const cacheKey = `${normalizedIsbn}|${enabledProviders.join(',')}`;
    const preferredLanguage = this.i18n.locale();
    const cached = this.getFromCache(this.isbnCache, cacheKey);
    if (cached) return cached;

    const persisted = await this.metadataCache.get<BookMetadataCandidate>(
      'book',
      `isbn:${cacheKey}`,
      preferredLanguage,
      isBookMetadataCandidate
    );
    if (persisted) {
      this.setInCache(this.isbnCache, cacheKey, persisted);
      return persisted;
    }

    this.assertOnline();
    if (signal?.aborted) return null;

    const primaryTasks: Promise<BookMetadataCandidate | null>[] = [];
    if (enabledSet.has('openlibrary')) {
      primaryTasks.push(fetchOpenLibraryIsbnCandidate(normalizedIsbn, signal));
    }
    if (enabledSet.has('googlebooks')) {
      primaryTasks.push(fetchGoogleBooksIsbnCandidate(normalizedIsbn, signal));
    }

    let resolved: BookMetadataCandidate | null = null;
    if (primaryTasks.length > 0) {
      const settled = await Promise.allSettled(primaryTasks);
      if (signal?.aborted) return null;
      if (settled.every((item) => item.status === 'rejected')) {
        throw new BookMetadataError(
          'LOOKUP_FAILED',
          'Enabled metadata providers failed during ISBN lookup.'
        );
      }

      for (const item of settled) {
        if (item.status === 'fulfilled' && item.value !== null) {
          resolved = resolved ? mergeCandidates(resolved, item.value) : item.value;
        }
      }
    }

    if (!resolved || !hasAllKeyFields(resolved)) {
      const secondaryRequests: Promise<BookMetadataCandidate[]>[] = [];
      if (enabledSet.has('wikidata')) {
        secondaryRequests.push(fetchWikidataIsbnCandidates(normalizedIsbn, signal));
      }
      if (enabledSet.has('archive')) {
        secondaryRequests.push(fetchCrossrefIsbnCandidates(normalizedIsbn, signal));
      }
      if (enabledSet.has('openlibrary') && resolved?.workKey) {
        secondaryRequests.push(
          fetchOpenLibraryWorkEditions(
            resolved.workKey,
            {
              title: resolved.title,
              author: resolved.author,
            },
            signal
          )
        );
      }

      const secondarySettled = await Promise.allSettled(secondaryRequests);
      if (signal?.aborted) return null;
      for (const settled of secondarySettled) {
        if (settled.status !== 'fulfilled') continue;
        for (const extra of settled.value) {
          resolved = resolved ? mergeCandidates(resolved, extra) : extra;
        }
      }
    }

    if (resolved && !resolved.coverUrl && enabledSet.has('openlibrary')) {
      if (signal?.aborted) return null;
      const probedCover = await probeOpenLibraryIsbnCover(normalizedIsbn, undefined, signal);
      if (signal?.aborted) return null;
      if (probedCover) resolved = { ...resolved, coverUrl: probedCover };
    }

    if (resolved && !signal?.aborted) {
      this.setInCache(this.isbnCache, cacheKey, resolved);
      void this.metadataCache.set('book', `isbn:${cacheKey}`, resolved, preferredLanguage);
    }
    return resolved;
  }

  async lookupBatchByIsbns(
    rawIsbns: readonly string[]
  ): Promise<Map<string, BookMetadataCandidate>> {
    return lookupBatchByIsbns(this.metadataContext(), rawIsbns);
  }

  verifyStrictTitleAuthorCandidate(
    book: { title: string; author: string; publisher?: string; publicationYear?: number },
    candidates: readonly BookMetadataCandidate[]
  ): BookMetadataCandidate | null {
    return verifyStrictTitleAuthorCandidate(book, candidates);
  }

  async searchByQuery(
    rawQuery: string,
    hints?: SearchQueryHints,
    options?: MetadataSearchOptions
  ): Promise<BookMetadataCandidate[]> {
    return searchByQuery(this.metadataContext(), rawQuery, hints, options);
  }

  /**
   * Fetches missing edition metadata (pages/cover) and work description/subjects for an Open Library candidate on demand.
   */
  async enrichCandidateOnApply(
    candidate: BookMetadataCandidate,
    signal?: AbortSignal
  ): Promise<BookMetadataCandidate> {
    if (this.appPreferences.offlineMode() || signal?.aborted || !candidate.workKey) {
      return candidate;
    }

    const needsEditions = !candidate.totalPages || !candidate.coverUrl;
    const needsWorkDetails = !candidate.synopsis?.trim() || !candidate.genre?.length;
    if (!needsEditions && !needsWorkDetails) {
      return candidate;
    }

    if (!this.getEnabledOrderedProviders().includes('openlibrary')) {
      return candidate;
    }

    let enriched = candidate;
    const preferredLanguage = this.i18n.locale();

    if (needsEditions) {
      try {
        const editions = await fetchOpenLibraryWorkEditions(
          candidate.workKey,
          {
            title: candidate.title,
            author: candidate.author,
          },
          signal
        );
        if (!signal?.aborted) {
          for (const edition of editions) {
            enriched = mergeCandidates(enriched, edition, preferredLanguage);
            if (hasAllKeyFields(enriched)) break;
          }
        }
      } catch {
        // Optional edition lookup must not fail candidate application
      }
    }

    if (signal?.aborted) {
      return enriched;
    }

    if (!enriched.synopsis?.trim() || !enriched.genre?.length) {
      try {
        const workDetails = await fetchOpenLibraryWorkDetails(candidate.workKey, signal);
        if (!signal?.aborted && workDetails) {
          enriched = {
            ...enriched,
            ...(!enriched.synopsis?.trim() && workDetails.synopsis
              ? { synopsis: workDetails.synopsis }
              : {}),
            ...(!enriched.genre?.length && workDetails.genre?.length
              ? { genre: workDetails.genre }
              : {}),
          };
        }
      } catch {
        // Optional work description lookup must not fail candidate application
      }
    }

    return enriched;
  }

  private metadataContext() {
    return {
      appPreferences: this.appPreferences,
      i18n: this.i18n,
      metadataCache: this.metadataCache,
      isbnCache: this.isbnCache,
      queryCache: this.queryCache,
      getEnabledOrderedProviders: () => this.getEnabledOrderedProviders(),
      assertOnline: () => this.assertOnline(),
      lookupByIsbn: (isbn: string, signal?: AbortSignal) => this.lookupByIsbn(isbn, signal),
      expandProviderQuotaOrder: (providers: readonly ConfigurableMetadataProvider[]) =>
        this.expandProviderQuotaOrder(providers),
      getFromCache: <T>(cache: Map<string, T>, key: string) => this.getFromCache(cache, key),
      setInCache: <T>(cache: Map<string, T>, key: string, value: T) =>
        this.setInCache(cache, key, value),
    };
  }

  private getFromCache<T>(cache: Map<string, T>, key: string): T | undefined {
    const value = cache.get(key);
    if (value !== undefined) {
      cache.delete(key);
      cache.set(key, value);
    }
    return value;
  }

  private setInCache<T>(cache: Map<string, T>, key: string, value: T): void {
    if (cache.has(key)) {
      cache.delete(key);
    } else if (cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) cache.delete(oldestKey);
    }
    cache.set(key, value);
  }

  async resolveLocalCover(coverUrl?: string): Promise<string | undefined> {
    this.assertOnline();
    const trimmed = coverUrl?.trim();
    if (!trimmed) return undefined;
    const optimized = await this.imageOptimizer.optimizeRemoteUrl(trimmed);
    return optimized || undefined;
  }

  findDuplicateInLibrary(
    input: { isbn?: string | null; title?: string | null; author?: string | null },
    excludeBookId?: string
  ): DuplicateLibraryMatch | null {
    return findDuplicateBookInLibrary(this.booksService.books(), input, excludeBookId);
  }
}
