import { Injectable, inject, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import type {
  ExploreAuthorSummary,
  ExploreAuthorWorksResult,
  ExploreLanguageScope,
  ExploreResolvedLanguage,
} from '../models/explore.model';
import {
  type AuthorPhotoCacheRecord,
  isValidAuthorPhotoCacheRecord,
  isValidExploreAuthorWorksResult,
  parseOpenLibraryAuthorDetail,
  parseWikipediaAuthorSummary,
  pickBestOpenLibraryAuthorMatch,
} from '../schemas/explore-author.schema';
import { fetchAuthorWorks, resolveExploreLanguage } from '../utils/explore-providers.utils';

const DAY_MS = 24 * 60 * 60 * 1000;
const AUTHOR_CACHE_TTL_MS = 14 * DAY_MS;
const AUTHOR_PHOTO_HIT_TTL_MS = 14 * DAY_MS;
const AUTHOR_PHOTO_MISS_TTL_MS = 7 * DAY_MS;
const DEFAULT_PREFETCH_MAX_COUNT = 12;
const DEFAULT_PREFETCH_CONCURRENCY = 2;
const AUTHOR_PROFILE_TIMEOUT_MS = 6_000;

export interface LoadAuthorProfileOptions {
  readonly scopeOverride?: ExploreLanguageScope;
  readonly forceRefresh?: boolean;
  readonly limit?: number;
  readonly signal?: AbortSignal;
}

export interface PrefetchAuthorPhotosOptions {
  readonly maxCount?: number;
  readonly concurrency?: number;
  readonly signal?: AbortSignal;
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<unknown> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = (): void => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} for ${url}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

@Injectable({ providedIn: 'root' })
export class AuthorProfileService {
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly i18n = inject(I18nService);
  private readonly metadataCache = inject(MetadataCacheService);

  private readonly sessionCache = new Map<string, ExploreAuthorWorksResult>();
  private readonly negativePhotoCache = new Set<string>();
  private readonly inFlightPhotoPrefetches = new Set<string>();
  private readonly _authorPhotoUrls = signal<ReadonlyMap<string, string>>(new Map());
  readonly authorPhotoUrls = this._authorPhotoUrls.asReadonly();

  private resolveLanguage(
    scopeOverride?: ExploreLanguageScope,
    locale: 'es' | 'en' = this.i18n.locale()
  ): ExploreResolvedLanguage {
    return resolveExploreLanguage(
      scopeOverride ?? this.appPreferences.exploreLanguageScope(),
      locale
    );
  }

  private buildSessionKey(
    authorName: string,
    locale: string,
    language: ExploreResolvedLanguage
  ): string {
    return `${normalizeSearchText(authorName)}:${locale.toLowerCase()}:${language}`;
  }

  private buildAuthorCacheKey(normalizedName: string, language: ExploreResolvedLanguage): string {
    return `${normalizedName}:${language}`;
  }

  getPhotoUrl(authorName: string): string | undefined {
    const normalized = normalizeSearchText(authorName);
    if (!normalized) return undefined;
    return this._authorPhotoUrls().get(normalized);
  }

  async hydrateCachedPhotoUrls(authorNames: readonly string[]): Promise<void> {
    const locale = this.i18n.locale();
    const language = this.resolveLanguage(undefined, locale);
    const updates = new Map<string, string>(this._authorPhotoUrls());
    let changed = false;

    await Promise.all(
      authorNames.map(async (rawName) => {
        const normalized = normalizeSearchText(rawName);
        if (!normalized || updates.has(normalized)) return;

        const sessionKey = this.buildSessionKey(rawName, locale, language);
        const sessionHit = this.sessionCache.get(sessionKey);
        if (sessionHit?.author.photoUrl) {
          updates.set(normalized, sessionHit.author.photoUrl);
          changed = true;
          return;
        }

        const cached = await this.metadataCache.get<ExploreAuthorWorksResult>(
          'author',
          this.buildAuthorCacheKey(normalized, language),
          locale,
          isValidExploreAuthorWorksResult
        );
        if (cached?.author.photoUrl) {
          updates.set(normalized, cached.author.photoUrl);
          this.sessionCache.set(sessionKey, cached);
          this.negativePhotoCache.delete(sessionKey);
          changed = true;
          return;
        }

        const photoCached = await this.metadataCache.get<AuthorPhotoCacheRecord>(
          'author-photo',
          normalized,
          locale,
          isValidAuthorPhotoCacheRecord
        );
        if (photoCached) {
          if (photoCached.photoUrl) {
            updates.set(normalized, photoCached.photoUrl);
            this.negativePhotoCache.delete(sessionKey);
            changed = true;
          } else {
            this.negativePhotoCache.add(sessionKey);
          }
        }
      })
    );

    if (changed) {
      this._authorPhotoUrls.set(updates);
    }
  }

  async prefetchAuthorPhotos(
    authorNames: readonly string[],
    options: PrefetchAuthorPhotosOptions = {}
  ): Promise<void> {
    if (this.appPreferences.offlineMode() || authorNames.length === 0 || options.signal?.aborted) {
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }

    const locale = this.i18n.locale();
    const language = this.resolveLanguage(undefined, locale);
    const maxCount = Math.max(1, options.maxCount ?? DEFAULT_PREFETCH_MAX_COUNT);
    const concurrency = Math.max(1, options.concurrency ?? DEFAULT_PREFETCH_CONCURRENCY);
    const knownPhotos = this._authorPhotoUrls();
    const seen = new Set<string>();
    const queue: Array<{ name: string; normalized: string; sessionKey: string }> = [];

    for (const rawName of authorNames) {
      const cleaned = rawName.trim();
      const normalized = normalizeSearchText(cleaned);
      if (!cleaned || !normalized || seen.has(normalized)) continue;
      seen.add(normalized);

      const sessionKey = this.buildSessionKey(cleaned, locale, language);
      if (
        knownPhotos.has(normalized) ||
        this.negativePhotoCache.has(sessionKey) ||
        this.inFlightPhotoPrefetches.has(sessionKey)
      ) {
        continue;
      }

      queue.push({ name: cleaned, normalized, sessionKey });
      if (queue.length >= maxCount) break;
    }

    if (queue.length === 0) return;

    let cursor = 0;
    const worker = async (): Promise<void> => {
      while (cursor < queue.length) {
        if (options.signal?.aborted || this.appPreferences.offlineMode()) return;
        const item = queue[cursor++];
        if (!item || this.inFlightPhotoPrefetches.has(item.sessionKey)) continue;

        this.inFlightPhotoPrefetches.add(item.sessionKey);
        try {
          await this.prefetchSingleAuthorPhoto(
            item.name,
            item.normalized,
            item.sessionKey,
            locale,
            language,
            options.signal
          );
        } finally {
          this.inFlightPhotoPrefetches.delete(item.sessionKey);
        }
      }
    };

    const workerCount = Math.min(concurrency, queue.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  }

  async getCachedAuthorProfile(
    authorName: string,
    locale = this.i18n.locale(),
    language: ExploreResolvedLanguage = this.resolveLanguage(undefined, locale)
  ): Promise<ExploreAuthorWorksResult | null> {
    const normalized = normalizeSearchText(authorName);
    if (!normalized) return null;

    const sessionKey = this.buildSessionKey(authorName, locale, language);
    const sessionHit = this.sessionCache.get(sessionKey);
    if (sessionHit) {
      this.recordPhotoUrl(normalized, sessionHit.author.photoUrl);
      return sessionHit;
    }

    const cached = await this.metadataCache.get<ExploreAuthorWorksResult>(
      'author',
      this.buildAuthorCacheKey(normalized, language),
      locale,
      isValidExploreAuthorWorksResult
    );
    if (cached) {
      this.sessionCache.set(sessionKey, cached);
      this.recordPhotoUrl(normalized, cached.author.photoUrl);
      return cached;
    }

    return null;
  }

  async loadAuthorProfile(
    authorName: string,
    options: LoadAuthorProfileOptions = {}
  ): Promise<ExploreAuthorWorksResult | null> {
    const cleaned = authorName.trim();
    const normalized = normalizeSearchText(cleaned);
    if (!cleaned || !normalized) return null;

    const locale = this.i18n.locale();
    const language = this.resolveLanguage(options.scopeOverride, locale);
    const sessionKey = this.buildSessionKey(cleaned, locale, language);

    if (!options.forceRefresh) {
      const cached = await this.getCachedAuthorProfile(cleaned, locale, language);
      if (cached) {
        return cached;
      }
    }

    if (this.appPreferences.offlineMode()) {
      return null;
    }

    const [worksResult, olProfileResult, wikiResult] = await Promise.allSettled([
      fetchAuthorWorks(cleaned, {
        language,
        limit: options.limit ?? 30,
        signal: options.signal,
      }),
      this.fetchOpenLibraryAuthorProfile(cleaned, options.signal),
      this.fetchWikipediaAuthorSummary(cleaned, locale, options.signal),
    ]);

    const baseWorks = worksResult.status === 'fulfilled' ? worksResult.value : null;
    const olProfile = olProfileResult.status === 'fulfilled' ? olProfileResult.value : null;
    const wikiSummary = wikiResult.status === 'fulfilled' ? wikiResult.value : null;

    if (!baseWorks && !olProfile && !wikiSummary) {
      return null;
    }

    const books = baseWorks?.books ?? [];
    const mergedGenres = Array.from(
      new Set([...(baseWorks?.author.topGenres ?? []), ...(olProfile?.topSubjects ?? [])])
    ).slice(0, 6);

    const bio =
      (wikiSummary?.bio && wikiSummary.bio.length >= (olProfile?.bio?.length ?? 0)
        ? wikiSummary.bio
        : olProfile?.bio) ?? wikiSummary?.bio;

    const photoUrl = wikiSummary?.photoUrl ?? olProfile?.photoUrl;
    const birthYear = olProfile?.birthYear;
    const deathYear = olProfile?.deathYear;
    const country = wikiSummary?.country;

    const enrichedAuthor: ExploreAuthorSummary = {
      name: olProfile?.name ?? baseWorks?.author.name ?? cleaned,
      normalizedName: normalized,
      workCount: books.length,
      topGenres: mergedGenres,
      ...(baseWorks?.author.sampleCoverUrl
        ? { sampleCoverUrl: baseWorks.author.sampleCoverUrl }
        : {}),
      ...(photoUrl ? { photoUrl } : {}),
      ...(bio ? { bio } : {}),
      ...(birthYear !== undefined ? { birthYear } : {}),
      ...(deathYear !== undefined ? { deathYear } : {}),
      ...(country ? { country } : {}),
      ...(olProfile?.openLibraryAuthorKey
        ? { openLibraryAuthorKey: olProfile.openLibraryAuthorKey }
        : {}),
      ...(olProfile?.wikidataId ? { wikidataId: olProfile.wikidataId } : {}),
    };

    const result: ExploreAuthorWorksResult = {
      author: enrichedAuthor,
      books,
      fetchedAt: Date.now(),
    };

    this.sessionCache.set(sessionKey, result);
    if (enrichedAuthor.photoUrl) {
      this.negativePhotoCache.delete(sessionKey);
    }
    this.recordPhotoUrl(normalized, enrichedAuthor.photoUrl);

    await this.metadataCache.set(
      'author',
      this.buildAuthorCacheKey(normalized, language),
      result,
      locale,
      AUTHOR_CACHE_TTL_MS
    );

    return result;
  }

  clearSessionCache(): void {
    this.sessionCache.clear();
    this.negativePhotoCache.clear();
    this.inFlightPhotoPrefetches.clear();
    this._authorPhotoUrls.set(new Map());
  }

  private async prefetchSingleAuthorPhoto(
    authorName: string,
    normalizedName: string,
    sessionKey: string,
    locale: 'es' | 'en',
    language: ExploreResolvedLanguage,
    signal?: AbortSignal
  ): Promise<void> {
    if (signal?.aborted || this.appPreferences.offlineMode()) return;

    const sessionHit = this.sessionCache.get(sessionKey);
    if (sessionHit?.author.photoUrl) {
      this.negativePhotoCache.delete(sessionKey);
      this.recordPhotoUrl(normalizedName, sessionHit.author.photoUrl);
      return;
    }

    const fullCached = await this.metadataCache.get<ExploreAuthorWorksResult>(
      'author',
      this.buildAuthorCacheKey(normalizedName, language),
      locale,
      isValidExploreAuthorWorksResult
    );
    if (fullCached?.author.photoUrl) {
      this.sessionCache.set(sessionKey, fullCached);
      this.negativePhotoCache.delete(sessionKey);
      this.recordPhotoUrl(normalizedName, fullCached.author.photoUrl);
      return;
    }

    const photoCached = await this.metadataCache.get<AuthorPhotoCacheRecord>(
      'author-photo',
      normalizedName,
      locale,
      isValidAuthorPhotoCacheRecord
    );
    if (photoCached) {
      if (photoCached.photoUrl) {
        this.negativePhotoCache.delete(sessionKey);
        this.recordPhotoUrl(normalizedName, photoCached.photoUrl);
      } else {
        this.negativePhotoCache.add(sessionKey);
      }
      return;
    }

    if (signal?.aborted || this.appPreferences.offlineMode()) return;

    let photoUrl: string | undefined;
    const wikiSummary = await this.fetchWikipediaAuthorSummary(authorName, locale, signal);
    if (signal?.aborted) return;
    photoUrl = wikiSummary?.photoUrl;

    if (!photoUrl && !this.appPreferences.offlineMode()) {
      try {
        const olProfile = await this.fetchOpenLibraryAuthorProfile(authorName, signal);
        if (signal?.aborted) return;
        photoUrl = olProfile?.photoUrl;
      } catch {
        if (signal?.aborted) return;
        photoUrl = undefined;
      }
    }

    if (signal?.aborted) return;

    const record: AuthorPhotoCacheRecord = {
      photoUrl: photoUrl ?? null,
      checkedAt: Date.now(),
    };

    if (photoUrl) {
      this.negativePhotoCache.delete(sessionKey);
      this.recordPhotoUrl(normalizedName, photoUrl);
      await this.metadataCache.set(
        'author-photo',
        normalizedName,
        record,
        locale,
        AUTHOR_PHOTO_HIT_TTL_MS
      );
    } else {
      this.negativePhotoCache.add(sessionKey);
      await this.metadataCache.set(
        'author-photo',
        normalizedName,
        record,
        locale,
        AUTHOR_PHOTO_MISS_TTL_MS
      );
    }
  }

  private recordPhotoUrl(normalizedName: string, photoUrl: string | undefined): void {
    if (!photoUrl) return;
    const current = this._authorPhotoUrls();
    if (current.get(normalizedName) === photoUrl) return;
    const next = new Map(current);
    next.set(normalizedName, photoUrl);
    this._authorPhotoUrls.set(next);
  }

  private async fetchOpenLibraryAuthorProfile(
    authorName: string,
    signal?: AbortSignal
  ): Promise<{
    name: string;
    bio?: string;
    birthYear?: number;
    deathYear?: number;
    photoUrl?: string;
    openLibraryAuthorKey?: string;
    wikidataId?: string;
    topSubjects: readonly string[];
  } | null> {
    const searchUrl = `https://openlibrary.org/search/authors.json?q=${encodeURIComponent(authorName)}&limit=3`;
    const searchPayload = await fetchJsonWithTimeout(searchUrl, AUTHOR_PROFILE_TIMEOUT_MS, signal);
    const match = pickBestOpenLibraryAuthorMatch(searchPayload, authorName);
    if (!match) return null;

    let detail = null;
    try {
      const detailUrl = `https://openlibrary.org/authors/${match.key}.json`;
      const detailPayload = await fetchJsonWithTimeout(
        detailUrl,
        AUTHOR_PROFILE_TIMEOUT_MS,
        signal
      );
      detail = parseOpenLibraryAuthorDetail(detailPayload, match.key);
    } catch {
      detail = null;
    }

    return {
      name: match.name,
      bio: detail?.bio,
      birthYear: detail?.birthYear ?? match.birthYear,
      deathYear: detail?.deathYear ?? match.deathYear,
      photoUrl: detail?.photoUrl,
      openLibraryAuthorKey: detail?.openLibraryAuthorKey ?? match.key,
      wikidataId: detail?.wikidataId,
      topSubjects: match.topSubjects,
    };
  }

  private async fetchWikipediaAuthorSummary(
    authorName: string,
    locale: 'es' | 'en',
    signal?: AbortSignal
  ) {
    const slug = encodeURIComponent(authorName.trim().replace(/\s+/g, '_'));
    const primaryUrl = `https://${locale}.wikipedia.org/api/rest_v1/page/summary/${slug}`;
    try {
      const payload = await fetchJsonWithTimeout(primaryUrl, AUTHOR_PROFILE_TIMEOUT_MS, signal);
      const parsed = parseWikipediaAuthorSummary(payload);
      if (parsed) return parsed;
    } catch {
      // Fall back to English Wikipedia if localized lookup failed.
    }

    if (locale !== 'en') {
      try {
        const fallbackUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`;
        const fallbackPayload = await fetchJsonWithTimeout(
          fallbackUrl,
          AUTHOR_PROFILE_TIMEOUT_MS,
          signal
        );
        return parseWikipediaAuthorSummary(fallbackPayload);
      } catch {
        return null;
      }
    }

    return null;
  }
}
