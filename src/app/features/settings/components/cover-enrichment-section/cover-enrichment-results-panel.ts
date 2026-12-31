import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { CoverEnrichmentSectionComponent } from './cover-enrichment-section';
import { RouterLink } from '@angular/router';
@Component({
  selector: 'app-cover-enrichment-results-panel',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './cover-enrichment-results-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class CoverEnrichmentResultsPanelComponent {
  readonly context = input.required<CoverEnrichmentSectionComponent>();
}
