import { computed, inject, Injectable, signal } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { StorageAdapterService } from '../../../core/services/storage-adapter.service';
import { getLocaleCollator } from '../../../core/utils/date-formatter';
import { buildReadingYearsByBookMap } from '../../../core/utils/temporal-bounds.utils';
import { BookFormat, BookStatus } from '@domain/books/models/book.model';
import {
  CatalogFilterCriteria,
  CatalogSortOption,
  CatalogViewMode,
  DEFAULT_CATALOG_FILTER_CRITERIA,
} from '../models/catalog-filter.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import {
  buildBookSearchIndex,
  computeStatusCounts,
  countActiveFilters,
  countActiveSecondaryFilters,
  filterSecondaryIndexedBooks,
  normalizeSearchText,
  sortBooks,
} from '../utils/catalog-filter.utils';
import {
  normalizeGenreKey,
  normalizeGenreTag,
  normalizeShelfKey,
  normalizeShelfList,
  normalizeShelfTag,
} from '@domain/books/utils/tag-normalization.utils';
import { buildRootGenreTree, type RootGenreGroup } from '@domain/books/utils/genre-taxonomy.utils';

export {
  computeStatusCounts,
  countActiveFilters,
  countActiveSecondaryFilters,
  filterBooks,
  matchesCoverFilter,
  matchesFormat,
  matchesGenre,
  matchesGenres,
  matchesLentOnly,
  matchesMetadataFilter,
  matchesNormalizedSearch,
  matchesPageRange,
  matchesPublicationYearRange,
  matchesPublisher,
  matchesRating,
  matchesReadingYear,
  matchesSagaScope,
  matchesSearch,
  matchesSeries,
  matchesShelves,
  normalizeSearchText,
  sortBooks,
} from '../utils/catalog-filter.utils';

@Injectable({
  providedIn: 'root',
})
export class CatalogFilterService {
  private readonly storageAdapter = inject(StorageAdapterService);
  private readonly booksService = inject(BooksService);
  private readonly readingLogService = inject(ReadingLogService);
  private readonly i18n = inject(I18nService);

  readonly criteria = signal<CatalogFilterCriteria>({
    ...DEFAULT_CATALOG_FILTER_CRITERIA,
    genres: [...DEFAULT_CATALOG_FILTER_CRITERIA.genres],
    shelves: [...DEFAULT_CATALOG_FILTER_CRITERIA.shelves],
  });
  readonly viewMode = signal<CatalogViewMode>(this.storageAdapter.getCatalogViewMode());
  readonly sortOption = signal<CatalogSortOption>(this.storageAdapter.getCatalogSort());

  /**
   * Single-pass map of `bookId -> Set<readingYear>` built from Book dates and ReadingLog entries.
   */
  readonly readingYearsByBook = computed<ReadonlyMap<string, ReadonlySet<number>>>(() => {
    return buildReadingYearsByBookMap(
      this.booksService.books(),
      this.readingLogService.readingLogs()
    );
  });

  private readonly booksSearchIndex = computed(() =>
    buildBookSearchIndex(this.booksService.books())
  );

  private readonly secondaryFilteredBooks = computed(() => {
    const criteria = this.criteria();
    const hasSearch = criteria.searchQuery.trim().length > 0;
    if (!hasSearch && countActiveSecondaryFilters(criteria) === 0) {
      return this.booksService.books();
    }
    const readingYears = criteria.readingYear !== undefined ? this.readingYearsByBook() : undefined;
    return filterSecondaryIndexedBooks(this.booksSearchIndex(), criteria, readingYears);
  });

  readonly filteredBooks = computed(() => {
    const secondary = this.secondaryFilteredBooks();
    const status = this.criteria().status;
    const filtered =
      status === 'all' ? secondary : secondary.filter((book) => book.status === status);
    return sortBooks(filtered, this.sortOption(), this.i18n.intlLocale());
  });

  readonly statusCounts = computed(
    () => {
      return computeStatusCounts(this.secondaryFilteredBooks());
    },
    {
      equal: (a, b) =>
        a.all === b.all &&
        a.reading === b.reading &&
        a.completed === b.completed &&
        a.pending === b.pending &&
        a.abandoned === b.abandoned &&
        a.discarded === b.discarded,
    }
  );

