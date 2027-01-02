import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import type { ExploreAuthorWorksResult, ExploreResolvedLanguage } from '../models/explore.model';
import {
  type AuthorPhotoCacheRecord,
  isValidAuthorPhotoCacheRecord,
  isValidExploreAuthorWorksResult,
} from '../schemas/explore-author.schema';
import {
  fetchOpenLibraryAuthorProfile,
  fetchWikipediaAuthorSummary,
} from './author-profile-providers.utils';

import type { AuthorProfileService, PrefetchAuthorPhotosOptions } from './author-profile.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const AUTHOR_PHOTO_HIT_TTL_MS = 14 * DAY_MS;
const AUTHOR_PHOTO_MISS_TTL_MS = 7 * DAY_MS;
const DEFAULT_PREFETCH_MAX_COUNT = 12;
const DEFAULT_PREFETCH_CONCURRENCY = 2;

export class AuthorPhotoController {
  constructor(private readonly owner: AuthorProfileService) {}

  async hydrateCachedPhotoUrls(authorNames: readonly string[]): Promise<void> {
    const locale = this.owner.i18n.locale();
    const language = this.owner.resolveLanguage(undefined, locale);
    const updates = new Map<string, string>(this.owner._authorPhotoUrls());
    let changed = false;

    await Promise.all(
      authorNames.map(async (rawName) => {
        const normalized = normalizeSearchText(rawName);
        if (!normalized || updates.has(normalized)) return;

        const sessionKey = this.owner.buildSessionKey(rawName, locale, language);
        const sessionHit = this.owner.sessionCache.get(sessionKey);
        if (sessionHit?.author.photoUrl) {
          updates.set(normalized, sessionHit.author.photoUrl);
          changed = true;
          return;
        }

        const cached = await this.owner.metadataCache.get<ExploreAuthorWorksResult>(
          'author',
          this.owner.buildAuthorCacheKey(normalized, language),
          locale,
          isValidExploreAuthorWorksResult
        );
        if (cached?.author.photoUrl) {
          updates.set(normalized, cached.author.photoUrl);
          this.owner.sessionCache.set(sessionKey, cached);
          this.owner.negativePhotoCache.delete(sessionKey);
          changed = true;
          return;
        }

        const photoCached = await this.owner.metadataCache.get<AuthorPhotoCacheRecord>(
          'author-photo',
          normalized,
          locale,
          isValidAuthorPhotoCacheRecord
        );
        if (photoCached) {
          if (photoCached.photoUrl) {
            updates.set(normalized, photoCached.photoUrl);
            this.owner.negativePhotoCache.delete(sessionKey);
            changed = true;
          } else {
            this.owner.negativePhotoCache.add(sessionKey);
          }
        }
      })
    );

    if (changed) {
      this.owner._authorPhotoUrls.set(updates);
    }
  }

  async prefetchAuthorPhotos(
    authorNames: readonly string[],
    options: PrefetchAuthorPhotosOptions = {}
  ): Promise<void> {
    if (
      this.owner.appPreferences.offlineMode() ||
      authorNames.length === 0 ||
      options.signal?.aborted
    ) {
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }

    const locale = this.owner.i18n.locale();
    const language = this.owner.resolveLanguage(undefined, locale);
    const maxCount = Math.max(1, options.maxCount ?? DEFAULT_PREFETCH_MAX_COUNT);
    const concurrency = Math.max(1, options.concurrency ?? DEFAULT_PREFETCH_CONCURRENCY);
    const knownPhotos = this.owner._authorPhotoUrls();
    const seen = new Set<string>();
    const queue: Array<{ name: string; normalized: string; sessionKey: string }> = [];

    for (const rawName of authorNames) {
      const cleaned = rawName.trim();
      const normalized = normalizeSearchText(cleaned);
      if (!cleaned || !normalized || seen.has(normalized)) continue;
      seen.add(normalized);

      const sessionKey = this.owner.buildSessionKey(cleaned, locale, language);
      if (
        knownPhotos.has(normalized) ||
        this.owner.negativePhotoCache.has(sessionKey) ||
        this.owner.inFlightPhotoPrefetches.has(sessionKey)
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
        if (options.signal?.aborted || this.owner.appPreferences.offlineMode()) return;
        const item = queue[cursor++];
        if (!item || this.owner.inFlightPhotoPrefetches.has(item.sessionKey)) continue;

        this.owner.inFlightPhotoPrefetches.add(item.sessionKey);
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
          this.owner.inFlightPhotoPrefetches.delete(item.sessionKey);
        }
      }
    };

    const workerCount = Math.min(concurrency, queue.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  }

  private async prefetchSingleAuthorPhoto(
    authorName: string,
    normalizedName: string,
    sessionKey: string,
    locale: 'es' | 'en',
    language: ExploreResolvedLanguage,
    signal?: AbortSignal
  ): Promise<void> {
    if (signal?.aborted || this.owner.appPreferences.offlineMode()) return;

    const sessionHit = this.owner.sessionCache.get(sessionKey);
    if (sessionHit?.author.photoUrl) {
      this.owner.negativePhotoCache.delete(sessionKey);
      this.owner.recordPhotoUrl(normalizedName, sessionHit.author.photoUrl);
      return;
    }

    const fullCached = await this.owner.metadataCache.get<ExploreAuthorWorksResult>(
      'author',
      this.owner.buildAuthorCacheKey(normalizedName, language),
      locale,
      isValidExploreAuthorWorksResult
    );
    if (fullCached?.author.photoUrl) {
      this.owner.sessionCache.set(sessionKey, fullCached);
      this.owner.negativePhotoCache.delete(sessionKey);
      this.owner.recordPhotoUrl(normalizedName, fullCached.author.photoUrl);
      return;
    }

    const photoCached = await this.owner.metadataCache.get<AuthorPhotoCacheRecord>(
      'author-photo',
      normalizedName,
      locale,
      isValidAuthorPhotoCacheRecord
    );
    if (photoCached) {
      if (photoCached.photoUrl) {
        this.owner.negativePhotoCache.delete(sessionKey);
        this.owner.recordPhotoUrl(normalizedName, photoCached.photoUrl);
      } else {
        this.owner.negativePhotoCache.add(sessionKey);
      }
      return;
    }

    if (signal?.aborted || this.owner.appPreferences.offlineMode()) return;

    let photoUrl: string | undefined;
    const wikiSummary = await fetchWikipediaAuthorSummary(authorName, locale, signal);
    if (signal?.aborted) return;
    photoUrl = wikiSummary?.photoUrl;

    if (!photoUrl && !this.owner.appPreferences.offlineMode()) {
      try {
        const olProfile = await fetchOpenLibraryAuthorProfile(authorName, signal);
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
      this.owner.negativePhotoCache.delete(sessionKey);
      this.owner.recordPhotoUrl(normalizedName, photoUrl);
      await this.owner.metadataCache.set(
        'author-photo',
        normalizedName,
        record,
        locale,
        AUTHOR_PHOTO_HIT_TTL_MS
      );
    } else {
      this.owner.negativePhotoCache.add(sessionKey);
      await this.owner.metadataCache.set(
        'author-photo',
        normalizedName,
        record,
        locale,
        AUTHOR_PHOTO_MISS_TTL_MS
      );
    }
  }
}
