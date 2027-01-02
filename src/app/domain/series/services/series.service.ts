import {
  initializeSeriesMetadata,
  rehydrateSeriesMetadata,
  countSagaStatuses,
  collectSagaMinutes,
  upsertSeriesMetadata,
  UpsertSeriesMetadataPayload,
} from '@domain/series/utils/series-filter-state.utils';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { TabSyncService } from '@core/services/tab-sync.service';
import { UndoHistoryService } from '@core/services/undo-history.service';
import { buildReadingYearsByBookMap } from '@core/utils/temporal-bounds.utils';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import {
  DEFAULT_SAGA_FILTER_STATE,
  SagaAggregation,
  SagaCoverFilter,
  SagaFilterState,
  SagaFilterStatus,
  SagaPublicationStatusFilter,
  SagaRatingFilter,
  SagaSortOption,
  SagaStatusCounts,
  SagaViewMode,
  SagaVolumeRangeFilter,
  SeriesMetadata,
} from '@domain/series/models/series.model';
import {
  buildExistingSeriesOptions,
  buildLinkedSeriesBooks,
  buildSagaAggregations,
  computeSagaFacetCounts,
  ExistingSeriesOption,
} from '@domain/series/utils/series-aggregation.utils';
import {
  countActiveSagaAdvancedFilters,
  matchesNormalizedSagaSearch,
  matchesSagaAdvancedFilters,
  matchesSagaStatusFilter,
  normalizeSeriesKey,
  sortSagas,
} from '@domain/series/utils/series.utils';

export type { ExistingSeriesOption } from '@domain/series/utils/series-aggregation.utils';

export type { UpsertSeriesMetadataPayload } from '@domain/series/utils/series-filter-state.utils';

