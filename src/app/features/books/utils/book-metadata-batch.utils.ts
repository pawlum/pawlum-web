import type { BookMetadataCandidate } from '../models/book-metadata.model';
import { normalizeIsbn } from './isbn.utils';
import { mergeCandidates } from './metadata-fusion.utils';
import { fetchOpenLibraryIsbnBatch } from './metadata-providers.utils';
import { isBookMetadataCandidate, type MetadataContext } from './book-metadata-cache.utils';

const MAX_OPEN_LIBRARY_BATCH_SIZE = 20;

export async function lookupBatchByIsbns(
  ctx: MetadataContext,
  rawIsbns: readonly string[]
): Promise<Map<string, BookMetadataCandidate>> {
  const enabledProviders = ctx.getEnabledOrderedProviders();
  const enabledSet = new Set(enabledProviders);
  const result = new Map<string, BookMetadataCandidate>();
  if (enabledProviders.length === 0) {
    ctx.assertOnline();
    return result;
  }

  const providerSignature = enabledProviders.join(',');
  const preferredLanguage = ctx.i18n.locale();
  const uncachedIsbns: string[] = [];
  const seen = new Set<string>();

  for (const rawIsbn of rawIsbns) {
    const normalized = normalizeIsbn(rawIsbn);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);

    const cacheKey = `${normalized}|${providerSignature}`;
    const cached = ctx.getFromCache(ctx.isbnCache, cacheKey);
    if (cached) {
      result.set(normalized, cached);
      continue;
    }

    const persisted = await ctx.metadataCache.get<BookMetadataCandidate>(
      'book',
      `isbn:${cacheKey}`,
      preferredLanguage,
      isBookMetadataCandidate
    );
    if (persisted) {
      ctx.setInCache(ctx.isbnCache, cacheKey, persisted);
      result.set(normalized, persisted);
    } else {
      uncachedIsbns.push(normalized);
    }
  }

  if (uncachedIsbns.length === 0) {
    return result;
  }

  ctx.assertOnline();

  for (let i = 0; i < uncachedIsbns.length; i += MAX_OPEN_LIBRARY_BATCH_SIZE) {
    const chunk = uncachedIsbns.slice(i, i + MAX_OPEN_LIBRARY_BATCH_SIZE);

    if (enabledSet.has('openlibrary')) {
      try {
        const parsedMap = await fetchOpenLibraryIsbnBatch(chunk);
        for (const [isbn, candidate] of parsedMap.entries()) {
          result.set(isbn, candidate);
          if (candidate.coverUrl && candidate.totalPages) {
            const cacheKey = `${isbn}|${providerSignature}`;
            ctx.setInCache(ctx.isbnCache, cacheKey, candidate);
            void ctx.metadataCache.set('book', `isbn:${cacheKey}`, candidate, preferredLanguage);
          }
        }
      } catch {
        // Ignore transient batch chunk failures so per-ISBN fallback can recover
      }
    }

    const incompleteInChunk = chunk.filter((isbn) => {
      const current = result.get(isbn);
      return !current || !current.coverUrl || !current.totalPages;
    });

    if (incompleteInChunk.length > 0) {
      const fallbackResults = await Promise.allSettled(
        incompleteInChunk.map(async (isbn) => ({
          isbn,
          candidate: await ctx.lookupByIsbn(isbn),
        }))
      );

      for (const settled of fallbackResults) {
        if (settled.status !== 'fulfilled' || !settled.value.candidate) continue;
        const { isbn, candidate } = settled.value;
        const existing = result.get(isbn);
        const merged = existing ? mergeCandidates(existing, candidate) : candidate;
        const cacheKey = `${isbn}|${providerSignature}`;
        ctx.setInCache(ctx.isbnCache, cacheKey, merged);
        void ctx.metadataCache.set('book', `isbn:${cacheKey}`, merged, preferredLanguage);
        result.set(isbn, merged);
      }
    }
  }

  return result;
}
