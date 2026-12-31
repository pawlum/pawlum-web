import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LucideDynamicIcon, LucideRotateCcw } from '@core/icons/lucide-icons';
import { I18nService } from '@core/i18n/i18n.service';
import { CONFIRM_SUPPRESSION_KEYS, ConfirmSuppressionKey } from '@core/models/confirm-dialog.model';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
@Component({
  selector: 'app-settings-confirmations-card',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './settings-confirmations-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class SettingsConfirmationsCardComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly confirmDialogService = inject(ConfirmDialogService);
  protected readonly RotateCcw = LucideRotateCcw;
  protected readonly confirmationKeys = CONFIRM_SUPPRESSION_KEYS;
  protected readonly hasSuppressedConfirms = computed(
    () => this.confirmDialogService.suppressedKeys().length > 0
  );
  protected isConfirmationEnabled(key: ConfirmSuppressionKey): boolean {
    return !this.confirmDialogService.isSuppressed(key);
  }

  protected toggleConfirmationPrompt(key: ConfirmSuppressionKey): void {
    const currentlySuppressed = this.confirmDialogService.isSuppressed(key);
    this.confirmDialogService.setSuppressed(key, !currentlySuppressed);
  }

  protected getConfirmationLabel(key: ConfirmSuppressionKey): string {
    const copy = this.i18n.t().settings.catalogReading;
    const map: Record<ConfirmSuppressionKey, string> = {
      deleteReadingLog: copy.confirmDeleteReadingLogLabel,
      unlinkSagaBook: copy.confirmUnlinkSagaBookLabel,
      manualAntiqueYear: copy.confirmManualAntiqueYearLabel,
    };
    return map[key];
  }

  protected resetSuppressedConfirms(): void {
    this.confirmDialogService.resetSuppressed();
  }
}
