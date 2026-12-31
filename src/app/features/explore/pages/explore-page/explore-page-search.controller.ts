import type { ExploreSearchMode } from '../../utils/explore-library-lookup.utils';
import { mapCandidateToExploreBookItem } from '../../utils/explore-library-lookup.utils';
import type { ExplorePage } from './explore-page';

export class ExplorePageSearchController {
  constructor(private readonly page: ExplorePage) {}

  public onSearchQueryChange(query: string): void {
    this.page.state.searchQuery.set(query);
    this.page.state.searchError.set(null);
    this.page.searchAbortController?.abort();
    this.page.searchAbortController = null;
    this.page.sagaSearchAbortController?.abort();
    this.page.sagaSearchAbortController = null;

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      this.page.state.searchBookResults.set([]);
      this.page.state.searchSagaResults.set([]);
      this.page.state.isSearching.set(false);
      this.page.state.isSearchingSagas.set(false);
      return;
    }

    const mode = this.page.state.searchMode();
    if (mode === 'authors' || this.page.state.isOfflineEffective()) {
      this.page.state.searchBookResults.set([]);
      this.page.state.searchSagaResults.set([]);
      this.page.state.isSearching.set(false);
      this.page.state.isSearchingSagas.set(false);
      return;
    }

    if (mode === 'sagas') {
      this.page.state.searchBookResults.set([]);
      this.page.state.isSearching.set(false);
      void this.runSagaSearch(trimmed);
      return;
    }

    if (mode === 'books') {
      this.page.state.searchSagaResults.set([]);
      this.page.state.isSearchingSagas.set(false);
      void this.runBookSearch(trimmed);
      return;
    }

    void this.runBookSearch(trimmed);
    void this.runSagaSearch(trimmed);
  }

  public onSearchModeChange(mode: ExploreSearchMode): void {
    this.page.state.searchMode.set(mode);
    const current = this.page.state.searchQuery().trim();
    if (current.length < 2) return;
    if (mode === 'authors') {
      this.page.searchAbortController?.abort();
      this.page.sagaSearchAbortController?.abort();
      this.page.state.searchBookResults.set([]);
      this.page.state.searchSagaResults.set([]);
      this.page.state.isSearching.set(false);
      this.page.state.isSearchingSagas.set(false);
      return;
    }
    if (this.page.state.isOfflineEffective()) return;
    if (mode === 'sagas') {
      this.page.searchAbortController?.abort();
      this.page.state.searchBookResults.set([]);
      this.page.state.isSearching.set(false);
      void this.runSagaSearch(current);
      return;
    }
    if (mode === 'books') {
      this.page.sagaSearchAbortController?.abort();
      this.page.state.searchSagaResults.set([]);
      this.page.state.isSearchingSagas.set(false);
      void this.runBookSearch(current);
      return;
    }
    void this.runBookSearch(current);
    void this.runSagaSearch(current);
  }

  public onClearSearch(): void {
    this.page.searchAbortController?.abort();
    this.page.searchAbortController = null;
    this.page.sagaSearchAbortController?.abort();
    this.page.sagaSearchAbortController = null;
    this.page.state.searchQuery.set('');
    this.page.state.searchBookResults.set([]);
    this.page.state.searchSagaResults.set([]);
    this.page.state.searchError.set(null);
    this.page.state.isSearching.set(false);
    this.page.state.isSearchingSagas.set(false);
  }

  private async runBookSearch(query: string): Promise<void> {
    const controller = new AbortController();
    this.page.searchAbortController = controller;
    this.page.state.isSearching.set(true);
    this.page.state.searchError.set(null);

    try {
      const candidates = await this.page.bookMetadata.searchByQuery(query, undefined, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (!controller.signal.aborted) {
            this.page.state.searchBookResults.set(
              progress.candidates.map(mapCandidateToExploreBookItem)
            );
          }
        },
      });
      if (!controller.signal.aborted) {
        this.page.state.searchBookResults.set(candidates.map(mapCandidateToExploreBookItem));
      }
    } catch {
      if (!controller.signal.aborted) {
        this.page.state.searchError.set(this.page.i18n.t().explore.search.error);
      }
    } finally {
      if (!controller.signal.aborted) {
        this.page.state.isSearching.set(false);
      }
    }
  }

  private async runSagaSearch(query: string): Promise<void> {
    const controller = new AbortController();
    this.page.sagaSearchAbortController = controller;
    this.page.state.isSearchingSagas.set(true);

    try {
      const result = await this.page.exploreSagaService.searchSagas(query, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        this.page.state.searchSagaResults.set(result.items);
      }
    } catch {
      if (!controller.signal.aborted) {
        this.page.state.searchSagaResults.set([]);
      }
    } finally {
      if (!controller.signal.aborted) {
        this.page.state.isSearchingSagas.set(false);
      }
    }
  }
}
