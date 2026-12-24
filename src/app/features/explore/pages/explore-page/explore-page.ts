import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideChevronDown,
  LucideChevronUp,
  LucideCompass,
  LucideDynamicIcon,
  LucideLayers,
  LucideLoader2,
  LucideRefreshCw,
  LucideSettings,
  LucideSparkles,
  LucideWifiOff,
} from '@core/icons/lucide-icons';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { NetworkStatusService } from '@core/services/network-status.service';
import { UiStateService } from '@core/services/ui-state.service';
import { formatLocalizedDate } from '@core/utils/date-formatter';
import type { BookStatus } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import { BookMetadataService } from '@features/books/services/book-metadata.service';
import { UiSelectComponent, type UiSelectOption } from '@shared/components/ui-select/ui-select';
import { ExploreBookCard } from '../../components/explore-book-card/explore-book-card';
import { ExploreBookPreviewModal } from '../../components/explore-book-preview-modal/explore-book-preview-modal';
import { ExploreSagaCard } from '../../components/explore-saga-card/explore-saga-card';
import { ExploreSagaPreviewModal } from '../../components/explore-saga-preview-modal/explore-saga-preview-modal';
import { ExploreSearchBar } from '../../components/explore-search-bar/explore-search-bar';
import type { ExploreBookItem, ExploreLanguageScope } from '../../models/explore.model';
import type { ExploreSagaItem } from '../../models/explore-saga.model';
import {
  EXPLORE_RECOMMENDATIONS_PROVIDER,
  type RecommendedExploreBookItem,
} from '../../models/explore-recommendations.model';
import { getAuthorInitials } from '../../schemas/explore-author.schema';
import { AuthorProfileService } from '../../services/author-profile.service';
import { ExploreDiscoveryService } from '../../services/explore-discovery.service';
import { ExploreSagaService } from '../../services/explore-saga.service';
import { LocalHeuristicRecommendationsProvider } from '../../services/local-recommendations.provider';
import { matchSagaVolumesWithLibrary } from '../../utils/explore-saga-providers.utils';
import {
  type ExploreGenrePill,
  buildExploreGenrePills,
} from '../../utils/explore-genre-normalization.utils';
import {
  type ExploreSearchMode,
  buildExploreLibraryIndex,
  lookupExploreBookStatus,
  mapCandidateToExploreBookItem,
} from '../../utils/explore-library-lookup.utils';
import { buildReaderTasteProfile } from '../../utils/reader-taste-profile.utils';

const DEFAULT_TRENDING_GENRES: readonly string[] = [
  'fantasy',
  'science fiction',
  'mystery',
  'history',
];
const TOP_COLLAPSED_COUNT = 10;
const SECTION_PREVIEW_COUNT = 5;
const MAX_LOCAL_AUTHOR_CHIPS = 30;