@Injectable({ providedIn: 'root' })
export class SeriesService {
  private readonly booksService = inject(BooksService);
  private readonly readingLogService = inject(ReadingLogService);
  private readonly storage = inject(StorageAdapterService);
  private readonly tabSync = inject(TabSyncService);
  private readonly undoHistory = inject(UndoHistoryService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly storeName = 'seriesMetadata';
  private initPromise: Promise<void> | null = null;

  readonly metadata = signal<SeriesMetadata[]>([]);
  readonly searchQuery = signal<string>('');
  readonly statusFilter = signal<SagaFilterStatus>('all');
  readonly sortOption = signal<SagaSortOption>(this.storage.getSagaSort());
  readonly viewMode = signal<SagaViewMode>(this.storage.getSagaViewMode());
  readonly publicationStatus = signal<SagaPublicationStatusFilter>('all');
  readonly volumeRange = signal<SagaVolumeRangeFilter>('all');
  readonly ratingFilter = signal<SagaRatingFilter>('all');
  readonly formatFilter = signal<string>('all');
  readonly selectedGenres = signal<string[]>([]);
  readonly selectedAuthor = signal<string | undefined>(undefined);
  readonly selectedReadingYear = signal<number | undefined>(undefined);
  readonly coverFilter = signal<SagaCoverFilter>('all');

  readonly filterState = computed<SagaFilterState>(() => ({
    searchQuery: this.searchQuery(),
    status: this.statusFilter(),
    sort: this.sortOption(),
    publicationStatus: this.publicationStatus(),
    volumeRange: this.volumeRange(),
    ratingFilter: this.ratingFilter(),
    format: this.formatFilter(),
    genres: this.selectedGenres(),
    author: this.selectedAuthor(),
    readingYear: this.selectedReadingYear(),
    coverFilter: this.coverFilter(),
  }));

  readonly activeAdvancedFilterCount = computed<number>(() =>
    countActiveSagaAdvancedFilters(this.filterState())
  );

  private readonly readingYearsByBook = computed<ReadonlyMap<string, ReadonlySet<number>>>(() =>
    buildReadingYearsByBookMap(this.booksService.books(), this.readingLogService.readingLogs())
  );

  constructor() {
    void this.ensureInitialized();
    this.tabSync.onRemoteChange(
      ['seriesMetadata', 'factoryReset'],
      () => this.rehydrateFromStorage(),
      { destroyRef: this.destroyRef }
    );
  }

  async rehydrateFromStorage(): Promise<void> {
    await this.ensureInitialized();
    await rehydrateSeriesMetadata(this.storage, this.storeName, this.metadata);
  }

  ensureInitialized(): Promise<void> {
    this.initPromise ??= initializeSeriesMetadata(this.storage, this.storeName, this.metadata);
    return this.initPromise;
  }

  private readonly sagaTimedMinutesByBook = computed<ReadonlyMap<string, number>>(
    () => collectSagaMinutes(this.booksService.books(), this.readingLogService.readingLogs()),
    {
      equal: (a, b) => {
        if (a.size !== b.size) return false;
        for (const [key, value] of a.entries()) {
          if (b.get(key) !== value) return false;
        }
        return true;
      },
    }
  );

  readonly sagas = computed<SagaAggregation[]>(() =>
    buildSagaAggregations(this.booksService.books(), this.metadata(), this.sagaTimedMinutesByBook())
  );

  readonly existingSeriesOptions = computed<ExistingSeriesOption[]>(() =>
    buildExistingSeriesOptions(this.sagas(), this.metadata())
  );

  private readonly secondaryFilteredSagas = computed<SagaAggregation[]>(() => {
    const normalizedQuery = normalizeSeriesKey(this.searchQuery());
    const state = this.filterState();
    const yearsMap = this.readingYearsByBook();

    return this.sagas().filter(
      (saga) =>
        matchesNormalizedSagaSearch(saga, normalizedQuery) &&
        matchesSagaAdvancedFilters(saga, state, yearsMap)
    );
  });

  readonly statusCounts = computed<SagaStatusCounts>(
    () => countSagaStatuses(this.secondaryFilteredSagas()),
    {
      equal: (a, b) =>
        a.all === b.all &&
        a.reading === b.reading &&
        a.completed === b.completed &&
        a.pending === b.pending &&
        a.hasGaps === b.hasGaps &&
        a.dropped === b.dropped,
    }
  );

  readonly filteredSagas = computed<SagaAggregation[]>(() => {
    const status = this.statusFilter();
    const filtered =
      status === 'all'
        ? this.secondaryFilteredSagas()
        : this.secondaryFilteredSagas().filter((saga) => matchesSagaStatusFilter(saga, status));

    return sortSagas(filtered, this.sortOption());
  });

  readonly hasActiveFilters = computed<boolean>(() => {
    return (
      this.searchQuery().trim().length > 0 ||
      this.statusFilter() !== 'all' ||
      this.activeAdvancedFilterCount() > 0
    );
  });

  private readonly facetCounts = computed(() =>
    computeSagaFacetCounts(this.sagas(), this.readingYearsByBook())
  );

  readonly availableSagaGenres = computed<{ tag: string; count: number }[]>(
    () => this.facetCounts().genres
  );

  readonly availableSagaAuthors = computed<{ name: string; count: number }[]>(
    () => this.facetCounts().authors
  );

  readonly availableSagaFormats = computed<{ name: string; count: number }[]>(
    () => this.facetCounts().formats
  );

  readonly availableSagaReadingYears = computed<number[]>(() => this.facetCounts().readingYears);

  setSearchQuery(query: string): void {
    this.searchQuery.set(query);
  }

  setStatusFilter(status: SagaFilterStatus): void {
    this.statusFilter.set(status);
  }

  setSortOption(sort: SagaSortOption): void {
    this.sortOption.set(sort);
    this.storage.setSagaSort(sort);
  }

  setViewMode(mode: SagaViewMode): void {
    this.viewMode.set(mode);
    this.storage.setSagaViewMode(mode);
  }

  setPublicationStatus(status: SagaPublicationStatusFilter): void {
    this.publicationStatus.set(status);
  }

  setVolumeRange(range: SagaVolumeRangeFilter): void {
    this.volumeRange.set(range);
  }

  setRatingFilter(rating: SagaRatingFilter): void {
    this.ratingFilter.set(rating);
  }

  setFormatFilter(format: string): void {
    this.formatFilter.set(format || 'all');
  }

  setSelectedGenres(genres: readonly string[]): void {
    this.selectedGenres.set([...genres]);
  }

  setSelectedAuthor(author?: string): void {
    const trimmed = author?.trim();
    this.selectedAuthor.set(trimmed ? trimmed : undefined);
  }

  setSelectedReadingYear(year?: number): void {
    this.selectedReadingYear.set(
      typeof year === 'number' && Number.isFinite(year) ? year : undefined
    );
  }

  setCoverFilter(coverFilter: SagaCoverFilter): void {
    this.coverFilter.set(coverFilter);
  }

  patchFilterState(patch: Partial<SagaFilterState>): void {
    if (patch.searchQuery !== undefined) this.searchQuery.set(patch.searchQuery);
    if (patch.status !== undefined) this.statusFilter.set(patch.status);
    if (patch.sort !== undefined) this.setSortOption(patch.sort);
    if (patch.publicationStatus !== undefined) {
      this.publicationStatus.set(patch.publicationStatus);
    }
    if (patch.volumeRange !== undefined) this.volumeRange.set(patch.volumeRange);
    if (patch.ratingFilter !== undefined) this.ratingFilter.set(patch.ratingFilter);
    if (patch.format !== undefined) this.formatFilter.set(patch.format || 'all');
    if (patch.genres !== undefined) this.selectedGenres.set([...patch.genres]);
    if ('author' in patch) this.setSelectedAuthor(patch.author);
    if ('readingYear' in patch) this.setSelectedReadingYear(patch.readingYear);
    if (patch.coverFilter !== undefined) this.coverFilter.set(patch.coverFilter);
  }

  resetFilters(): void {
    this.searchQuery.set(DEFAULT_SAGA_FILTER_STATE.searchQuery);
    this.statusFilter.set(DEFAULT_SAGA_FILTER_STATE.status);
    this.publicationStatus.set(DEFAULT_SAGA_FILTER_STATE.publicationStatus);
    this.volumeRange.set(DEFAULT_SAGA_FILTER_STATE.volumeRange);
    this.ratingFilter.set(DEFAULT_SAGA_FILTER_STATE.ratingFilter);
    this.formatFilter.set(DEFAULT_SAGA_FILTER_STATE.format);
    this.selectedGenres.set([]);
    this.selectedAuthor.set(undefined);
    this.selectedReadingYear.set(undefined);
    this.coverFilter.set(DEFAULT_SAGA_FILTER_STATE.coverFilter);
  }

  async upsertSeriesMetadata(payload: UpsertSeriesMetadataPayload): Promise<SeriesMetadata> {
    await this.ensureInitialized();
    return upsertSeriesMetadata(payload, {
      metadata: this.metadata,
      booksService: this.booksService,
      storage: this.storage,
      storeName: this.storeName,
      undoHistory: this.undoHistory,
      i18n: this.i18n,
      tabSync: this.tabSync,
    });
  }

  async linkBooksToSeries(
    seriesName: string,
    bookIds: readonly string[],
    startingVolume?: number
  ): Promise<void> {
    await this.ensureInitialized();

    const trimmedName = seriesName.trim();
    if (!trimmedName || bookIds.length === 0) {
      return;
    }

    const normalizedKey = normalizeSeriesKey(trimmedName);
    const existingOption = this.existingSeriesOptions().find(
      (opt) => opt.normalizedKey === normalizedKey
    );
    const canonicalId = existingOption?.id ?? crypto.randomUUID();
    const canonicalName = existingOption?.name ?? trimmedName;

    const nextVolume =
      typeof startingVolume === 'number' && Number.isInteger(startingVolume) && startingVolume > 0
        ? startingVolume
        : (existingOption?.nextVolumeNumber ?? 1);

    const modifiedBooks = buildLinkedSeriesBooks(
      this.booksService.books(),
      bookIds,
      canonicalId,
      canonicalName,
      nextVolume,
      new Date().toISOString()
    );

    if (modifiedBooks.length > 0) {
      await this.booksService.updateMany(modifiedBooks);
    }
  }

  async unlinkBookFromSeries(bookId: string): Promise<void> {
    await this.ensureInitialized();

    const book = this.booksService.books().find((b) => b.id === bookId);
    if (!book || !book.series) {
      return;
    }

    const updatedBook: Book = {
      ...book,
      series: undefined,
      updatedAt: new Date().toISOString(),
    };
    await this.booksService.update(book.id, updatedBook);
  }

  async updateBookVolumeNumber(bookId: string, volumeNumber?: number | null): Promise<void> {
    await this.ensureInitialized();

    const book = this.booksService.books().find((b) => b.id === bookId);
    if (!book || !book.series) {
      return;
    }

    const normalizedVolume =
      typeof volumeNumber === 'number' && Number.isInteger(volumeNumber) && volumeNumber > 0
        ? volumeNumber
        : undefined;

    const updatedBook: Book = {
      ...book,
      series: {
        ...book.series,
        volumeNumber: normalizedVolume,
      },
      updatedAt: new Date().toISOString(),
    };
    await this.booksService.update(book.id, updatedBook);
  }

  async replaceAllMetadata(
    items: SeriesMetadata[],
    options?: { skipStorageWrite?: boolean }
  ): Promise<void> {
    await this.ensureInitialized();
    if (!options?.skipStorageWrite) {
      const persisted = await this.storage.replaceStore(this.storeName, items);
      if (!persisted) {
        throw new Error('Failed to persist replaced series metadata collection.');
      }
    }
    this.metadata.set([...items]);
    if (!options?.skipStorageWrite) {
      this.tabSync.notify('seriesMetadata');
    }
  }

  async clearAllMetadata(): Promise<void> {
    await this.ensureInitialized();
    await this.storage.clearStore(this.storeName);
    this.metadata.set([]);
    this.tabSync.notify('seriesMetadata');
  }
}
