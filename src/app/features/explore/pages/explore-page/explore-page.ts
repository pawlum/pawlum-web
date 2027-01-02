import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  forwardRef,
  inject,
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
import type { BookStatus } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { BookMetadataService } from '@features/books/services/book-metadata.service';
import { UiSelectComponent } from '@shared/components/ui-select/ui-select';
import { ExploreBookPreviewModal } from '../../components/explore-book-preview-modal/explore-book-preview-modal';
import { ExploreSagaPreviewModal } from '../../components/explore-saga-preview-modal/explore-saga-preview-modal';
import { ExploreSearchBar } from '../../components/explore-search-bar/explore-search-bar';
import { EXPLORE_RECOMMENDATIONS_PROVIDER } from '../../models/explore-recommendations.model';
import type { ExploreSagaItem } from '../../models/explore-saga.model';
import type { ExploreBookItem, ExploreLanguageScope } from '../../models/explore.model';
import { getAuthorInitials } from '../../schemas/explore-author.schema';
import { AuthorProfileService } from '../../services/author-profile.service';
import { ExploreDiscoveryService } from '../../services/explore-discovery.service';
import { ExploreSagaService } from '../../services/explore-saga.service';
import {
  type ExploreSearchMode,
  lookupExploreBookStatus,
} from '../../utils/explore-library-lookup.utils';
import { matchSagaVolumesWithLibrary } from '../../utils/explore-saga-providers.utils';
import { EXPLORE_PAGE_CONTEXT } from './explore-page-context';
import { ExplorePageFeedsController } from './explore-page-feeds.controller';
import { ExplorePhotoPrefetch } from './explore-page-photo-prefetch.utils';
import { ExplorePageSearchController } from './explore-page-search.controller';
import { ExplorePageState } from './explore-page-state';
import { ExploreDiscoverySection } from './sections/explore-discovery-section';
import { ExploreForYouSection } from './sections/explore-for-you-section';
import { ExploreNewReleasesSection } from './sections/explore-new-releases-section';
import { ExploreSagasSection } from './sections/explore-sagas-section';
import { ExploreSearchResultsSection } from './sections/explore-search-results-section';
import { ExploreTrendingSection } from './sections/explore-trending-section';

