import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { getDateTimeFormatter } from '@core/utils/date-formatter';
import { ImportExecutionResult } from '../../models/data-portability.model';
import { EreaderImportCommitResult } from '../../services/ereader-import.service';
import { BackupExportPanelComponent } from '../backup-export-panel/backup-export-panel';
import { BackupImportPanelComponent } from '../backup-import-panel/backup-import-panel';
import { EreaderImportModalComponent } from '../ereader-import-modal/ereader-import-modal';
import { ExternalMigrationPanelComponent } from '../external-migration-panel/external-migration-panel';
import { ImportWorkspaceComponent } from '../import-workspace/import-workspace';
import { LocalFolderSyncPanelComponent } from '../local-folder-sync-panel/local-folder-sync-panel';

@Component({
  selector: 'app-data-portability-section',
  standalone: true,
  imports: [
    BackupExportPanelComponent,
    BackupImportPanelComponent,
    EreaderImportModalComponent,
    ExternalMigrationPanelComponent,
    ImportWorkspaceComponent,
    LocalFolderSyncPanelComponent,
  ],
  templateUrl: './data-portability-section.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
})
export class DataPortabilitySectionComponent {
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly i18n = inject(I18nService);

  readonly dataChanged = output<void>();
  readonly requestCoverEnrichment = output<void>();

  private readonly importPanelRef = viewChild<BackupImportPanelComponent>('importPanel');
  private readonly importWorkspaceAnchor =
    viewChild<ElementRef<HTMLElement>>('importWorkspaceAnchor');

  readonly statusMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly lastImportResult = signal<ImportExecutionResult | null>(null);
  readonly isEreaderImportOpen = signal(false);

  readonly formattedLastBackupDate = computed(() => {
    const raw = this.appPreferences.lastBackupExportedAt();
    if (!raw) {
      return this.i18n.t().settings.portability.lastBackupNever;
    }
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      return this.i18n.t().settings.portability.lastBackupNever;
    }
    const locale = this.i18n.locale() === 'en' ? 'en-US' : 'es-ES';
    return getDateTimeFormatter(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(parsed);
  });

  onPanelStatus(message: string): void {
    this.errorMessage.set(null);
    this.statusMessage.set(message || null);
  }

  onPanelError(message: string): void {
    this.errorMessage.set(message || null);
  }

  onClearFeedback(): void {
    this.statusMessage.set(null);
    this.errorMessage.set(null);
    this.lastImportResult.set(null);
  }

  onImportCompleted(result: ImportExecutionResult): void {
    this.lastImportResult.set(result);
  }

  dismissStatus(): void {
    this.statusMessage.set(null);
    this.lastImportResult.set(null);
  }

  onRequestCoverEnrichment(): void {
    this.requestCoverEnrichment.emit();
  }

  dismissError(): void {
    this.errorMessage.set(null);
  }

  async onFolderRestoreFile(file: File): Promise<void> {
    await this.importPanelRef()?.loadExternalFile(file);
    const anchor = this.importWorkspaceAnchor()?.nativeElement;
    if (anchor && typeof anchor.scrollIntoView === 'function') {
      anchor.scrollIntoView({
        behavior: this.appPreferences.reducedMotion() ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  }

  openEreaderImport(): void {
    this.onClearFeedback();
    this.isEreaderImportOpen.set(true);
  }

  closeEreaderImport(): void {
    this.isEreaderImportOpen.set(false);
  }

  onEreaderImportCompleted(result: EreaderImportCommitResult): void {
    const message = this.i18n
      .t()
      .settings.ereaderImport.importCompletedBanner.replace(
        '{created}',
        String(result.booksCreated)
      )
      .replace('{updated}', String(result.booksUpdated))
      .replace('{annotations}', String(result.annotationsImported));
    this.statusMessage.set(message);
    this.dataChanged.emit();
  }
}
