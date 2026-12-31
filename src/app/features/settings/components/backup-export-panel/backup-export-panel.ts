import { BackupSecondaryExportPanelComponent } from './backup-secondary-export-panel';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideChevronDown,
  LucideDownload,
  LucideDynamicIcon,
  LucideEye,
  LucideEyeOff,
  LucideFileArchive,
  LucideHeadphones,
  LucideLock,
  LucideSlidersHorizontal,
} from '@core/icons/lucide-icons';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { DataPortabilityService } from '../../services/data-portability.service';
import { BACKUP_MIN_PASSWORD_LENGTH, isWebCryptoAvailable } from '../../utils/backup-crypto.utils';
import { formatBytesLabel } from '../../utils/data-portability-format.utils';
import { evaluatePassphraseStrength } from '../../utils/passphrase-strength.utils';

@Component({
  selector: 'app-backup-export-panel',
  standalone: true,
  imports: [LucideDynamicIcon, BackupSecondaryExportPanelComponent],
  templateUrl: './backup-export-panel.html',
  styles: [
    `
      .passphrase-meter-fill {
        transition:
          width 200ms ease-out,
          background-color 200ms ease-out;
      }

      .disclosure-chevron {
        transition: transform 200ms ease-out;
      }

      :host-context(html[data-reduced-motion='reduce']) .passphrase-meter-fill,
      :host-context(html[data-reduced-motion='reduce']) .disclosure-chevron {
        transition: none;
      }

      @media (prefers-reduced-motion: reduce) {
        .passphrase-meter-fill,
        .disclosure-chevron {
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
export class BackupExportPanelComponent {
  private readonly dataPortabilityService = inject(DataPortabilityService);
  private readonly ebookStorage = inject(EbookStorageService);
  private readonly audiobookStorage = inject(AudiobookStorageService, { optional: true });
  protected readonly appPreferences = inject(AppPreferencesService);
  readonly i18n = inject(I18nService);

  protected readonly downloadIcon = LucideDownload;
  protected readonly fileArchiveIcon = LucideFileArchive;
  protected readonly headphonesIcon = LucideHeadphones;
  readonly chevronDownIcon = LucideChevronDown;
  protected readonly eyeIcon = LucideEye;
  protected readonly eyeOffIcon = LucideEyeOff;
  protected readonly lockIcon = LucideLock;
  protected readonly slidersHorizontalIcon = LucideSlidersHorizontal;

  readonly statusFeedback = output<string>();
  readonly errorFeedback = output<string>();
  readonly clearFeedback = output<void>();

  readonly encryptionEnabled = signal<boolean>(false);
  readonly exportPassword = signal<string>('');
  readonly exportConfirmPassword = signal<string>('');
  readonly showExportPassword = signal<boolean>(false);
  readonly showExportConfirmPassword = signal<boolean>(false);
  readonly isExporting = signal<boolean>(false);
  readonly includeEbooksInZip = signal<boolean>(false);
  readonly includeAudiobooksInZip = signal<boolean>(false);
  readonly showMoreExportOptions = signal<boolean>(false);

  readonly ebookCount = this.ebookStorage.fileCount;
  readonly ebookTotalBytes = this.ebookStorage.totalBytes;
  readonly audiobookCount = computed(() => this.audiobookStorage?.fileCount() ?? 0);
  readonly audiobookTotalBytes = computed(() => this.audiobookStorage?.totalBytes() ?? 0);
  readonly formattedAudiobookSize = computed(() => formatBytesLabel(this.audiobookTotalBytes()));
  readonly includeAudiobooksLabel = computed(() =>
    this.i18n
      .t()
      .settings.portability.includeAudiobooksInZipLabel.replace(
        '{count}',
        String(this.audiobookCount())
      )
      .replace('{size}', this.formattedAudiobookSize())
  );
  readonly formattedEbookSize = computed(() => formatBytesLabel(this.ebookTotalBytes()));
  readonly zipWithEbooksDescription = computed(() => {
    const portability = this.i18n.t().settings.portability;
    const count = this.ebookCount();
    if (count === 0) {
      return portability.exportZipWithEbooksEmptyDescription;
    }
    return portability.exportZipWithEbooksDescription
      .replace('{count}', String(count))
      .replace('{size}', this.formattedEbookSize());
  });
  readonly includeEbooksLabel = computed(() =>
    this.i18n
      .t()
      .settings.portability.includeEbooksInZipLabel.replace('{count}', String(this.ebookCount()))
      .replace('{size}', this.formattedEbookSize())
  );

  readonly webCryptoSupported = isWebCryptoAvailable();
  readonly minPasswordLength = BACKUP_MIN_PASSWORD_LENGTH;

  readonly passphraseEvaluation = computed(() => evaluatePassphraseStrength(this.exportPassword()));
  readonly passwordStrength = computed(() => this.passphraseEvaluation().level);
  readonly passphraseLevelLabel = computed(() => {
    const portability = this.i18n.t().settings.portability;
    switch (this.passphraseEvaluation().level) {
      case 'strong':
        return portability.encryptionStrengthStrong;
      case 'good':
        return portability.encryptionStrengthGood;
      case 'fair':
        return portability.encryptionStrengthFair;
      default:
        return portability.encryptionStrengthWeak;
    }
  });
  readonly passphraseHintLabels = computed(() => {
    const hintsDict = this.i18n.t().settings.portability.passphraseHints;
    return this.passphraseEvaluation()
      .hints.slice(0, 2)
      .map((hint) => hintsDict[hint]);
  });
  readonly passwordsMismatch = computed(
    () =>
      this.exportConfirmPassword().length > 0 &&
      this.exportPassword() !== this.exportConfirmPassword()
  );
  readonly isExportPasswordValid = computed(
    () =>
      !this.encryptionEnabled() ||
      (this.webCryptoSupported &&
        this.exportPassword().length >= BACKUP_MIN_PASSWORD_LENGTH &&
        this.exportPassword() === this.exportConfirmPassword())
  );

  toggleIncludePreferencesInBackup(): void {
    const current = this.appPreferences.includePreferencesInBackup();
    this.appPreferences.updatePreferences({ includePreferencesInBackup: !current });
  }

  toggleEncryptionEnabled(): void {
    const next = !this.encryptionEnabled();
    this.encryptionEnabled.set(next);
    if (!next) {
      this.clearExportPasswordState();
    }
    this.clearFeedback.emit();
  }

  onExportPasswordInput(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    this.exportPassword.set(input?.value ?? '');
  }

  onExportConfirmPasswordInput(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    this.exportConfirmPassword.set(input?.value ?? '');
  }

  toggleShowExportPassword(): void {
    this.showExportPassword.update((v) => !v);
  }

  toggleShowExportConfirmPassword(): void {
    this.showExportConfirmPassword.update((v) => !v);
  }

  toggleIncludeEbooksInZip(): void {
    this.includeEbooksInZip.update((v) => !v);
  }

  toggleIncludeAudiobooksInZip(): void {
    this.includeAudiobooksInZip.update((v) => !v);
  }

  toggleMoreExportOptions(): void {
    this.showMoreExportOptions.update((v) => !v);
  }

  async onExportZipWithEbooks(): Promise<void> {
    if (this.ebookCount() === 0 || this.isExporting()) {
      return;
    }
    await this.runZipExport(true);
  }

  async onExportZipWithoutEbooks(): Promise<void> {
    await this.runZipExport(false);
  }

  async onExportZip(): Promise<void> {
    const includeEbooks = this.includeEbooksInZip() && this.ebookCount() > 0;
    await this.runZipExport(includeEbooks);
  }

  private async runZipExport(includeEbooks: boolean): Promise<void> {
    const includeAudiobooks = this.includeAudiobooksInZip() && this.audiobookCount() > 0;
    await this.runExport({
      encryptedSuccessMessage: this.i18n.t().settings.portability.exportSuccessEncryptedZip,
      plainSuccessMessage: this.i18n.t().settings.portability.exportSuccessZip,
      encryptedExport: (password) =>
        includeEbooks || includeAudiobooks
          ? this.dataPortabilityService.downloadEncryptedZipBackup(password, {
              ...(includeEbooks ? { includeEbooks: true } : {}),
              ...(includeAudiobooks ? { includeAudiobooks: true } : {}),
            })
          : this.dataPortabilityService.downloadEncryptedZipBackup(password),
      plainExport: () =>
        includeEbooks || includeAudiobooks
          ? this.dataPortabilityService.downloadZipBundle({
              ...(includeEbooks ? { includeEbooks: true } : {}),
              ...(includeAudiobooks ? { includeAudiobooks: true } : {}),
            })
          : this.dataPortabilityService.downloadZipBundle(),
    });
  }

  async onExportStructuredEbooksZip(): Promise<void> {
    if (this.ebookCount() === 0 || this.isExporting()) {
      return;
    }

    this.clearFeedback.emit();
    this.isExporting.set(true);

    try {
      await this.dataPortabilityService.downloadStructuredEbooksZip();
      this.statusFeedback.emit(this.i18n.t().settings.portability.exportSuccessEbookLibrary);
    } catch {
      this.errorFeedback.emit(this.i18n.t().settings.portability.exportErrorGeneric);
    } finally {
      this.isExporting.set(false);
    }
  }

  async onExportJson(): Promise<void> {
    await this.runExport({
      encryptedSuccessMessage: this.i18n.t().settings.portability.exportSuccessEncryptedJson,
      plainSuccessMessage: this.i18n.t().settings.portability.exportSuccessJson,
      encryptedExport: (password) =>
        this.dataPortabilityService.downloadEncryptedJsonBackup(password, { includeCovers: true }),
      plainExport: () => this.dataPortabilityService.downloadJsonBackup(),
    });
  }

  async onExportLightJson(): Promise<void> {
    await this.runExport({
      encryptedSuccessMessage: this.i18n.t().settings.portability.exportSuccessEncryptedJson,
      plainSuccessMessage: this.i18n.t().settings.portability.exportSuccessLightJson,
      encryptedExport: (password) =>
        this.dataPortabilityService.downloadEncryptedJsonBackup(password, {
          includeCovers: false,
        }),
      plainExport: () => this.dataPortabilityService.downloadLightweightJsonBackup(),
    });
  }

  onExportCsv(): void {
    this.clearFeedback.emit();
    this.dataPortabilityService.downloadCsvCatalog();
    this.statusFeedback.emit(this.i18n.t().settings.portability.exportSuccessCsv);
  }

  formatBytesLabel = formatBytesLabel;

  private async runExport(options: {
    encryptedSuccessMessage: string;
    plainSuccessMessage: string;
    encryptedExport: (password: string) => Promise<void>;
    plainExport: () => Promise<void>;
  }): Promise<void> {
    this.clearFeedback.emit();

    if (this.encryptionEnabled()) {
      const password = this.validateExportPassword();
      if (!password) {
        return;
      }
      this.isExporting.set(true);
      try {
        await options.encryptedExport(password);
        this.statusFeedback.emit(options.encryptedSuccessMessage);
      } catch {
        this.errorFeedback.emit(this.i18n.t().settings.portability.encryptionUnavailableError);
      } finally {
        this.isExporting.set(false);
        this.clearExportPasswordState();
      }
      return;
    }

    this.isExporting.set(true);
    try {
      await options.plainExport();
      this.statusFeedback.emit(options.plainSuccessMessage);
    } catch {
      this.errorFeedback.emit(this.i18n.t().settings.portability.exportErrorGeneric);
    } finally {
      this.isExporting.set(false);
    }
  }

  private validateExportPassword(): string | null {
    if (!this.webCryptoSupported) {
      this.errorFeedback.emit(this.i18n.t().settings.portability.encryptionUnavailableError);
      return null;
    }
    const password = this.exportPassword();
    if (password.length < BACKUP_MIN_PASSWORD_LENGTH) {
      this.errorFeedback.emit(this.i18n.t().settings.portability.encryptionMinLengthHint);
      return null;
    }
    if (password !== this.exportConfirmPassword()) {
      this.errorFeedback.emit(this.i18n.t().settings.portability.encryptionMismatchError);
      return null;
    }
    return password;
  }

  private clearExportPasswordState(): void {
    this.exportPassword.set('');
    this.exportConfirmPassword.set('');
    this.showExportPassword.set(false);
    this.showExportConfirmPassword.set(false);
  }
}