@Component({
  selector: 'app-explore-page',
  standalone: true,
  providers: [{ provide: EXPLORE_PAGE_CONTEXT, useExisting: forwardRef(() => ExplorePage) }],
  imports: [
    ExploreSearchResultsSection,
    ExploreForYouSection,
    ExploreSagasSection,
    ExploreDiscoverySection,
    ExploreNewReleasesSection,
    ExploreTrendingSection,
    RouterLink,
    LucideDynamicIcon,
    UiSelectComponent,
    ExploreSearchBar,
    ExploreBookPreviewModal,
    ExploreSagaPreviewModal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './explore-page.html',
})
export class ExplorePage implements OnInit {
  public readonly i18n = inject(I18nService);
  public readonly booksService = inject(BooksService);
  public readonly bookMetadata = inject(BookMetadataService);
  public readonly exploreDiscovery = inject(ExploreDiscoveryService);
  public readonly exploreSagaService = inject(ExploreSagaService);
  public readonly authorProfileService = inject(AuthorProfileService);
  private readonly uiState = inject(UiStateService);
  public readonly recommendationsProvider = inject(EXPLORE_RECOMMENDATIONS_PROVIDER);
  public readonly appPreferences = inject(AppPreferencesService);
  public readonly networkStatus = inject(NetworkStatusService);
  private readonly destroyRef = inject(DestroyRef);

  public readonly state: ExplorePageState = new ExplorePageState(this);
  public readonly Compass = LucideCompass;
  public readonly RefreshCw = LucideRefreshCw;
  public readonly Settings = LucideSettings;
  public readonly Sparkles = LucideSparkles;
  public readonly WifiOff = LucideWifiOff;
  public readonly ChevronDown = LucideChevronDown;
  public readonly ChevronUp = LucideChevronUp;
  public readonly Layers = LucideLayers;
  public readonly Loader = LucideLoader2;

  public searchAbortController: AbortController | null = null;
  public sagaSearchAbortController: AbortController | null = null;
  public recommendedSagasAbortController: AbortController | null = null;
  public recommendationsRequestToken = 0;
  public discoveryRequestToken = 0;
  private readonly searchController = new ExplorePageSearchController(this);
  private readonly feeds = new ExplorePageFeedsController(this);
  private isDestroyed = false;
  private readonly photoPrefetch = new ExplorePhotoPrefetch(this.authorProfileService, () =>
    this.state.isOfflineEffective()
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.searchAbortController?.abort();
      this.sagaSearchAbortController?.abort();
      this.recommendedSagasAbortController?.abort();
      this.photoPrefetch.destroy();
    });
  }

  ngOnInit(): void {
    void this.feeds.loadFeeds(false);
    const initialAuthors = this.state.localAuthorChips().map((a) => a.name);
    void this.authorProfileService.hydrateCachedPhotoUrls(initialAuthors).then(() => {
      if (!this.isDestroyed && !this.state.isOfflineEffective()) {
        this.photoPrefetch.schedule(initialAuthors.slice(0, 10), 10);
      }
    });
  }

  public scopeLabel(scope: ExploreLanguageScope): string {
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

  public getLibraryStatus(book: ExploreBookItem): BookStatus | null {
    return lookupExploreBookStatus(book, this.state.libraryIndex());
  }

  public getSagaOwnedCount(saga: ExploreSagaItem): number {
    return matchSagaVolumesWithLibrary(saga, this.booksService.books()).filter((m) =>
      Boolean(m.existingBook)
    ).length;
  }

  public onScopeChange(scope: string): void {
    if (!this.state.languageScopes.includes(scope as ExploreLanguageScope)) return;
    const nextScope = scope as ExploreLanguageScope;
    if (nextScope === this.state.currentScope()) return;
    this.appPreferences.updatePreferences({ exploreLanguageScope: nextScope });
    this.state.isForYouExpanded.set(false);
    this.state.isSagasExpanded.set(false);
    this.state.isDiscoveryExpanded.set(false);
    this.state.isNewReleasesExpanded.set(false);
    this.state.isTrendingExpanded.set(false);
    void this.feeds.loadFeeds(false);
  }

  public onGenreSelect(genre: string | null): void {
    if (genre === this.state.selectedGenre()) return;
    this.state.selectedGenre.set(genre);
    this.state.isTrendingExpanded.set(false);
    void this.exploreDiscovery.loadTrending({
      scopeOverride: this.state.currentScope(),
      genre: genre ?? undefined,
    });
  }

  public onToggleForYouExpanded(): void {
    this.state.isForYouExpanded.update((value) => !value);
  }

  public onToggleSagasExpanded(): void {
    this.state.isSagasExpanded.update((value) => !value);
  }

  public onToggleDiscoveryExpanded(): void {
    this.state.isDiscoveryExpanded.update((value) => !value);
  }

  public onSelectSaga(saga: ExploreSagaItem): void {
    this.state.selectedSaga.set(saga);
  }

  public onCloseSagaPreview(): void {
    this.state.selectedSaga.set(null);
  }

  public onToggleNewReleasesExpanded(): void {
    this.state.isNewReleasesExpanded.update((value) => !value);
  }

  public onToggleTrendingExpanded(): void {
    this.state.isTrendingExpanded.update((value) => !value);
  }

  public async onManualRefresh(): Promise<void> {
    if (this.state.isOfflineEffective() || this.state.isRefreshing()) return;
    this.state.isRefreshing.set(true);
    try {
      await this.feeds.loadFeeds(true);
    } finally {
      this.state.isRefreshing.set(false);
    }
  }

  public onSearchQueryChange(query: string): void {
    this.searchController.onSearchQueryChange(query);
  }
  public onSearchModeChange(mode: ExploreSearchMode): void {
    this.searchController.onSearchModeChange(mode);
  }
  public onClearSearch(): void {
    this.searchController.onClearSearch();
  }

  public onSelectAuthor(authorName: string): void {
    this.uiState.openAuthorModal(authorName);
  }

  public onAuthorsExpandedChange(expanded: boolean): void {
    if (!expanded || this.state.isOfflineEffective()) return;
    const extraAuthors = this.state
      .localAuthorChips()
      .slice(8)
      .map((a) => a.name);
    if (extraAuthors.length === 0) return;
    this.photoPrefetch.schedule(extraAuthors, 12);
  }

  public getAuthorPhoto(normalizedName: string): string | null {
    if (this.state.failedAuthorPhotos().has(normalizedName)) return null;
    return this.authorProfileService.authorPhotoUrls().get(normalizedName) ?? null;
  }

  public authorInitials(name: string): string {
    return getAuthorInitials(name);
  }

  public onAuthorPhotoError(normalizedName: string): void {
    this.state.failedAuthorPhotos.update((current) => {
      const next = new Set(current);
      next.add(normalizedName);
      return next;
    });
  }

  public onSelectBook(book: ExploreBookItem): void {
    this.state.selectedBook.set(book);
  }

  public onCloseBookPreview(): void {
    this.state.selectedBook.set(null);
  }

  public onSelectAuthorFromPreview(authorName: string): void {
    this.state.selectedBook.set(null);
    this.onSelectAuthor(authorName);
  }
}
