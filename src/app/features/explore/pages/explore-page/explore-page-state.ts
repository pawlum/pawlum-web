import { computed, signal } from '@angular/core';
import { formatLocalizedDate } from '@core/utils/date-formatter';
import type { BookStatus } from '@domain/books/models/book.model';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import { type UiSelectOption } from '@shared/components/ui-select/ui-select';
import { type RecommendedExploreBookItem } from '../../models/explore-recommendations.model';
import type { ExploreSagaItem } from '../../models/explore-saga.model';
import type { ExploreBookItem, ExploreLanguageScope } from '../../models/explore.model';
import { LocalHeuristicRecommendationsProvider } from '../../services/local-recommendations.provider';
import {
  type ExploreGenrePill,
  buildExploreGenrePills,
} from '../../utils/explore-genre-normalization.utils';
import {
  type ExploreSearchMode,
  buildExploreLibraryIndex,
} from '../../utils/explore-library-lookup.utils';
import { buildReaderTasteProfile } from '../../utils/reader-taste-profile.utils';
import type { ExplorePage } from './explore-page';

const DEFAULT_TRENDING_GENRES: readonly string[] = [
  'fantasy',
  'science fiction',
  'mystery',
  'history',
];
const TOP_COLLAPSED_COUNT = 10;
const SECTION_PREVIEW_COUNT = 5;
const MAX_LOCAL_AUTHOR_CHIPS = 30;

export class ExplorePageState {
  constructor(private readonly page: ExplorePage) {}

  public readonly languageScopes: readonly ExploreLanguageScope[] = ['app', 'es', 'en', 'global'];

  public readonly languageScopeOptions = computed<readonly UiSelectOption[]>(() =>
    this.languageScopes.map((scope) => ({
      value: scope,
      label: this.page.scopeLabel(scope),
    }))
  );

  public readonly trendingSkeletonIndices: readonly number[] = [0, 1, 2, 3, 4, 5, 6];

  public readonly newReleasesSkeletonIndices: readonly number[] = [0, 1, 2, 3, 4, 5, 6];

  public readonly discoverySkeletonIndices: readonly number[] = [0, 1, 2, 3, 4];

  public readonly searchQuery = signal('');

  public readonly searchMode = signal<ExploreSearchMode>('all');

  public readonly isSearching = signal(false);

  public readonly searchError = signal<string | null>(null);

  public readonly searchBookResults = signal<readonly ExploreBookItem[]>([]);

  public readonly searchSagaResults = signal<readonly ExploreSagaItem[]>([]);

  public readonly isSearchingSagas = signal(false);

  public readonly failedAuthorPhotos = signal<ReadonlySet<string>>(new Set());

  public readonly selectedGenre = signal<string | null>(null);

  public readonly isForYouExpanded = signal(false);

  public readonly isSagasExpanded = signal(false);

  public readonly isDiscoveryExpanded = signal(false);

  public readonly isNewReleasesExpanded = signal(false);

  public readonly isTrendingExpanded = signal(false);

  public readonly isRefreshing = signal(false);

  public readonly recommendedSagas = signal<readonly ExploreSagaItem[]>([]);

  public readonly isLoadingRecommendedSagas = signal(false);

  public readonly selectedSaga = signal<ExploreSagaItem | null>(null);

  public readonly fallbackRecommendations = signal<readonly RecommendedExploreBookItem[]>([]);

  public readonly recommendations = computed<readonly RecommendedExploreBookItem[]>(() =>
    this.page.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider
      ? this.page.recommendationsProvider.recommendations()
      : this.fallbackRecommendations()
  );

  public readonly isLoadingRecommendations = signal(false);

  public readonly isLoadingDiscovery = signal(false);

  public readonly selectedBook = signal<ExploreBookItem | null>(null);

  public readonly discoveryItems = computed<readonly RecommendedExploreBookItem[]>(() => {
    if (!(this.page.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider)) {
      return [];
    }
    const forYouIds = new Set(this.recommendations().map((item) => item.id));
    return this.page.recommendationsProvider
      .discoveryItems()
      .filter((item) => !forYouIds.has(item.id));
  });

  public readonly isOfflineEffective = computed(
    () => this.page.appPreferences.offlineMode() || this.page.networkStatus.isOffline()
  );

  public readonly currentScope = computed(() => this.page.appPreferences.exploreLanguageScope());

  public readonly tasteProfile = computed(() =>
    buildReaderTasteProfile(this.page.booksService.books())
  );

