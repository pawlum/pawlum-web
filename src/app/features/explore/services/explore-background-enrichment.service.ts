import { Injectable, inject } from '@angular/core';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { NetworkStatusService } from '@core/services/network-status.service';
import type { Book } from '@domain/books/models/book.model';
import { isSafeCoverUrl } from '@domain/books/schemas/book.schema';
import { BooksService } from '@domain/books/services/books.service';
import type { BookMetadataCandidate } from '@features/books/models/book-metadata.model';
import { BookMetadataService } from '@features/books/services/book-metadata.service';
import { ImageOptimizerService } from '@features/books/services/image-optimizer.service';
import type { ExploreBookItem } from '../models/explore.model';

/**
 * Root-scoped silent background hydrator for books added from Explore or Discovery Shelf.
 * Survives modal dismissal, respects offlineMode/network state, never overwrites user edits,
 * and aborts cleanly if the target book was deleted (e.g. via Undo).
 */
@Injectable({ providedIn: 'root' })
export class ExploreBackgroundEnrichmentService {
  private readonly booksService = inject(BooksService);
  private readonly bookMetadata = inject(BookMetadataService);
  private readonly imageOptimizer = inject(ImageOptimizerService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly networkStatus = inject(NetworkStatusService);

  private readonly activeHydrations = new Set<string>();

  enqueueBookHydration(bookId: string, item: ExploreBookItem): void {
    if (!bookId || this.activeHydrations.has(bookId)) {
      return;
    }
    if (this.appPreferences.offlineMode() || this.networkStatus.isOffline()) {
      return;
    }

    const remoteCover = this.extractHttpsUrl(item.coverUrl);
    const needsMetadata =
      Boolean(item.workKey) && (!item.synopsis?.trim() || !item.totalPages || item.totalPages <= 1);

    if (!remoteCover && !needsMetadata) {
      return;
    }

    this.activeHydrations.add(bookId);
    void this.runHydration(bookId, item, remoteCover, needsMetadata);
  }

  private async runHydration(
    bookId: string,
    item: ExploreBookItem,
    remoteCover: string | undefined,
    needsMetadata: boolean
  ): Promise<void> {
    try {
      const [initialOptimizedCover, enriched] = await Promise.all([
        remoteCover ? this.optimizeCoverSafely(remoteCover) : Promise.resolve(undefined),
        needsMetadata ? this.enrichMetadataSafely(item) : Promise.resolve(undefined),
      ]);

      let optimizedCover = initialOptimizedCover;
      const enrichedCover = this.extractHttpsUrl(enriched?.coverUrl);
      if (!optimizedCover && enrichedCover && enrichedCover !== remoteCover) {
        optimizedCover = await this.optimizeCoverSafely(enrichedCover);
      }

      const latest = this.booksService.books().find((book) => book.id === bookId);
      if (!latest) {
        // Book was removed (e.g. user clicked Undo) before hydration completed.
        return;
      }

      const patch = this.buildMissingFieldsPatch(
        latest,
        remoteCover,
        enrichedCover,
        optimizedCover,
        enriched
      );
      if (Object.keys(patch).length === 0) {
        return;
      }

      await this.booksService.update(
        bookId,
        {
          ...latest,
          ...patch,
          updatedAt: new Date().toISOString(),
        },
        { skipUndo: true }
      );
    } catch {
      // Background hydration is strictly best-effort and must never surface errors.
    } finally {
      this.activeHydrations.delete(bookId);
    }
  }

  private buildMissingFieldsPatch(
    latest: Book,
    originalRemoteCover: string | undefined,
    enrichedCover: string | undefined,
    optimizedCover: string | undefined,
    enriched: BookMetadataCandidate | undefined
  ): Partial<Book> {
    const patch: Partial<Book> = {};

    if (
      optimizedCover &&
      (!latest.coverUrl?.trim() || (originalRemoteCover && latest.coverUrl === originalRemoteCover))
    ) {
      patch.coverUrl = optimizedCover;
    } else if (!latest.coverUrl?.trim()) {
      const fallbackRemoteCover = originalRemoteCover ?? enrichedCover;
      if (fallbackRemoteCover && isSafeCoverUrl(fallbackRemoteCover)) {
        patch.coverUrl = fallbackRemoteCover;
      }
    }

    if (enriched) {
      if (!latest.synopsis?.trim() && enriched.synopsis?.trim()) {
        patch.synopsis = enriched.synopsis.trim();
      }
      if (
        (!latest.totalPages || latest.totalPages <= 1) &&
        typeof enriched.totalPages === 'number' &&
        Number.isFinite(enriched.totalPages) &&
        enriched.totalPages > 0
      ) {
        patch.totalPages = Math.round(enriched.totalPages);
      }
      if (!latest.publisher?.trim() && enriched.publisher?.trim()) {
        patch.publisher = enriched.publisher.trim();
      }
      if (!latest.isbn?.trim() && enriched.isbn?.trim()) {
        patch.isbn = enriched.isbn.trim();
      }
      if (!latest.publicationYear && enriched.publicationYear) {
        patch.publicationYear = enriched.publicationYear;
      }
      if ((!latest.genre || latest.genre.length === 0) && enriched.genre?.length) {
        patch.genre = [...enriched.genre];
      }
    }

    return patch;
  }

  private async optimizeCoverSafely(url: string): Promise<string | undefined> {
    if (this.appPreferences.offlineMode() || this.networkStatus.isOffline()) {
      return undefined;
    }
    try {
      const optimized = await this.imageOptimizer.optimizeRemoteUrl(url);
      return optimized || undefined;
    } catch {
      return undefined;
    }
  }

  private async enrichMetadataSafely(
    item: ExploreBookItem
  ): Promise<BookMetadataCandidate | undefined> {
    if (this.appPreferences.offlineMode() || this.networkStatus.isOffline()) {
      return undefined;
    }
    const candidate: BookMetadataCandidate = {
      id: item.id,
      title: item.title,
      author: item.author,
      isbn: item.isbn,
      workKey: item.workKey,
      publisher: item.publisher,
      publicationYear: item.publicationYear,
      totalPages: item.totalPages,
      coverUrl: item.coverUrl,
      synopsis: item.synopsis,
      genre: item.genres ? [...item.genres] : undefined,
      source: item.source,
    };
    try {
      return await this.bookMetadata.enrichCandidateOnApply(candidate);
    } catch {
      return undefined;
    }
  }

  private extractHttpsUrl(raw: string | undefined): string | undefined {
    const trimmed = raw?.trim();
    return trimmed && trimmed.startsWith('https://') && isSafeCoverUrl(trimmed)
      ? trimmed
      : undefined;
  }
}