  readonly activeSecondaryFilterCount = computed(() => {
    return countActiveSecondaryFilters(this.criteria());
  });

  readonly totalActiveFilterCount = computed(() => {
    return countActiveFilters(this.criteria());
  });

  readonly hasActiveFilters = computed(() => {
    return this.totalActiveFilterCount() > 0;
  });

  readonly totalBooksCount = computed(() => {
    return this.booksService.books().length;
  });

  readonly filteredBooksCount = computed(() => {
    return this.filteredBooks().length;
  });

  readonly selectedGenre = computed(() => {
    return this.criteria().genres[0];
  });

  readonly selectedGenres = computed(() => {
    return this.criteria().genres;
  });

  readonly rootGenreGroups = computed<RootGenreGroup[]>(() =>
    buildRootGenreTree(this.booksService.books(), this.i18n.locale())
  );

  readonly genreFrequencyList = computed<Array<{ tag: string; count: number }>>(() => {
    const counts = new Map<string, { tag: string; count: number }>();
    for (const book of this.booksService.books()) {
      if (!book.genre) {
        continue;
      }
      const seenInBook = new Set<string>();
      for (const rawTag of book.genre) {
        const tag = normalizeGenreTag(rawTag);
        const key = normalizeGenreKey(tag);
        if (!key || seenInBook.has(key)) {
          continue;
        }
        seenInBook.add(key);
        const existing = counts.get(key);
        if (existing) {
          existing.count++;
        } else {
          counts.set(key, { tag, count: 1 });
        }
      }
    }

    const collator = getLocaleCollator(this.i18n.intlLocale(), { sensitivity: 'base' });
    return Array.from(counts.values()).sort(
      (a, b) => b.count - a.count || collator.compare(a.tag, b.tag)
    );
  });

  readonly availableGenres = computed<string[]>(() => {
    return this.genreFrequencyList().map((entry) => entry.tag);
  });

  readonly availablePublishers = computed<Array<{ name: string; count: number }>>(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const book of this.booksService.books()) {
      const trimmed = book.publisher?.trim();
      if (!trimmed) {
        continue;
      }
      const key = normalizeSearchText(trimmed);
      if (!key) {
        continue;
      }
      const existing = counts.get(key);
      if (existing) {
        existing.count++;
      } else {
        counts.set(key, { name: trimmed, count: 1 });
      }
    }

