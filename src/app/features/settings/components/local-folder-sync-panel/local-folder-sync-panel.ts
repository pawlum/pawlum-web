import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideAlertTriangle,
  LucideCheckCircle2,
  LucideClock,
  LucideDownload,
  LucideDynamicIcon,
  LucideEye,
  LucideEyeOff,
  LucideFolderOpen,
  LucideFolderSync,
  LucideInfo,
  LucideLink2,
  LucideLoader2,
  LucideLock,
  LucideRefreshCw,
  LucideShare2,
  LucideShieldAlert,
  LucideShieldCheck,
  LucideUnlink,
  LucideUpload,
} from '@core/icons/lucide-icons';
import { FolderSyncFileStrategy, FolderSyncFrequency } from '@core/models/app-preferences.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { getDateTimeFormatter } from '@core/utils/date-formatter';
import { UiSelectComponent, type UiSelectOption } from '@shared/components/ui-select/ui-select';
import { canShareFileType, shareBlobFile } from '@shared/utils/web-share.utils';
import { DataPortabilityService } from '../../services/data-portability.service';
import { FolderSyncError, LocalFolderSyncService } from '../../services/local-folder-sync.service';
import {
  buildDatedBackupFilename,
  isMobileOrTouchEnvironment,
  ROLLING_BACKUP_ZIP_FILENAME,
} from '../../utils/local-folder-sync.utils';

const MAX_SNAPSHOT_CHOICES = [3, 5, 10, 15, 30] as const;

