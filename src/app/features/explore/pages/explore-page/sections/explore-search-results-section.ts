import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LucideDynamicIcon } from '@core/icons/lucide-icons';
import { ExploreBookCard } from '../../../components/explore-book-card/explore-book-card';
import { ExploreSagaCard } from '../../../components/explore-saga-card/explore-saga-card';
import { EXPLORE_PAGE_CONTEXT } from '../explore-page-context';

@Component({
  selector: 'app-explore-search-results-section',
  standalone: true,
  imports: [LucideDynamicIcon, ExploreBookCard, ExploreSagaCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './explore-search-results-section.html',
})
export class ExploreSearchResultsSection {
  protected readonly page = inject(EXPLORE_PAGE_CONTEXT);
}