    const collator = getLocaleCollator(this.i18n.intlLocale(), { sensitivity: 'base' });
    return Array.from(counts.values()).sort(
      (a, b) => b.count - a.count || collator.compare(a.name, b.name)
    );
  });

  readonly availableReadingYears = computed<number[]>(() => {
    const uniqueYears = new Set<number>();
    for (const years of this.readingYearsByBook().values()) {
      for (const year of years) {
        uniqueYears.add(year);
      }
    }
    return Array.from(uniqueYears).sort((a, b) => b - a);
  });

  readonly availableSeriesOptions = computed<Array<{ id: string; name: string; count: number }>>(
    () => {
      const counts = new Map<string, { id: string; name: string; count: number }>();
      for (const book of this.booksService.books()) {
        const rawId = book.series?.id?.trim();
        const rawName = (book.series?.name ?? book.seriesInfo?.seriesName)?.trim();
        if (!rawId && !rawName) {
          continue;
        }
        const id = rawId || rawName!;
        const name = rawName || rawId!;
        const key = id.toLowerCase();
        const existing = counts.get(key);
        if (existing) {
          existing.count++;
        } else {
          counts.set(key, { id, name, count: 1 });
        }
      }

      const collator = getLocaleCollator(this.i18n.intlLocale(), { sensitivity: 'base' });
      return Array.from(counts.values()).sort(
        (a, b) => b.count - a.count || collator.compare(a.name, b.name)
      );
    }
  );

  readonly shelfFrequencyList = computed<Array<{ tag: string; count: number }>>(() => {
    const counts = new Map<string, { tag: string; count: number }>();
    for (const book of this.booksService.books()) {
      if (!book.shelves || book.shelves.length === 0) {
        continue;
      }
      const seenInBook = new Set<string>();
      for (const rawShelf of book.shelves) {
        const tag = normalizeShelfTag(rawShelf);
        const key = normalizeShelfKey(tag);
        if (!key || seenInBook.has(key)) {
          continue;
        }
        seenInBook.add(key);
        const existing = counts.get(key);
        if (existing) {
          existing.count++;
        } else {
          counts.set(key, { tag, count: 1 });
        }
      }
    }
    const collator = getLocaleCollator(this.i18n.intlLocale());
    return Array.from(counts.values()).sort(
      (a, b) => b.count - a.count || collator.compare(a.tag, b.tag)
    );
  });

  setSearchQuery(searchQuery: string): void {
    this.criteria.update((c) => ({ ...c, searchQuery }));
  }

  setStatus(status: BookStatus | 'all'): void {
    this.criteria.update((c) => ({ ...c, status }));
  }

  setFormat(format: BookFormat['name'] | 'all'): void {
    this.criteria.update((c) => ({ ...c, format }));
  }

  setMinRating(minRating: number): void {
    this.criteria.update((c) => ({ ...c, minRating }));
  }

  setSeriesId(seriesId?: string): void {
    this.criteria.update((c) => ({ ...c, seriesId }));
  }

  setGenre(genre?: string): void {
    const normalized = genre ? normalizeGenreTag(genre) : undefined;
    this.criteria.update((c) => ({ ...c, genres: normalized ? [normalized] : [] }));
  }

  setGenres(genres: readonly string[]): void {
    const seen = new Set<string>();
    const normalized: string[] = [];
    for (const raw of genres) {
      const tag = normalizeGenreTag(raw);
      const key = normalizeGenreKey(tag);
      if (key && !seen.has(key)) {
        seen.add(key);
        normalized.push(tag);
      }
    }
    this.criteria.update((c) => ({ ...c, genres: normalized }));
  }

  toggleGenre(genre: string): void {
    const tag = normalizeGenreTag(genre);
    const targetKey = normalizeGenreKey(tag);
    if (!targetKey) {
      return;
    }
    this.criteria.update((c) => {
      const exists = c.genres.some((g) => normalizeGenreKey(g) === targetKey);
      const nextGenres = exists
        ? c.genres.filter((g) => normalizeGenreKey(g) !== targetKey)
        : [...c.genres, tag];
      return { ...c, genres: nextGenres };
    });
  }

  setShelves(shelves: readonly string[]): void {
    this.criteria.update((c) => ({ ...c, shelves: normalizeShelfList(shelves) }));
  }

  toggleShelf(shelf: string): void {
    const tag = normalizeShelfTag(shelf);
    const targetKey = normalizeShelfKey(tag);
    if (!targetKey) {
      return;
    }
    this.criteria.update((c) => {
      const exists = c.shelves.some((s) => normalizeShelfKey(s) === targetKey);
      const nextShelves = exists
        ? c.shelves.filter((s) => normalizeShelfKey(s) !== targetKey)
        : [...c.shelves, tag];
      return { ...c, shelves: nextShelves };
    });
  }

  setLentOnly(lentOnly: boolean): void {
    this.criteria.update((c) => ({ ...c, lentOnly }));
  }

  setCriteria(partial: Partial<CatalogFilterCriteria>): void {
    this.criteria.update((c) => ({
      ...c,
      ...partial,
      genres: partial.genres !== undefined ? [...partial.genres] : c.genres,
      shelves: partial.shelves !== undefined ? [...partial.shelves] : c.shelves,
    }));
  }

  resetFilters(): void {
    this.criteria.set({
      ...DEFAULT_CATALOG_FILTER_CRITERIA,
      genres: [...DEFAULT_CATALOG_FILTER_CRITERIA.genres],
      shelves: [...DEFAULT_CATALOG_FILTER_CRITERIA.shelves],
    });
  }

  setViewMode(viewMode: CatalogViewMode): void {
    this.viewMode.set(viewMode);
    this.storageAdapter.setCatalogViewMode(viewMode);
  }

  setSortOption(sortOption: CatalogSortOption): void {
    this.sortOption.set(sortOption);
    this.storageAdapter.setCatalogSort(sortOption);
  }
}