@Component({
  selector: 'app-local-folder-sync-panel',
  standalone: true,
  imports: [LucideDynamicIcon, UiSelectComponent],
  templateUrl: './local-folder-sync-panel.html',
  styles: [
    `
      :host-context(html[data-reduced-motion='reduce']) .folder-sync-motion,
      :host-context(html[data-reduced-motion='reduce']) .folder-sync-spin {
        transition: none !important;
        animation: none !important;
      }

      @media (prefers-reduced-motion: reduce) {
        .folder-sync-motion,
        .folder-sync-spin {
          transition: none !important;
          animation: none !important;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
})
export class LocalFolderSyncPanelComponent implements OnInit {
  protected readonly folderSync = inject(LocalFolderSyncService);
  protected readonly appPreferences = inject(AppPreferencesService);
  private readonly dataPortability = inject(DataPortabilityService);
  protected readonly i18n = inject(I18nService);

  readonly statusFeedback = output<string>();
  readonly errorFeedback = output<string>();
  readonly clearFeedback = output<void>();
  readonly restoreFileLoaded = output<File>();

  protected readonly folderSyncIcon = LucideFolderSync;
  protected readonly folderOpenIcon = LucideFolderOpen;
  protected readonly refreshIcon = LucideRefreshCw;
  protected readonly loaderIcon = LucideLoader2;
  protected readonly downloadIcon = LucideDownload;
  protected readonly uploadIcon = LucideUpload;
  protected readonly linkIcon = LucideLink2;
  protected readonly unlinkIcon = LucideUnlink;
  protected readonly lockIcon = LucideLock;
  protected readonly eyeIcon = LucideEye;
  protected readonly eyeOffIcon = LucideEyeOff;
  protected readonly infoIcon = LucideInfo;
  protected readonly clockIcon = LucideClock;
  protected readonly checkCircleIcon = LucideCheckCircle2;
  protected readonly alertTriangleIcon = LucideAlertTriangle;
  protected readonly shieldCheckIcon = LucideShieldCheck;
  protected readonly shieldAlertIcon = LucideShieldAlert;
  protected readonly shareIcon = LucideShare2;

  readonly isFallbackExporting = signal<boolean>(false);
  readonly isFallbackSharing = signal<boolean>(false);
  readonly showPassphrasePrompt = signal<boolean>(false);
  readonly passphrase = signal<string>('');
  readonly showPassphraseText = signal<boolean>(false);

  readonly isMobileEnvironment = computed(() => isMobileOrTouchEnvironment());
  readonly canShareZipBackup = computed(() =>
    canShareFileType('application/zip', ROLLING_BACKUP_ZIP_FILENAME)
  );

  readonly showMaxSnapshots = computed(() => {
    const strategy = this.appPreferences.folderSyncFileStrategy();
    return strategy === 'dated' || strategy === 'both';
  });

  readonly maxSnapshotsValue = computed(() => String(this.appPreferences.folderSyncMaxSnapshots()));

  readonly formattedLastSync = computed(() => {
    const raw = this.appPreferences.lastFolderSyncAt();
    if (!raw) {
      return this.i18n.t().settings.folderSync.lastSyncNever;
    }
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      return this.i18n.t().settings.folderSync.lastSyncNever;
    }
    const locale = this.i18n.locale() === 'en' ? 'en-US' : 'es-ES';
    return getDateTimeFormatter(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(parsed);
  });

  readonly frequencyOptions = computed<readonly UiSelectOption[]>(() => {
    const t = this.i18n.t().settings.folderSync;
    return [
      { value: 'off', label: t.frequencyOff },
      { value: 'daily', label: t.frequencyDaily },
      { value: 'weekly', label: t.frequencyWeekly },
    ];
  });

  readonly strategyOptions = computed<readonly UiSelectOption[]>(() => {
    const t = this.i18n.t().settings.folderSync;
    return [
      { value: 'rolling', label: t.strategyRolling },
      { value: 'dated', label: t.strategyDated },
      { value: 'both', label: t.strategyBoth },
    ];
  });

  readonly maxSnapshotOptions = computed<readonly UiSelectOption[]>(() => {
    const template = this.i18n.t().settings.folderSync.maxSnapshotsOption;
    return MAX_SNAPSHOT_CHOICES.map((count) => ({
      value: String(count),
      label: template.replace('{count}', String(count)),
    }));
  });

  readonly permissionBadgeLabel = computed(() => {
    const t = this.i18n.t().settings.folderSync;
    switch (this.folderSync.permissionState()) {
      case 'granted':
        return t.permissionGranted;
      case 'prompt':
        return t.permissionPrompt;
      case 'denied':
        return t.permissionDenied;
      case 'unsupported':
        return t.statusUnsupported;
      default:
        return t.statusUnlinked;
    }
  });

  readonly permissionBadgeClasses = computed(() => {
    switch (this.folderSync.permissionState()) {
      case 'granted':
        return 'border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200';
      case 'prompt':
        return 'border-amber-500/30 bg-amber-500/12 text-amber-900 dark:text-amber-200';
      case 'denied':
        return 'border-rose-500/30 bg-rose-500/12 text-rose-800 dark:text-rose-200';
      default:
        return 'border-subtle bg-surface-subtle text-ink-secondary';
    }
  });

  ngOnInit(): void {
    void this.folderSync.initialize();
  }

  async onFallbackDownload(): Promise<void> {
    if (this.isFallbackExporting() || this.isFallbackSharing()) {
      return;
    }
    this.clearFeedback.emit();
    this.isFallbackExporting.set(true);
    try {
      await this.dataPortability.downloadZipBundle();
      this.statusFeedback.emit(this.i18n.t().settings.folderSync.fallbackDownloadSuccess);
    } catch {
      this.errorFeedback.emit(this.i18n.t().settings.folderSync.fallbackDownloadError);
    } finally {
      this.isFallbackExporting.set(false);
    }
  }

  async onFallbackShare(): Promise<void> {
    if (this.isFallbackSharing() || this.isFallbackExporting()) {
      return;
    }
    this.clearFeedback.emit();
    this.isFallbackSharing.set(true);
    try {
      const zipBytes = await this.dataPortability.exportZipBundle();
      const blob = new Blob([new Uint8Array(zipBytes)], { type: 'application/zip' });
      const filename = buildDatedBackupFilename(false);
      const t = this.i18n.t().settings.folderSync;
      const result = await shareBlobFile(blob, filename, t.title, t.fallbackShareBtn);
      if (result === 'shared') {
        this.appPreferences.markBackupExported();
        this.statusFeedback.emit(t.fallbackShareSuccess);
      } else if (result === 'unsupported' || result === 'failed') {
        this.errorFeedback.emit(t.fallbackShareError);
      }
    } catch {
      this.errorFeedback.emit(this.i18n.t().settings.folderSync.fallbackShareError);
    } finally {
      this.isFallbackSharing.set(false);
    }
  }

  async onLinkOrChangeFolder(): Promise<void> {
    this.clearFeedback.emit();
    this.resetPassphraseState();
    try {
      const outcome = await this.folderSync.linkFolder();
      if (outcome === 'linked') {
        const name = this.folderSync.linkedFolderName() ?? '';
        this.statusFeedback.emit(
          this.i18n.t().settings.folderSync.linkSuccess.replace('{name}', name)
        );
      }
    } catch {
      this.errorFeedback.emit(this.i18n.t().settings.folderSync.linkError);
    }
  }

  async onUnlinkFolder(): Promise<void> {
    this.clearFeedback.emit();
    this.resetPassphraseState();
    try {
      await this.folderSync.unlinkFolder();
      this.statusFeedback.emit(this.i18n.t().settings.folderSync.unlinkSuccess);
    } catch {
      this.errorFeedback.emit(this.i18n.t().settings.folderSync.syncErrorGeneric);
    }
  }

  async onSyncNowClick(): Promise<void> {
    this.clearFeedback.emit();
    if (this.appPreferences.folderSyncEncryptBackups()) {
      this.showPassphrasePrompt.set(true);
      return;
    }
    await this.executeSync();
  }

  async onReauthorizeAndSync(): Promise<void> {
    this.clearFeedback.emit();
    if (this.appPreferences.folderSyncEncryptBackups()) {
      this.showPassphrasePrompt.set(true);
      return;
    }
    await this.executeSync();
  }

  onPassphraseInput(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    this.passphrase.set(input?.value ?? '');
  }

  toggleShowPassphraseText(): void {
    this.showPassphraseText.update((v) => !v);
  }

  cancelPassphrasePrompt(): void {
    this.resetPassphraseState();
  }

  async onConfirmEncryptedSync(): Promise<void> {
    const trimmed = this.passphrase().trim();
    if (!trimmed) {
      this.errorFeedback.emit(this.i18n.t().settings.folderSync.passphraseRequiredError);
      return;
    }
    await this.executeSync(trimmed);
  }

  private async executeSync(password?: string): Promise<void> {
    try {
      const result = await this.folderSync.syncNow({ password, interactive: true });
      this.resetPassphraseState();
      const filesText = result.filesWritten.join(', ');
      const t = this.i18n.t().settings.folderSync;
      const msg =
        result.prunedFiles.length > 0
          ? t.syncSuccessPruned
              .replace('{files}', filesText)
              .replace('{count}', String(result.prunedFiles.length))
          : t.syncSuccess.replace('{files}', filesText);
      this.statusFeedback.emit(msg);
    } catch (error) {
      this.resetPassphraseState();
      const t = this.i18n.t().settings.folderSync;
      if (error instanceof FolderSyncError && error.code === 'PERMISSION_DENIED') {
        this.errorFeedback.emit(t.syncErrorPermission);
      } else if (error instanceof FolderSyncError && error.code === 'PASSPHRASE_REQUIRED') {
        this.errorFeedback.emit(t.passphraseRequiredError);
      } else {
        this.errorFeedback.emit(t.syncErrorGeneric);
      }
    }
  }

  async onRestoreFromFolder(): Promise<void> {
    this.clearFeedback.emit();
    try {
      const file = await this.folderSync.readLatestBackupFile();
      this.statusFeedback.emit(
        this.i18n.t().settings.folderSync.restoreLoaded.replace('{name}', file.name)
      );
      this.restoreFileLoaded.emit(file);
    } catch (error) {
      const t = this.i18n.t().settings.folderSync;
      if (error instanceof FolderSyncError && error.code === 'NO_BACKUP_FOUND') {
        this.errorFeedback.emit(t.restoreErrorNoBackup);
      } else if (error instanceof FolderSyncError && error.code === 'PERMISSION_DENIED') {
        this.errorFeedback.emit(t.restoreErrorPermission);
      } else {
        this.errorFeedback.emit(t.restoreErrorGeneric);
      }
    }
  }

  onFrequencyChange(value: string): void {
    if (value === 'off' || value === 'daily' || value === 'weekly') {
      this.appPreferences.setFolderSyncFrequency(value as FolderSyncFrequency);
    }
  }

  onStrategyChange(value: string): void {
    if (value === 'rolling' || value === 'dated' || value === 'both') {
      this.appPreferences.setFolderSyncFileStrategy(value as FolderSyncFileStrategy);
    }
  }

  onMaxSnapshotsChange(value: string): void {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 2 && parsed <= 30) {
      this.appPreferences.setFolderSyncMaxSnapshots(parsed);
    }
  }

  toggleIncludeEbooks(): void {
    this.appPreferences.setFolderSyncIncludeEbooks(!this.appPreferences.folderSyncIncludeEbooks());
  }

  toggleIncludeAudiobooks(): void {
    this.appPreferences.setFolderSyncIncludeAudiobooks(
      !this.appPreferences.folderSyncIncludeAudiobooks()
    );
  }

  toggleEncryptBackups(): void {
    const next = !this.appPreferences.folderSyncEncryptBackups();
    this.appPreferences.setFolderSyncEncryptBackups(next);
    if (!next) {
      this.resetPassphraseState();
    }
  }

  private resetPassphraseState(): void {
    this.showPassphrasePrompt.set(false);
    this.passphrase.set('');
    this.showPassphraseText.set(false);
  }
}
