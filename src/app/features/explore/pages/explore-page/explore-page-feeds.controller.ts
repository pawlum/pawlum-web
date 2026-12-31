import type { ExploreLanguageScope } from '../../models/explore.model';
import { LocalHeuristicRecommendationsProvider } from '../../services/local-recommendations.provider';
import type { ExplorePage } from './explore-page';

export class ExplorePageFeedsController {
  constructor(private readonly page: ExplorePage) {}

  async loadFeeds(forceRefresh: boolean): Promise<void> {
    const scope = this.page.state.currentScope();
    const genre = this.page.state.selectedGenre() ?? undefined;

    await Promise.allSettled([
      this.page.exploreDiscovery.loadTrending({ scopeOverride: scope, genre, forceRefresh }),
      this.page.exploreDiscovery.loadNewReleases({ scopeOverride: scope, forceRefresh }),
      this.loadRecommendations(scope, forceRefresh),
      this.loadDiscoveryRecommendations(scope, forceRefresh),
      this.loadRecommendedSagas(forceRefresh),
    ]);
  }

  private async loadRecommendedSagas(forceRefresh: boolean): Promise<void> {
    this.page.recommendedSagasAbortController?.abort();
    const controller = new AbortController();
    this.page.recommendedSagasAbortController = controller;

    if (this.page.state.recommendedSagas().length === 0) {
      this.page.state.isLoadingRecommendedSagas.set(true);
    }

    try {
      const result = await this.page.exploreSagaService.loadRecommendedSagas(
        this.page.state.tasteProfile(),
        this.page.booksService.books(),
        { forceRefresh, signal: controller.signal }
      );
      if (!controller.signal.aborted) {
        this.page.state.recommendedSagas.set(result.items);
      }
    } catch {
      if (!controller.signal.aborted) {
        this.page.state.recommendedSagas.set([]);
      }
    } finally {
      if (!controller.signal.aborted) {
        this.page.state.isLoadingRecommendedSagas.set(false);
      }
    }
  }

  private async loadRecommendations(
    scope: ExploreLanguageScope,
    forceRefresh: boolean
  ): Promise<void> {
    const token = ++this.page.recommendationsRequestToken;
    if (!this.page.appPreferences.exploreRecommendationsEnabled()) {
      if (this.page.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider) {
        this.page.recommendationsProvider.clearSessionCache();
      } else {
        this.page.state.fallbackRecommendations.set([]);
      }
      return;
    }

    const profile = this.page.state.tasteProfile();
    if (profile.isColdStart) {
      if (!(this.page.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider)) {
        this.page.state.fallbackRecommendations.set([]);
      }
      return;
    }

    if (this.page.state.recommendations().length === 0) {
      this.page.state.isLoadingRecommendations.set(true);
    }
    try {
      if (this.page.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider) {
        await this.page.recommendationsProvider.loadRecommendations(profile, scope, {
          forceRefresh,
        });
      } else {
        const items = await this.page.recommendationsProvider.getRecommendations(profile, scope);
        if (token === this.page.recommendationsRequestToken) {
          this.page.state.fallbackRecommendations.set(items);
        }
      }
    } catch {
      if (
        token === this.page.recommendationsRequestToken &&
        !(this.page.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider)
      ) {
        this.page.state.fallbackRecommendations.set([]);
      }
    } finally {
      if (token === this.page.recommendationsRequestToken) {
        this.page.state.isLoadingRecommendations.set(false);
      }
    }
  }

  private async loadDiscoveryRecommendations(
    scope: ExploreLanguageScope,
    forceRefresh: boolean
  ): Promise<void> {
    if (!(this.page.recommendationsProvider instanceof LocalHeuristicRecommendationsProvider)) {
      return;
    }
    const token = ++this.page.discoveryRequestToken;
    if (!this.page.appPreferences.exploreRecommendationsEnabled()) {
      this.page.state.isLoadingDiscovery.set(false);
      return;
    }

    if (this.page.state.discoveryItems().length === 0) {
      this.page.state.isLoadingDiscovery.set(true);
    }
    try {
      await this.page.recommendationsProvider.loadDiscoveryRecommendations(
        this.page.state.tasteProfile(),
        scope,
        {
          forceRefresh,
        }
      );
    } catch {
      // Errors are non-fatal; section simply hides when empty.
    } finally {
      if (token === this.page.discoveryRequestToken) {
        this.page.state.isLoadingDiscovery.set(false);
      }
    }
  }
}
