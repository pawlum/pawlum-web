import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LucideDynamicIcon } from '@core/icons/lucide-icons';
import { ExploreBookCard } from '../../../components/explore-book-card/explore-book-card';
import { EXPLORE_PAGE_CONTEXT } from '../explore-page-context';

@Component({
  selector: 'app-explore-discovery-section',
  standalone: true,
  imports: [LucideDynamicIcon, ExploreBookCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './explore-discovery-section.html',
})
export class ExploreDiscoverySection {
  protected readonly page = inject(EXPLORE_PAGE_CONTEXT);
}
