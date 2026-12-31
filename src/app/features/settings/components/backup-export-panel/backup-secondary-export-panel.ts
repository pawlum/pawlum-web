import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { LucideDynamicIcon } from '@core/icons/lucide-icons';
import type { BackupExportPanelComponent } from './backup-export-panel';
@Component({
  selector: 'app-backup-secondary-export-panel',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './backup-secondary-export-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  styles: [
    `
      .disclosure-chevron {
        transition: transform 200ms ease-out;
      }
      :host-context(html[data-reduced-motion='reduce']) .disclosure-chevron {
        transition: none;
      }
      @media (prefers-reduced-motion: reduce) {
        .disclosure-chevron {
          transition: none;
        }
      }
    `,
  ],
})
export class BackupSecondaryExportPanelComponent {
  readonly context = input.required<BackupExportPanelComponent>();
}
