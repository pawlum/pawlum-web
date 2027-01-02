import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { CoverEnrichmentSectionComponent } from './cover-enrichment-section';
import { UiSelectComponent } from '@shared/components/ui-select/ui-select';
import { LegacyNotesMigrationModalComponent } from '../legacy-notes-migration-modal/legacy-notes-migration-modal';
@Component({
  selector: 'app-cover-enrichment-audit-panel',
  standalone: true,
  imports: [UiSelectComponent, LegacyNotesMigrationModalComponent],
  templateUrl: './cover-enrichment-audit-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class CoverEnrichmentAuditPanelComponent {
  readonly context = input.required<CoverEnrichmentSectionComponent>();
}