  public readonly libraryIndex = computed<ReadonlyMap<string, BookStatus>>(() =>
    buildExploreLibraryIndex(this.page.booksService.books())
  );

  public readonly localAuthorChips = computed(() =>
    this.tasteProfile().localAuthorCache.slice(0, MAX_LOCAL_AUTHOR_CHIPS)
  );

  public readonly isSearchActive = computed(() => this.searchQuery().trim().length >= 2);

  public readonly matchingLocalAuthors = computed(() => {
    const raw = this.searchQuery().trim();
    if (raw.length < 2 || this.searchMode() === 'books' || this.searchMode() === 'sagas') {
      return [];
    }
    const needle = normalizeSearchText(raw);
    return this.tasteProfile()
      .localAuthorCache.filter((author) => author.normalizedName.includes(needle))
      .slice(0, 8);
  });

  public readonly canExpandSagas = computed(
    () => this.recommendedSagas().length > SECTION_PREVIEW_COUNT
  );

  public readonly showSagasSection = computed(
    () => this.isLoadingRecommendedSagas() || this.recommendedSagas().length > 0
  );

  public readonly showForYouSection = computed(
    () =>
      this.page.appPreferences.exploreRecommendationsEnabled() &&
      !this.tasteProfile().isColdStart &&
      this.recommendations().length > 0
  );

  public readonly canExpandDiscovery = computed(
    () => this.discoveryItems().length > SECTION_PREVIEW_COUNT
  );

  public readonly showDiscoverySection = computed(
    () =>
      this.page.appPreferences.exploreRecommendationsEnabled() &&
      (this.isLoadingDiscovery() || this.discoveryItems().length > 0)
  );

  public readonly genrePills = computed<readonly ExploreGenrePill[]>(() => {
    const profileGenres = this.tasteProfile()
      .topGenres.slice(0, 4)
      .map((g) => g.name);
    return buildExploreGenrePills(
      profileGenres,
      DEFAULT_TRENDING_GENRES,
      this.page.i18n.locale(),
      6
    );
  });

  public readonly canExpandForYou = computed(
    () => this.recommendations().length > SECTION_PREVIEW_COUNT
  );

  public readonly canExpandNewReleases = computed(
    () => this.page.exploreDiscovery.newReleasesItems().length > SECTION_PREVIEW_COUNT
  );

  public readonly visibleTrending = computed(() => {
    const all = this.page.exploreDiscovery.trendingItems();
    return this.isTrendingExpanded() ? all : all.slice(0, TOP_COLLAPSED_COUNT);
  });

  public readonly canExpandTrending = computed(
    () => this.page.exploreDiscovery.trendingItems().length > TOP_COLLAPSED_COUNT
  );

  public readonly selectedGenreLabel = computed<string | null>(() => {
    const key = this.selectedGenre();
    if (!key) return null;
    return this.genrePills().find((pill) => pill.key === key)?.label ?? key;
  });

  public readonly trendingLoadingLabel = computed<string>(() => {
    const genreLabel = this.selectedGenreLabel();
    const status = this.page.i18n.t().explore.status;
    return genreLabel
      ? status.loadingTrendingGenre.replace('{genre}', genreLabel)
      : status.loadingTrending;
  });

  public readonly newReleasesLoadingLabel = computed<string>(
    () => this.page.i18n.t().explore.status.loadingNewReleases
  );

  public readonly hasAnyCachedFeed = computed(
    () =>
      this.page.exploreDiscovery.trendingItems().length > 0 ||
      this.page.exploreDiscovery.newReleasesItems().length > 0 ||
      this.recommendations().length > 0 ||
      this.discoveryItems().length > 0 ||
      this.recommendedSagas().length > 0
  );

  public readonly showOfflineEmptyState = computed(
    () =>
      this.isOfflineEffective() &&
      !this.hasAnyCachedFeed() &&
      !this.page.exploreDiscovery.isLoadingTrending() &&
      !this.page.exploreDiscovery.isLoadingNewReleases()
  );

  public readonly lastUpdatedLabel = computed(() => {
    const timestamp = this.page.exploreDiscovery.lastUpdatedAt();
    if (!timestamp) return null;
    const locale = this.page.i18n.locale() === 'en' ? 'en-US' : 'es-ES';
    const formatted = formatLocalizedDate(new Date(timestamp).toISOString(), true, locale);
    return `${this.page.i18n.t().explore.status.lastUpdated}: ${formatted}`;
  });
}
