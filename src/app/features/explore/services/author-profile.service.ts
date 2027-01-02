import { Injectable, inject, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import type {
  ExploreAuthorWorksResult,
  ExploreLanguageScope,
  ExploreResolvedLanguage,
} from '../models/explore.model';
import { isValidExploreAuthorWorksResult } from '../schemas/explore-author.schema';
import { fetchAuthorWorks, resolveExploreLanguage } from '../utils/explore-providers.utils';
import { AuthorPhotoController } from './author-photo.controller';
import { mergeAuthorProfile } from './author-profile-merge.utils';
import {
  fetchOpenLibraryAuthorProfile,
  fetchWikipediaAuthorSummary,
} from './author-profile-providers.utils';

const DAY_MS = 24 * 60 * 60 * 1000;
const AUTHOR_CACHE_TTL_MS = 14 * DAY_MS;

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

@Injectable({ providedIn: 'root' })
export class AuthorProfileService {
  private readonly photoController = new AuthorPhotoController(this);
  public readonly appPreferences = inject(AppPreferencesService);
  public readonly i18n = inject(I18nService);
  public readonly metadataCache = inject(MetadataCacheService);

  public readonly sessionCache = new Map<string, ExploreAuthorWorksResult>();
  public readonly negativePhotoCache = new Set<string>();
  public readonly inFlightPhotoPrefetches = new Set<string>();
  public readonly _authorPhotoUrls = signal<ReadonlyMap<string, string>>(new Map());
  readonly authorPhotoUrls = this._authorPhotoUrls.asReadonly();

  public resolveLanguage(
    scopeOverride?: ExploreLanguageScope,
    locale: 'es' | 'en' = this.i18n.locale()
  ): ExploreResolvedLanguage {
    return resolveExploreLanguage(
      scopeOverride ?? this.appPreferences.exploreLanguageScope(),
      locale
    );
  }

  public buildSessionKey(
    authorName: string,
    locale: string,
    language: ExploreResolvedLanguage
  ): string {
    return `${normalizeSearchText(authorName)}:${locale.toLowerCase()}:${language}`;
  }

  public buildAuthorCacheKey(normalizedName: string, language: ExploreResolvedLanguage): string {
    return `${normalizedName}:${language}`;
  }

  getPhotoUrl(authorName: string): string | undefined {
    const normalized = normalizeSearchText(authorName);
    if (!normalized) return undefined;
    return this._authorPhotoUrls().get(normalized);
  }

  async hydrateCachedPhotoUrls(authorNames: readonly string[]): Promise<void> {
    return this.photoController.hydrateCachedPhotoUrls(authorNames);
  }

  async prefetchAuthorPhotos(
    authorNames: readonly string[],
    options: PrefetchAuthorPhotosOptions = {}
  ): Promise<void> {
    return this.photoController.prefetchAuthorPhotos(authorNames, options);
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
      fetchOpenLibraryAuthorProfile(cleaned, options.signal),
      fetchWikipediaAuthorSummary(cleaned, locale, options.signal),
    ]);

    const baseWorks = worksResult.status === 'fulfilled' ? worksResult.value : null;
    const olProfile = olProfileResult.status === 'fulfilled' ? olProfileResult.value : null;
    const wikiSummary = wikiResult.status === 'fulfilled' ? wikiResult.value : null;

    if (!baseWorks && !olProfile && !wikiSummary) {
      return null;
    }

    const { author: enrichedAuthor, books } = mergeAuthorProfile(
      baseWorks,
      olProfile,
      wikiSummary,
      normalized,
      cleaned
    );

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

  public recordPhotoUrl(normalizedName: string, photoUrl: string | undefined): void {
    if (!photoUrl) return;
    const current = this._authorPhotoUrls();
    if (current.get(normalizedName) === photoUrl) return;
    const next = new Map(current);
    next.set(normalizedName, photoUrl);
    this._authorPhotoUrls.set(next);
  }
}
