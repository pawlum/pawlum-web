import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideArrowLeftRight,
  LucideBookOpen,
  LucideDownload,
  LucideDynamicIcon,
  LucideUpload,
} from '@core/icons/lucide-icons';
import { ExternalCsvPresetId } from '../../models/data-portability.model';
import { DataPortabilityService } from '../../services/data-portability.service';

@Component({
  selector: 'app-external-migration-panel',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './external-migration-panel.html',
  styles: [
    `
      .external-action-btn {
        transition:
          background-color 180ms ease-out,
          border-color 180ms ease-out,
          color 180ms ease-out,
          transform 180ms ease-out;
      }

      .external-action-icon {
        transition: transform 180ms ease-out;
      }

      :host-context(html[data-reduced-motion='reduce']) .external-action-btn,
      :host-context(html[data-reduced-motion='reduce']) .external-action-btn:hover,
      :host-context(html[data-reduced-motion='reduce']) .external-action-icon,
      :host-context(html[data-reduced-motion='reduce'])
        .external-action-btn:hover
        .external-action-icon {
        transition: none;
        transform: none;
      }

      @media (prefers-reduced-motion: reduce) {
        .external-action-btn,
        .external-action-btn:hover,
        .external-action-icon,
        .external-action-btn:hover .external-action-icon {
          transition: none;
          transform: none;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    id: 'external-migration',
    'data-setting-id': 'external-migration',
    class: 'block',
  },
})
export class ExternalMigrationPanelComponent {
  protected readonly i18n = inject(I18nService);
  private readonly dataPortability = inject(DataPortabilityService);

  readonly arrowLeftRightIcon = LucideArrowLeftRight;
  readonly bookOpenIcon = LucideBookOpen;
  readonly downloadIcon = LucideDownload;
  readonly uploadIcon = LucideUpload;

  readonly requestCsvImport = output<ExternalCsvPresetId>();
  readonly requestEreaderImport = output<void>();
  readonly statusChange = output<string>();
  readonly errorChange = output<string>();
  readonly clearFeedback = output<void>();

  readonly isExportingGoodreadsCsv = signal(false);

  triggerExternalImport(preset: ExternalCsvPresetId): void {
    this.clearFeedback.emit();
    this.requestCsvImport.emit(preset);
  }

  triggerEreaderImport(): void {
    this.clearFeedback.emit();
    this.requestEreaderImport.emit();
  }

  exportGoodreadsCsv(): void {
    this.clearFeedback.emit();
    this.isExportingGoodreadsCsv.set(true);
    try {
      this.dataPortability.downloadGoodreadsCsvCatalog();
      this.statusChange.emit(this.i18n.t().settings.portability.exportSuccessGoodreadsCsv);
    } catch {
      this.errorChange.emit(this.i18n.t().settings.portability.exportErrorGeneric);
    } finally {
      this.isExportingGoodreadsCsv.set(false);
    }
  }
}
