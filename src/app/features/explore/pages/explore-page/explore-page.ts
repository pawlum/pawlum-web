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
import { ExploreBookCard } from '../../components/explore-book-card/explore-book-card';
import { ExploreBookPreviewModal } from '../../components/explore-book-preview-modal/explore-book-preview-modal';
import { ExploreSearchBar } from '../../components/explore-search-bar/explore-search-bar';
import type { ExploreBookItem, ExploreLanguageScope } from '../../models/explore.model';
import {
  EXPLORE_RECOMMENDATIONS_PROVIDER,
  type RecommendedExploreBookItem,
} from '../../models/explore-recommendations.model';
import { getAuthorInitials } from '../../schemas/explore-author.schema';
import { AuthorProfileService } from '../../services/author-profile.service';
import { ExploreDiscoveryService } from '../../services/explore-discovery.service';
import { LocalHeuristicRecommendationsProvider } from '../../services/local-recommendations.provider';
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
    ExploreSearchBar,
    ExploreBookCard,
    ExploreBookPreviewModal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './explore-page.html',
})
export class ExplorePage implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly booksService = inject(BooksService);
  private readonly bookMetadata = inject(BookMetadataService);
  protected readonly exploreDiscovery = inject(ExploreDiscoveryService);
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
  protected readonly Loader = LucideLoader2;

  protected readonly languageScopes: readonly ExploreLanguageScope[] = [
    'app',
    'es',
    'en',
    'global',
  ];

  protected readonly searchQuery = signal('');
  protected readonly searchMode = signal<ExploreSearchMode>('all');
  protected readonly isSearching = signal(false);
  protected readonly searchError = signal<string | null>(null);
  protected readonly searchBookResults = signal<readonly ExploreBookItem[]>([]);

  protected readonly failedAuthorPhotos = signal<ReadonlySet<string>>(new Set());

  protected readonly selectedGenre = signal<string | null>(null);
  protected readonly isForYouExpanded = signal(false);
  protected readonly isNewReleasesExpanded = signal(false);
  protected readonly isTrendingExpanded = signal(false);
  protected readonly isRefreshing = signal(false);

  private readonly fallbackRecommendations = signal<readonly RecommendedExploreBookItem[]>([]);
  protected readonly recommendations = computed<readonly RecommendedExploreBookItem[]>(() =>
    this.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider
      ? this.recommendationsProvider.recommendations()
      : this.fallbackRecommendations()
  );
  protected readonly isLoadingRecommendations = signal(false);
  protected readonly selectedBook = signal<ExploreBookItem | null>(null);

  private searchAbortController: AbortController | null = null;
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
    if (raw.length < 2 || this.searchMode() === 'books') return [];
    const needle = normalizeSearchText(raw);
    return this.tasteProfile()
      .localAuthorCache.filter((author) => author.normalizedName.includes(needle))
      .slice(0, 8);
  });

  protected readonly showForYouSection = computed(
    () =>
      this.appPreferences.exploreRecommendationsEnabled() &&
      !this.tasteProfile().isColdStart &&
      this.recommendations().length > 0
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

  protected readonly hasAnyCachedFeed = computed(
    () =>
      this.exploreDiscovery.trendingItems().length > 0 ||
      this.exploreDiscovery.newReleasesItems().length > 0 ||
      this.recommendations().length > 0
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

  protected onScopeChange(scope: ExploreLanguageScope): void {
    if (scope === this.currentScope()) return;
    this.appPreferences.updatePreferences({ exploreLanguageScope: scope });
    this.isForYouExpanded.set(false);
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

    if (query.trim().length < 2) {
      this.searchBookResults.set([]);
      this.isSearching.set(false);
      return;
    }

    if (this.searchMode() === 'authors' || this.isOfflineEffective()) {
      this.searchBookResults.set([]);
      this.isSearching.set(false);
      return;
    }

    void this.runBookSearch(query.trim());
  }

  protected onSearchModeChange(mode: ExploreSearchMode): void {
    this.searchMode.set(mode);
    const current = this.searchQuery().trim();
    if (current.length < 2) return;
    if (mode === 'authors') {
      this.searchAbortController?.abort();
      this.searchBookResults.set([]);
      this.isSearching.set(false);
      return;
    }
    if (!this.isOfflineEffective()) {
      void this.runBookSearch(current);
    }
  }

  protected onClearSearch(): void {
    this.searchAbortController?.abort();
    this.searchAbortController = null;
    this.searchQuery.set('');
    this.searchBookResults.set([]);
    this.searchError.set(null);
    this.isSearching.set(false);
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

  private async loadFeeds(forceRefresh: boolean): Promise<void> {
    const scope = this.currentScope();
    const genre = this.selectedGenre() ?? undefined;

    await Promise.allSettled([
      this.exploreDiscovery.loadTrending({ scopeOverride: scope, genre, forceRefresh }),
      this.exploreDiscovery.loadNewReleases({ scopeOverride: scope, forceRefresh }),
      this.loadRecommendations(scope, forceRefresh),
    ]);
  }

  private async loadRecommendations(
    scope: ExploreLanguageScope,
    forceRefresh: boolean
  ): Promise<void> {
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
        this.fallbackRecommendations.set(items);
      }
    } catch {
      if (!(this.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider)) {
        this.fallbackRecommendations.set([]);
      }
    } finally {
      this.isLoadingRecommendations.set(false);
    }
  }
}
