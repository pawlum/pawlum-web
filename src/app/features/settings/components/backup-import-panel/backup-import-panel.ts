import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { LucideDynamicIcon, LucideFileArchive, LucideUpload } from '@core/icons/lucide-icons';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import {
  ImportConflictMode,
  ImportExecutionResult,
  ImportPreviewSummary,
} from '../../models/data-portability.model';
import { CoverEnrichmentService } from '../../services/cover-enrichment.service';
import { DataPortabilityService } from '../../services/data-portability.service';
import { BackupCryptoError } from '../../utils/backup-crypto.utils';
import { ImportWorkspaceComponent } from '../import-workspace/import-workspace';

const MAX_BACKUP_FILE_BYTES = 100 * 1024 * 1024;
const DEFAULT_IMPORT_ACCEPT =
  '.zip,.json,.enc.json,.csv,application/zip,application/x-zip-compressed,application/json,text/csv';

export interface PendingEncryptedBackup {
  fileName: string;
  rawContent: string;
}

@Component({
  selector: 'app-backup-import-panel',
  standalone: true,
  imports: [LucideDynamicIcon, ImportWorkspaceComponent],
  templateUrl: './backup-import-panel.html',
  styles: [
    `
      .import-dropzone {
        transition:
          border-color 180ms ease-out,
          background-color 180ms ease-out;
      }

      :host-context(html[data-reduced-motion='reduce']) .import-dropzone {
        transition: none;
      }

      @media (prefers-reduced-motion: reduce) {
        .import-dropzone {
          transition: none;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block h-full',
  },
})
export class BackupImportPanelComponent {
  private readonly dataPortabilityService = inject(DataPortabilityService);
  private readonly coverEnrichmentService = inject(CoverEnrichmentService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly booksService = inject(BooksService);
  private readonly readingLogService = inject(ReadingLogService);
  protected readonly i18n = inject(I18nService);

  protected readonly uploadIcon = LucideUpload;
  protected readonly fileArchiveIcon = LucideFileArchive;
  protected readonly defaultImportAccept = DEFAULT_IMPORT_ACCEPT;

  readonly externalWorkspace = input<boolean>(false);

  readonly statusFeedback = output<string>();
  readonly errorFeedback = output<string>();
  readonly clearFeedback = output<void>();
  readonly importCompleted = output<ImportExecutionResult>();
  readonly dataChanged = output<void>();
  readonly requestCoverEnrichment = output<void>();

  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  readonly isDragOver = signal<boolean>(false);
  readonly previewSummary = signal<ImportPreviewSummary | null>(null);
  readonly pendingEncryptedBackup = signal<PendingEncryptedBackup | null>(null);
  readonly decryptPassword = signal<string>('');
  readonly showDecryptPassword = signal<boolean>(false);
  readonly isDecrypting = signal<boolean>(false);
  readonly conflictMode = signal<ImportConflictMode>('merge');
  readonly autoEnrichOnImport = signal<boolean>(true);
  readonly restorePreferences = signal<boolean>(true);
  readonly isImporting = signal<boolean>(false);

  onDecryptPasswordInput(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    this.decryptPassword.set(input?.value ?? '');
  }

  toggleShowDecryptPassword(): void {
    this.showDecryptPassword.update((v) => !v);
  }

  triggerFilePicker(): void {
    this.openFilePicker();
  }

  openFilePicker(accept = DEFAULT_IMPORT_ACCEPT): void {
    const input = this.fileInput()?.nativeElement;
    if (!input) {
      return;
    }
    input.accept = accept;
    input.click();
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.isDragOver()) {
      this.isDragOver.set(true);
    }
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
  }

  async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);

    const file = event.dataTransfer?.files?.[0];
    if (!file) {
      return;
    }
    await this.processFile(file);
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) {
      return;
    }
    await this.processFile(file);
  }

  async loadExternalFile(file: File): Promise<void> {
    await this.processFile(file);
  }

  private async processFile(file: File): Promise<void> {
    this.clearFeedback.emit();
    this.pendingEncryptedBackup.set(null);
    this.decryptPassword.set('');
    this.showDecryptPassword.set(false);

    if (file.size > MAX_BACKUP_FILE_BYTES) {
      this.previewSummary.set(null);
      this.errorFeedback.emit(this.i18n.t().settings.portability.importErrorInvalidFile);
      this.resetFileInput();
      return;
    }

    try {
      const isZipFile = await this.isZipArchiveFile(file);

      if (isZipFile) {
        const preview = await this.dataPortabilityService.analyzeImportZipFile(
          file.name,
          new Uint8Array(await this.readFileAsArrayBuffer(file))
        );
        this.applyParsedPreview(preview);
        return;
      }

      const rawText = await this.readFileAsText(file);
      if (this.dataPortabilityService.detectEncryptedBackup(rawText)) {
        this.previewSummary.set(null);
        this.pendingEncryptedBackup.set({ fileName: file.name, rawContent: rawText });
        return;
      }

      const preview = this.dataPortabilityService.analyzeImportFile(file.name, rawText);
      this.applyParsedPreview(preview);
    } catch {
      this.previewSummary.set(null);
      this.errorFeedback.emit(this.i18n.t().settings.portability.importErrorInvalidFile);
    } finally {
      this.resetFileInput();
    }
  }

  async unlockEncryptedBackup(): Promise<void> {
    const pending = this.pendingEncryptedBackup();
    const password = this.decryptPassword();
    if (!pending || !password || this.isDecrypting()) {
      return;
    }

    this.isDecrypting.set(true);
    this.errorFeedback.emit('');

    try {
      const preview = await this.dataPortabilityService.decryptBackupFile(
        pending.fileName,
        pending.rawContent,
        password
      );
      this.pendingEncryptedBackup.set(null);
      this.decryptPassword.set('');
      this.showDecryptPassword.set(false);
      this.applyParsedPreview(preview);
    } catch (err) {
      if (err instanceof BackupCryptoError && err.code === 'UNSUPPORTED_FORMAT') {
        this.errorFeedback.emit(this.i18n.t().settings.portability.decryptErrorUnsupportedFormat);
      } else {
        this.errorFeedback.emit(this.i18n.t().settings.portability.decryptErrorInvalidPassword);
      }
    } finally {
      this.isDecrypting.set(false);
    }
  }

  cancelEncryptedPrompt(): void {
    this.pendingEncryptedBackup.set(null);
    this.decryptPassword.set('');
    this.showDecryptPassword.set(false);
    this.clearFeedback.emit();
  }

  setConflictMode(mode: ImportConflictMode): void {
    this.conflictMode.set(mode);
  }

  onAutoEnrichChange(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    this.autoEnrichOnImport.set(Boolean(input?.checked));
  }

  onRestorePreferencesChange(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    this.restorePreferences.set(Boolean(input?.checked));
  }

  async confirmImport(): Promise<void> {
    const preview = this.previewSummary();
    if (!preview || this.isImporting() || preview.integrityStatus === 'corrupted') {
      return;
    }

    const existingBooksCount = this.booksService.books().length;
    if (this.conflictMode() === 'overwrite' && existingBooksCount > 0) {
      const t = this.i18n.t();
      const existingLogsCount = this.readingLogService.readingLogs().length;
      const confirmed = await this.confirmDialogService.confirm({
        title: t.settings.portability.confirmOverwriteTitle,
        message: t.settings.portability.confirmOverwriteMessage,
        confirmLabel: t.settings.portability.confirmOverwriteAction,
        cancelLabel: t.confirmDialog.cancel,
        severity: 'danger',
        entityPreview: {
          title: t.settings.portability.confirmOverwritePreviewTitle,
          subtitle: t.settings.portability.confirmOverwritePreviewSubtitle
            .replace('{books}', String(existingBooksCount))
            .replace('{logs}', String(existingLogsCount)),
        },
      });
      if (!confirmed) {
        return;
      }
    }

    this.isImporting.set(true);
    this.clearFeedback.emit();

    try {
      const result = await this.dataPortabilityService.executeImport(preview, this.conflictMode(), {
        applyPreferences: this.restorePreferences(),
      });
      const shouldAutoEnrich =
        this.autoEnrichOnImport() &&
        (result.incompleteMetadataCount > 0 || result.missingCoversCount > 0);
      this.previewSummary.set(null);
      this.conflictMode.set('merge');
      this.importCompleted.emit(result);
      this.statusFeedback.emit(this.i18n.t().settings.portability.importSuccessMessage);
      this.dataChanged.emit();
      if (shouldAutoEnrich) {
        this.requestCoverEnrichment.emit();
        void this.coverEnrichmentService.runIntegralEnrichment();
      }
    } catch {
      this.errorFeedback.emit(this.i18n.t().settings.portability.importErrorExecution);
    } finally {
      this.isImporting.set(false);
    }
  }

  cancelImport(): void {
    if (this.isImporting()) {
      return;
    }
    this.previewSummary.set(null);
    this.conflictMode.set('merge');
    this.clearFeedback.emit();
    this.resetFileInput();
  }

  formatCorruptedIntegrityDescription(paths?: string[]): string {
    const joined = paths && paths.length > 0 ? paths.join(', ') : 'backup.json';
    return this.i18n
      .t()
      .settings.portability.zipIntegrityCorruptedDescription.replace('{paths}', joined);
  }

  private applyParsedPreview(preview: ImportPreviewSummary): void {
    if (preview.validBooks.length === 0 && preview.validReadingLogs.length === 0) {
      this.previewSummary.set(null);
      this.errorFeedback.emit(this.i18n.t().settings.portability.importErrorNoValidRecords);
      return;
    }

    this.previewSummary.set(preview);
    this.conflictMode.set('merge');
    this.autoEnrichOnImport.set(true);
    this.restorePreferences.set(true);
  }

  private resetFileInput(): void {
    const input = this.fileInput()?.nativeElement;
    if (input) {
      input.value = '';
    }
  }

  private async readFileAsText(file: File): Promise<string> {
    if (typeof file.text === 'function') {
      return file.text();
    }
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(reader.error ?? new Error('Unable to read file'));
      reader.readAsText(file);
    });
  }

  private async isZipArchiveFile(file: File): Promise<boolean> {
    if (
      file.name.toLowerCase().endsWith('.zip') ||
      file.type === 'application/zip' ||
      file.type === 'application/x-zip-compressed'
    ) {
      return true;
    }

    if (file.size >= 4 && typeof file.slice === 'function') {
      const header = new Uint8Array(await this.readFileAsArrayBuffer(file.slice(0, 4)));
      return (
        header.length >= 4 &&
        header[0] === 0x50 &&
        header[1] === 0x4b &&
        header[2] === 0x03 &&
        header[3] === 0x04
      );
    }

    return false;
  }

  private async readFileAsArrayBuffer(file: Blob): Promise<ArrayBuffer> {
    if (typeof file.arrayBuffer === 'function') {
      return file.arrayBuffer();
    }
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(reader.result);
        } else {
          reject(new Error('Unable to read binary file'));
        }
      };
      reader.onerror = () => reject(reader.error ?? new Error('Unable to read binary file'));
      reader.readAsArrayBuffer(file);
    });
  }
}
