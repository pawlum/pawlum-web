import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { CoverEnrichmentSectionComponent } from './cover-enrichment-section';

@Component({
  selector: 'app-cover-enrichment-actions-panel',
  standalone: true,
  imports: [],
  templateUrl: './cover-enrichment-actions-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class CoverEnrichmentActionsPanelComponent {
  readonly context = input.required<CoverEnrichmentSectionComponent>();
}
