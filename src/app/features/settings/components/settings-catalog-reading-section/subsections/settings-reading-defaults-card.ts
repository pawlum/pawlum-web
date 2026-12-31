import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LucideClock, LucideDynamicIcon, LucideRotateCcw } from '@core/icons/lucide-icons';
import { I18nService } from '@core/i18n/i18n.service';
import {
  DefaultBookFormat,
  DefaultBookStatus,
  DEFAULT_READING_SPEED_WPM,
  MAX_READING_SPEED_WPM,
  MIN_READING_SPEED_WPM,
  RatingReminderInterval,
} from '@core/models/app-preferences.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { UiStateService } from '@core/services/ui-state.service';
import { SUPPORTED_PURCHASE_CURRENCIES } from '@domain/books/models/book.model';
import { ReadingSpeedTestModalComponent } from '@shared/components/reading-speed-test-modal/reading-speed-test-modal';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';
@Component({
  selector: 'app-settings-reading-defaults-card',
  standalone: true,
  imports: [LucideDynamicIcon, UiSelectComponent, ReadingSpeedTestModalComponent],
  templateUrl: './settings-reading-defaults-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class SettingsReadingDefaultsCardComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly appPreferences = inject(AppPreferencesService);
  private readonly uiState = inject(UiStateService);
  protected readonly reducedMotion = this.appPreferences.reducedMotion;
  protected readonly Clock = LucideClock;
  protected readonly RotateCcw = LucideRotateCcw;
  protected readonly defaultReadingSpeedWpm = DEFAULT_READING_SPEED_WPM;
  protected readonly minReadingSpeedWpm = MIN_READING_SPEED_WPM;
  protected readonly maxReadingSpeedWpm = MAX_READING_SPEED_WPM;
  protected readonly isSpeedTestOpen = signal<boolean>(false);
  protected readonly hasOpenedSpeedTest = signal<boolean>(false);

  protected readonly formatOptions: readonly DefaultBookFormat[] = [
    'physical',
    'ebook',
    'audiobook',
  ];
  protected readonly statusOptions: readonly DefaultBookStatus[] = ['pending', 'reading'];
  protected readonly purchaseCurrencies = SUPPORTED_PURCHASE_CURRENCIES;
  protected readonly formatSelectOptions = computed<readonly UiSelectOption[]>(() =>
    this.formatOptions.map((format) => ({ value: format, label: this.getFormatLabel(format) }))
  );

  protected readonly statusSelectOptions = computed<readonly UiSelectOption[]>(() =>
    this.statusOptions.map((status) => ({ value: status, label: this.i18n.t().status[status] }))
  );

  protected readonly ratingReminderOptions = computed<readonly UiSelectOption[]>(() => {
    const copy = this.i18n.t().settings.catalogReading;
    return [
      { value: 'off', label: copy.ratingReminderOff },
      { value: '1d', label: copy.ratingReminder1d },
      { value: '3d', label: copy.ratingReminder3d },
      { value: '7d', label: copy.ratingReminder7d },
    ];
  });

  protected readonly purchaseCurrencyOptions = computed<readonly UiSelectOption[]>(() =>
    this.purchaseCurrencies.map((code) => ({ value: code, label: code }))
  );

  protected onDefaultFormatChange(rawValue: string): void {
    const nextFormat: DefaultBookFormat =
      rawValue === 'ebook' || rawValue === 'audiobook' ? rawValue : 'physical';
    this.appPreferences.updatePreferences({ defaultBookFormat: nextFormat });
  }

  protected getFormatLabel(format: DefaultBookFormat): string {
    return this.i18n.t().bookForm.formats[format];
  }

  protected onDefaultStatusChange(rawValue: string): void {
    const nextStatus: DefaultBookStatus = rawValue === 'reading' ? 'reading' : 'pending';
    this.appPreferences.updatePreferences({ defaultBookStatus: nextStatus });
  }

  protected onRatingReminderIntervalChange(rawValue: string): void {
    const nextInterval: RatingReminderInterval =
      rawValue === 'off' || rawValue === '3d' || rawValue === '7d' ? rawValue : '1d';
    this.appPreferences.setRatingReminderInterval(nextInterval);
  }

  protected onDefaultPurchaseCurrencyChange(rawValue: string): void {
    const normalized = rawValue.trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(normalized)) {
      this.appPreferences.updatePreferences({ defaultPurchaseCurrency: normalized });
    }
  }

  protected toggleTrackReadingTime(): void {
    this.appPreferences.updatePreferences({
      trackReadingTime: !this.appPreferences.trackReadingTime(),
    });
  }

  protected onReadingSpeedInput(event: Event): void {
    const rawValue = Number((event.target as HTMLInputElement | null)?.value);
    if (Number.isFinite(rawValue)) {
      this.appPreferences.setReadingSpeedWpm(rawValue);
    }
  }

  protected resetReadingSpeed(): void {
    this.appPreferences.resetReadingSpeedWpm();
    this.uiState.showToast(this.i18n.t().settings.catalogReading.readingSpeedSavedToast);
  }

  protected openSpeedTest(): void {
    this.hasOpenedSpeedTest.set(true);
    this.isSpeedTestOpen.set(true);
  }

  protected closeSpeedTest(): void {
    this.isSpeedTestOpen.set(false);
  }
}
