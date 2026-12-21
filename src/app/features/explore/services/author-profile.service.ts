import { Injectable, inject, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import type {
  ExploreAuthorSummary,
  ExploreAuthorWorksResult,
  ExploreLanguageScope,
} from '../models/explore.model';
import {
  isValidExploreAuthorWorksResult,
  parseOpenLibraryAuthorDetail,
  parseWikipediaAuthorSummary,
  pickBestOpenLibraryAuthorMatch,
} from '../schemas/explore-author.schema';
import { fetchAuthorWorks, resolveExploreLanguage } from '../utils/explore-providers.utils';

const DAY_MS = 24 * 60 * 60 * 1000;
const AUTHOR_CACHE_TTL_MS = 14 * DAY_MS;
const AUTHOR_PROFILE_TIMEOUT_MS = 6_000;

export interface LoadAuthorProfileOptions {
  readonly scopeOverride?: ExploreLanguageScope;
  readonly forceRefresh?: boolean;
  readonly limit?: number;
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
  private readonly _authorPhotoUrls = signal<ReadonlyMap<string, string>>(new Map());
  readonly authorPhotoUrls = this._authorPhotoUrls.asReadonly();

  private buildSessionKey(authorName: string, locale: string): string {
    return `${normalizeSearchText(authorName)}:${locale.toLowerCase()}`;
  }

  getPhotoUrl(authorName: string): string | undefined {
    const normalized = normalizeSearchText(authorName);
    if (!normalized) return undefined;
    return this._authorPhotoUrls().get(normalized);
  }

  async hydrateCachedPhotoUrls(authorNames: readonly string[]): Promise<void> {
    const locale = this.i18n.locale();
    const updates = new Map<string, string>(this._authorPhotoUrls());
    let changed = false;

    await Promise.all(
      authorNames.map(async (rawName) => {
        const normalized = normalizeSearchText(rawName);
        if (!normalized || updates.has(normalized)) return;

        const sessionKey = this.buildSessionKey(rawName, locale);
        const sessionHit = this.sessionCache.get(sessionKey);
        if (sessionHit?.author.photoUrl) {
          updates.set(normalized, sessionHit.author.photoUrl);
          changed = true;
          return;
        }

        const cached = await this.metadataCache.get<ExploreAuthorWorksResult>(
          'author',
          normalized,
          locale,
          isValidExploreAuthorWorksResult
        );
        if (cached?.author.photoUrl) {
          updates.set(normalized, cached.author.photoUrl);
          this.sessionCache.set(sessionKey, cached);
          changed = true;
        }
      })
    );

    if (changed) {
      this._authorPhotoUrls.set(updates);
    }
  }

  async getCachedAuthorProfile(
    authorName: string,
    locale = this.i18n.locale()
  ): Promise<ExploreAuthorWorksResult | null> {
    const normalized = normalizeSearchText(authorName);
    if (!normalized) return null;

    const sessionKey = this.buildSessionKey(authorName, locale);
    const sessionHit = this.sessionCache.get(sessionKey);
    if (sessionHit) {
      this.recordPhotoUrl(normalized, sessionHit.author.photoUrl);
      return sessionHit;
    }

    const cached = await this.metadataCache.get<ExploreAuthorWorksResult>(
      'author',
      normalized,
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
    const sessionKey = this.buildSessionKey(cleaned, locale);

    if (!options.forceRefresh) {
      const cached = await this.getCachedAuthorProfile(cleaned, locale);
      if (cached) {
        return cached;
      }
    }

    if (this.appPreferences.offlineMode()) {
      return null;
    }

    const language = resolveExploreLanguage(
      options.scopeOverride ?? this.appPreferences.exploreLanguageScope(),
      locale
    );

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
    this.recordPhotoUrl(normalized, enrichedAuthor.photoUrl);

    await this.metadataCache.set('author', normalized, result, locale, AUTHOR_CACHE_TTL_MS);

    return result;
  }

  clearSessionCache(): void {
    this.sessionCache.clear();
    this._authorPhotoUrls.set(new Map());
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
