import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LucideDynamicIcon } from '@core/icons/lucide-icons';
import { ExploreSagaCard } from '../../../components/explore-saga-card/explore-saga-card';
import { EXPLORE_PAGE_CONTEXT } from '../explore-page-context';

@Component({
  selector: 'app-explore-sagas-section',
  standalone: true,
  imports: [LucideDynamicIcon, ExploreSagaCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './explore-sagas-section.html',
})
export class ExploreSagasSection {
  protected readonly page = inject(EXPLORE_PAGE_CONTEXT);
}