@Component({
  selector: 'app-explore-page',
  standalone: true,
  imports: [
    RouterLink,
    LucideDynamicIcon,
    UiSelectComponent,
    ExploreSearchBar,
    ExploreBookCard,
    ExploreBookPreviewModal,
    ExploreSagaCard,
    ExploreSagaPreviewModal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './explore-page.html',
})
export class ExplorePage implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly booksService = inject(BooksService);
  private readonly bookMetadata = inject(BookMetadataService);
  protected readonly exploreDiscovery = inject(ExploreDiscoveryService);
  private readonly exploreSagaService = inject(ExploreSagaService);
  protected readonly authorProfileService = inject(AuthorProfileService);
  private readonly uiState = inject(UiStateService);
  private readonly recommendationsProvider = inject(EXPLORE_RECOMMENDATIONS_PROVIDER);
  protected readonly appPreferences = inject(AppPreferencesService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly Compass = LucideCompass;
  protected readonly RefreshCw = LucideRefreshCw;
  protected readonly Settings = LucideSettings;
  protected readonly Sparkles = LucideSparkles;
  protected readonly WifiOff = LucideWifiOff;
  protected readonly ChevronDown = LucideChevronDown;
  protected readonly ChevronUp = LucideChevronUp;
  protected readonly Layers = LucideLayers;
  protected readonly Loader = LucideLoader2;

  protected readonly languageScopes: readonly ExploreLanguageScope[] = [
    'app',
    'es',
    'en',
    'global',
  ];
  protected readonly languageScopeOptions = computed<readonly UiSelectOption[]>(() =>
    this.languageScopes.map((scope) => ({
      value: scope,
      label: this.scopeLabel(scope),
    }))
  );
  protected readonly trendingSkeletonIndices: readonly number[] = [0, 1, 2, 3, 4, 5, 6];
  protected readonly newReleasesSkeletonIndices: readonly number[] = [0, 1, 2, 3, 4, 5, 6];
  protected readonly discoverySkeletonIndices: readonly number[] = [0, 1, 2, 3, 4];

  protected readonly searchQuery = signal('');
  protected readonly searchMode = signal<ExploreSearchMode>('all');
  protected readonly isSearching = signal(false);
  protected readonly searchError = signal<string | null>(null);
  protected readonly searchBookResults = signal<readonly ExploreBookItem[]>([]);
  protected readonly searchSagaResults = signal<readonly ExploreSagaItem[]>([]);
  protected readonly isSearchingSagas = signal(false);

  protected readonly failedAuthorPhotos = signal<ReadonlySet<string>>(new Set());

  protected readonly selectedGenre = signal<string | null>(null);
  protected readonly isForYouExpanded = signal(false);
  protected readonly isSagasExpanded = signal(false);
  protected readonly isDiscoveryExpanded = signal(false);
  protected readonly isNewReleasesExpanded = signal(false);
  protected readonly isTrendingExpanded = signal(false);
  protected readonly isRefreshing = signal(false);

  protected readonly recommendedSagas = signal<readonly ExploreSagaItem[]>([]);
  protected readonly isLoadingRecommendedSagas = signal(false);
  protected readonly selectedSaga = signal<ExploreSagaItem | null>(null);

  private readonly fallbackRecommendations = signal<readonly RecommendedExploreBookItem[]>([]);
  protected readonly recommendations = computed<readonly RecommendedExploreBookItem[]>(() =>
    this.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider
      ? this.recommendationsProvider.recommendations()
      : this.fallbackRecommendations()
  );
  protected readonly isLoadingRecommendations = signal(false);
  protected readonly isLoadingDiscovery = signal(false);
  protected readonly selectedBook = signal<ExploreBookItem | null>(null);

  protected readonly discoveryItems = computed<readonly RecommendedExploreBookItem[]>(() => {
    if (!(this.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider)) {
      return [];
    }
    const forYouIds = new Set(this.recommendations().map((item) => item.id));
    return this.recommendationsProvider.discoveryItems().filter((item) => !forYouIds.has(item.id));
  });

  private searchAbortController: AbortController | null = null;
  private sagaSearchAbortController: AbortController | null = null;
  private recommendedSagasAbortController: AbortController | null = null;
  private recommendationsRequestToken = 0;
  private discoveryRequestToken = 0;
  private photoPrefetchAbortController: AbortController | null = null;
  private photoPrefetchTimerId: ReturnType<typeof setTimeout> | null = null;
  private photoPrefetchIdleId: number | null = null;
  private isDestroyed = false;

  protected readonly isOfflineEffective = computed(
    () => this.appPreferences.offlineMode() || this.networkStatus.isOffline()
  );

  protected readonly currentScope = computed(() => this.appPreferences.exploreLanguageScope());

  protected readonly tasteProfile = computed(() =>
    buildReaderTasteProfile(this.booksService.books())
  );

  protected readonly libraryIndex = computed<ReadonlyMap<string, BookStatus>>(() =>
    buildExploreLibraryIndex(this.booksService.books())
  );

  protected readonly localAuthorChips = computed(() =>
    this.tasteProfile().localAuthorCache.slice(0, MAX_LOCAL_AUTHOR_CHIPS)
  );

  protected readonly isSearchActive = computed(() => this.searchQuery().trim().length >= 2);

  protected readonly matchingLocalAuthors = computed(() => {
    const raw = this.searchQuery().trim();
    if (raw.length < 2 || this.searchMode() === 'books' || this.searchMode() === 'sagas') {
      return [];
    }
    const needle = normalizeSearchText(raw);
    return this.tasteProfile()
      .localAuthorCache.filter((author) => author.normalizedName.includes(needle))
      .slice(0, 8);
  });

  protected readonly canExpandSagas = computed(
    () => this.recommendedSagas().length > SECTION_PREVIEW_COUNT
  );

  protected readonly showSagasSection = computed(
    () => this.isLoadingRecommendedSagas() || this.recommendedSagas().length > 0
  );

  protected readonly showForYouSection = computed(
    () =>
      this.appPreferences.exploreRecommendationsEnabled() &&
      !this.tasteProfile().isColdStart &&
      this.recommendations().length > 0
  );

  protected readonly canExpandDiscovery = computed(
    () => this.discoveryItems().length > SECTION_PREVIEW_COUNT
  );

  protected readonly showDiscoverySection = computed(
    () =>
      this.appPreferences.exploreRecommendationsEnabled() &&
      (this.isLoadingDiscovery() || this.discoveryItems().length > 0)
  );

  protected readonly genrePills = computed<readonly ExploreGenrePill[]>(() => {
    const profileGenres = this.tasteProfile()
      .topGenres.slice(0, 4)
      .map((g) => g.name);
    return buildExploreGenrePills(profileGenres, DEFAULT_TRENDING_GENRES, this.i18n.locale(), 6);
  });

  protected readonly canExpandForYou = computed(
    () => this.recommendations().length > SECTION_PREVIEW_COUNT
  );

  protected readonly canExpandNewReleases = computed(
    () => this.exploreDiscovery.newReleasesItems().length > SECTION_PREVIEW_COUNT
  );

  protected readonly visibleTrending = computed(() => {
    const all = this.exploreDiscovery.trendingItems();
    return this.isTrendingExpanded() ? all : all.slice(0, TOP_COLLAPSED_COUNT);
  });

  protected readonly canExpandTrending = computed(
    () => this.exploreDiscovery.trendingItems().length > TOP_COLLAPSED_COUNT
  );

  protected readonly selectedGenreLabel = computed<string | null>(() => {
    const key = this.selectedGenre();
    if (!key) return null;
    return this.genrePills().find((pill) => pill.key === key)?.label ?? key;
  });

  protected readonly trendingLoadingLabel = computed<string>(() => {
    const genreLabel = this.selectedGenreLabel();
    const status = this.i18n.t().explore.status;
    return genreLabel
      ? status.loadingTrendingGenre.replace('{genre}', genreLabel)
      : status.loadingTrending;
  });

  protected readonly newReleasesLoadingLabel = computed<string>(
    () => this.i18n.t().explore.status.loadingNewReleases
  );

  protected readonly hasAnyCachedFeed = computed(
    () =>
      this.exploreDiscovery.trendingItems().length > 0 ||
      this.exploreDiscovery.newReleasesItems().length > 0 ||
      this.recommendations().length > 0 ||
      this.discoveryItems().length > 0 ||
      this.recommendedSagas().length > 0
  );

  protected readonly showOfflineEmptyState = computed(
    () =>
      this.isOfflineEffective() &&
      !this.hasAnyCachedFeed() &&
      !this.exploreDiscovery.isLoadingTrending() &&
      !this.exploreDiscovery.isLoadingNewReleases()
  );

  protected readonly lastUpdatedLabel = computed(() => {
    const timestamp = this.exploreDiscovery.lastUpdatedAt();
    if (!timestamp) return null;
    const locale = this.i18n.locale() === 'en' ? 'en-US' : 'es-ES';
    const formatted = formatLocalizedDate(new Date(timestamp).toISOString(), true, locale);
    return `${this.i18n.t().explore.status.lastUpdated}: ${formatted}`;
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.searchAbortController?.abort();
      this.sagaSearchAbortController?.abort();
      this.recommendedSagasAbortController?.abort();
      this.cancelPhotoPrefetch();
    });
  }

  ngOnInit(): void {
    void this.loadFeeds(false);
    const initialAuthors = this.localAuthorChips().map((a) => a.name);
    void this.authorProfileService.hydrateCachedPhotoUrls(initialAuthors).then(() => {
      if (!this.isDestroyed && !this.isOfflineEffective()) {
        this.scheduleAuthorPhotoPrefetch(initialAuthors.slice(0, 10), 10);
      }
    });
  }

  protected scopeLabel(scope: ExploreLanguageScope): string {
    const labels = this.i18n.t().explore.languageScope;
    switch (scope) {
      case 'app':
        return labels.app;
      case 'es':
        return labels.es;
      case 'en':
        return labels.en;
      case 'global':
        return labels.global;
    }
  }

  protected getLibraryStatus(book: ExploreBookItem): BookStatus | null {
    return lookupExploreBookStatus(book, this.libraryIndex());
  }

  protected getSagaOwnedCount(saga: ExploreSagaItem): number {
    return matchSagaVolumesWithLibrary(saga, this.booksService.books()).filter((m) =>
      Boolean(m.existingBook)
    ).length;
  }

  protected onScopeChange(scope: string): void {
    if (!this.languageScopes.includes(scope as ExploreLanguageScope)) return;
    const nextScope = scope as ExploreLanguageScope;
    if (nextScope === this.currentScope()) return;
    this.appPreferences.updatePreferences({ exploreLanguageScope: nextScope });
    this.isForYouExpanded.set(false);
    this.isSagasExpanded.set(false);
    this.isDiscoveryExpanded.set(false);
    this.isNewReleasesExpanded.set(false);
    this.isTrendingExpanded.set(false);
    void this.loadFeeds(false);
  }

  protected onGenreSelect(genre: string | null): void {
    if (genre === this.selectedGenre()) return;
    this.selectedGenre.set(genre);
    this.isTrendingExpanded.set(false);
    void this.exploreDiscovery.loadTrending({
      scopeOverride: this.currentScope(),
      genre: genre ?? undefined,
    });
  }

  protected onToggleForYouExpanded(): void {
    this.isForYouExpanded.update((value) => !value);
  }

  protected onToggleSagasExpanded(): void {
    this.isSagasExpanded.update((value) => !value);
  }

  protected onToggleDiscoveryExpanded(): void {
    this.isDiscoveryExpanded.update((value) => !value);
  }

  protected onSelectSaga(saga: ExploreSagaItem): void {
    this.selectedSaga.set(saga);
  }

  protected onCloseSagaPreview(): void {
    this.selectedSaga.set(null);
  }

  protected onToggleNewReleasesExpanded(): void {
    this.isNewReleasesExpanded.update((value) => !value);
  }

  protected onToggleTrendingExpanded(): void {
    this.isTrendingExpanded.update((value) => !value);
  }

  protected async onManualRefresh(): Promise<void> {
    if (this.isOfflineEffective() || this.isRefreshing()) return;
    this.isRefreshing.set(true);
    try {
      await this.loadFeeds(true);
    } finally {
      this.isRefreshing.set(false);
    }
  }

  protected onSearchQueryChange(query: string): void {
    this.searchQuery.set(query);
    this.searchError.set(null);
    this.searchAbortController?.abort();
    this.searchAbortController = null;
    this.sagaSearchAbortController?.abort();
    this.sagaSearchAbortController = null;

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      this.searchBookResults.set([]);
      this.searchSagaResults.set([]);
      this.isSearching.set(false);
      this.isSearchingSagas.set(false);
      return;
    }

    const mode = this.searchMode();
    if (mode === 'authors' || this.isOfflineEffective()) {
      this.searchBookResults.set([]);
      this.searchSagaResults.set([]);
      this.isSearching.set(false);
      this.isSearchingSagas.set(false);
      return;
    }

    if (mode === 'sagas') {
      this.searchBookResults.set([]);
      this.isSearching.set(false);
      void this.runSagaSearch(trimmed);
      return;
    }

    if (mode === 'books') {
      this.searchSagaResults.set([]);
      this.isSearchingSagas.set(false);
      void this.runBookSearch(trimmed);
      return;
    }

    void this.runBookSearch(trimmed);
    void this.runSagaSearch(trimmed);
  }

  protected onSearchModeChange(mode: ExploreSearchMode): void {
    this.searchMode.set(mode);
    const current = this.searchQuery().trim();
    if (current.length < 2) return;
    if (mode === 'authors') {
      this.searchAbortController?.abort();
      this.sagaSearchAbortController?.abort();
      this.searchBookResults.set([]);
      this.searchSagaResults.set([]);
      this.isSearching.set(false);
      this.isSearchingSagas.set(false);
      return;
    }
    if (this.isOfflineEffective()) return;
    if (mode === 'sagas') {
      this.searchAbortController?.abort();
      this.searchBookResults.set([]);
      this.isSearching.set(false);
      void this.runSagaSearch(current);
      return;
    }
    if (mode === 'books') {
      this.sagaSearchAbortController?.abort();
      this.searchSagaResults.set([]);
      this.isSearchingSagas.set(false);
      void this.runBookSearch(current);
      return;
    }
    void this.runBookSearch(current);
    void this.runSagaSearch(current);
  }

  protected onClearSearch(): void {
    this.searchAbortController?.abort();
    this.searchAbortController = null;
    this.sagaSearchAbortController?.abort();
    this.sagaSearchAbortController = null;
    this.searchQuery.set('');
    this.searchBookResults.set([]);
    this.searchSagaResults.set([]);
    this.searchError.set(null);
    this.isSearching.set(false);
    this.isSearchingSagas.set(false);
  }

  protected onSelectAuthor(authorName: string): void {
    this.uiState.openAuthorModal(authorName);
  }

  protected onAuthorsExpandedChange(expanded: boolean): void {
    if (!expanded || this.isOfflineEffective()) return;
    const extraAuthors = this.localAuthorChips()
      .slice(8)
      .map((a) => a.name);
    if (extraAuthors.length === 0) return;
    this.scheduleAuthorPhotoPrefetch(extraAuthors, 12);
  }

  protected getAuthorPhoto(normalizedName: string): string | null {
    if (this.failedAuthorPhotos().has(normalizedName)) return null;
    return this.authorProfileService.authorPhotoUrls().get(normalizedName) ?? null;
  }

  protected authorInitials(name: string): string {
    return getAuthorInitials(name);
  }

  protected onAuthorPhotoError(normalizedName: string): void {
    this.failedAuthorPhotos.update((current) => {
      const next = new Set(current);
      next.add(normalizedName);
      return next;
    });
  }

  protected onSelectBook(book: ExploreBookItem): void {
    this.selectedBook.set(book);
  }

  protected onCloseBookPreview(): void {
    this.selectedBook.set(null);
  }

  protected onSelectAuthorFromPreview(authorName: string): void {
    this.selectedBook.set(null);
    this.onSelectAuthor(authorName);
  }

  private scheduleAuthorPhotoPrefetch(authorNames: readonly string[], maxCount: number): void {
    if (this.isDestroyed || this.isOfflineEffective() || authorNames.length === 0) return;
    this.cancelPhotoPrefetch();

    const controller = new AbortController();
    this.photoPrefetchAbortController = controller;

    const run = (): void => {
      this.photoPrefetchIdleId = null;
      this.photoPrefetchTimerId = null;
      if (this.isDestroyed || this.isOfflineEffective() || controller.signal.aborted) return;
      void this.authorProfileService.prefetchAuthorPhotos(authorNames, {
        maxCount,
        concurrency: 2,
        signal: controller.signal,
      });
    };

    const win =
      typeof window !== 'undefined'
        ? (window as Window & {
            requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
          })
        : null;
    if (win?.requestIdleCallback) {
      this.photoPrefetchIdleId = win.requestIdleCallback(run, { timeout: 1_500 });
    } else {
      this.photoPrefetchTimerId = setTimeout(run, 150);
    }
  }

  private cancelPhotoPrefetch(): void {
    if (this.photoPrefetchIdleId !== null && typeof window !== 'undefined') {
      const win = window as Window & { cancelIdleCallback?: (id: number) => void };
      win.cancelIdleCallback?.(this.photoPrefetchIdleId);
      this.photoPrefetchIdleId = null;
    }
    if (this.photoPrefetchTimerId !== null) {
      clearTimeout(this.photoPrefetchTimerId);
      this.photoPrefetchTimerId = null;
    }
    this.photoPrefetchAbortController?.abort();
    this.photoPrefetchAbortController = null;
  }

  private async runBookSearch(query: string): Promise<void> {
    const controller = new AbortController();
    this.searchAbortController = controller;
    this.isSearching.set(true);
    this.searchError.set(null);

    try {
      const candidates = await this.bookMetadata.searchByQuery(query, undefined, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (!controller.signal.aborted) {
            this.searchBookResults.set(progress.candidates.map(mapCandidateToExploreBookItem));
          }
        },
      });
      if (!controller.signal.aborted) {
        this.searchBookResults.set(candidates.map(mapCandidateToExploreBookItem));
      }
    } catch {
      if (!controller.signal.aborted) {
        this.searchError.set(this.i18n.t().explore.search.error);
      }
    } finally {
      if (!controller.signal.aborted) {
        this.isSearching.set(false);
      }
    }
  }

  private async runSagaSearch(query: string): Promise<void> {
    const controller = new AbortController();
    this.sagaSearchAbortController = controller;
    this.isSearchingSagas.set(true);

    try {
      const result = await this.exploreSagaService.searchSagas(query, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        this.searchSagaResults.set(result.items);
      }
    } catch {
      if (!controller.signal.aborted) {
        this.searchSagaResults.set([]);
      }
    } finally {
      if (!controller.signal.aborted) {
        this.isSearchingSagas.set(false);
      }
    }
  }

  private async loadFeeds(forceRefresh: boolean): Promise<void> {
    const scope = this.currentScope();
    const genre = this.selectedGenre() ?? undefined;

    await Promise.allSettled([
      this.exploreDiscovery.loadTrending({ scopeOverride: scope, genre, forceRefresh }),
      this.exploreDiscovery.loadNewReleases({ scopeOverride: scope, forceRefresh }),
      this.loadRecommendations(scope, forceRefresh),
      this.loadDiscoveryRecommendations(scope, forceRefresh),
      this.loadRecommendedSagas(forceRefresh),
    ]);
  }

  private async loadRecommendedSagas(forceRefresh: boolean): Promise<void> {
    this.recommendedSagasAbortController?.abort();
    const controller = new AbortController();
    this.recommendedSagasAbortController = controller;

    if (this.recommendedSagas().length === 0) {
      this.isLoadingRecommendedSagas.set(true);
    }

    try {
      const result = await this.exploreSagaService.loadRecommendedSagas(
        this.tasteProfile(),
        this.booksService.books(),
        { forceRefresh, signal: controller.signal }
      );
      if (!controller.signal.aborted) {
        this.recommendedSagas.set(result.items);
      }
    } catch {
      if (!controller.signal.aborted) {
        this.recommendedSagas.set([]);
      }
    } finally {
      if (!controller.signal.aborted) {
        this.isLoadingRecommendedSagas.set(false);
      }
    }
  }

  private async loadRecommendations(
    scope: ExploreLanguageScope,
    forceRefresh: boolean
  ): Promise<void> {
    const token = ++this.recommendationsRequestToken;
    if (!this.appPreferences.exploreRecommendationsEnabled()) {
      if (this.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider) {
        this.recommendationsProvider.clearSessionCache();
      } else {
        this.fallbackRecommendations.set([]);
      }
      return;
    }

    const profile = this.tasteProfile();
    if (profile.isColdStart) {
      if (!(this.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider)) {
        this.fallbackRecommendations.set([]);
      }
      return;
    }

    if (this.recommendations().length === 0) {
      this.isLoadingRecommendations.set(true);
    }
    try {
      if (this.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider) {
        await this.recommendationsProvider.loadRecommendations(profile, scope, { forceRefresh });
      } else {
        const items = await this.recommendationsProvider.getRecommendations(profile, scope);
        if (token === this.recommendationsRequestToken) {
          this.fallbackRecommendations.set(items);
        }
      }
    } catch {
      if (
        token === this.recommendationsRequestToken &&
        !(this.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider)
      ) {
        this.fallbackRecommendations.set([]);
      }
    } finally {
      if (token === this.recommendationsRequestToken) {
        this.isLoadingRecommendations.set(false);
      }
    }
  }

  private async loadDiscoveryRecommendations(
    scope: ExploreLanguageScope,
    forceRefresh: boolean
  ): Promise<void> {
    if (!(this.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider)) {
      return;
    }
    const token = ++this.discoveryRequestToken;
    if (!this.appPreferences.exploreRecommendationsEnabled()) {
      this.isLoadingDiscovery.set(false);
      return;
    }

    if (this.discoveryItems().length === 0) {
      this.isLoadingDiscovery.set(true);
    }
    try {
      await this.recommendationsProvider.loadDiscoveryRecommendations(this.tasteProfile(), scope, {
        forceRefresh,
      });
    } catch {
      // Errors are non-fatal; section simply hides when empty.
    } finally {
      if (token === this.discoveryRequestToken) {
        this.isLoadingDiscovery.set(false);
      }
    }
  }
}
