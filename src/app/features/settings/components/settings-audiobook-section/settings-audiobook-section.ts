import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { LucideDynamicIcon, LucideRotateCcw } from '@core/icons/lucide-icons';
import {
  AUDIOBOOK_SKIP_INTERVALS,
  AudiobookSkipInterval,
  MAX_AUDIOBOOK_AUTO_REWIND_SECONDS,
  MAX_AUDIOBOOK_SPEED,
  MIN_AUDIOBOOK_AUTO_REWIND_SECONDS,
  MIN_AUDIOBOOK_SPEED,
} from '@core/models/app-preferences.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';

@Component({
  selector: 'app-settings-audiobook-section',
  standalone: true,
  imports: [LucideDynamicIcon, UiSelectComponent],
  templateUrl: './settings-audiobook-section.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
})
export class SettingsAudiobookSectionComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly appPreferences = inject(AppPreferencesService);

  protected readonly RotateCcw = LucideRotateCcw;
  protected readonly minSpeed = MIN_AUDIOBOOK_SPEED;
  protected readonly maxSpeed = MAX_AUDIOBOOK_SPEED;
  protected readonly minAutoRewind = MIN_AUDIOBOOK_AUTO_REWIND_SECONDS;
  protected readonly maxAutoRewind = MAX_AUDIOBOOK_AUTO_REWIND_SECONDS;

  protected readonly formattedSpeed = computed(
    () =>
      `${this.appPreferences
        .audiobookDefaultSpeed()
        .toFixed(2)
        .replace(/\.?0+$/, '')}×`
  );
  protected readonly skipBackwardValue = computed(() =>
    String(this.appPreferences.audiobookSkipBackwardSeconds())
  );
  protected readonly skipForwardValue = computed(() =>
    String(this.appPreferences.audiobookSkipForwardSeconds())
  );

  protected readonly skipIntervalOptions = computed<readonly UiSelectOption[]>(() => {
    const template = this.i18n.t().settings.catalogReading.audiobookSkipSecondsOption;
    return AUDIOBOOK_SKIP_INTERVALS.map((seconds) => ({
      value: String(seconds),
      label: template.replace('{seconds}', String(seconds)),
    }));
  });

  protected onDefaultSpeedInput(event: Event): void {
    const rawValue = Number((event.target as HTMLInputElement | null)?.value);
    if (Number.isFinite(rawValue)) {
      this.appPreferences.updatePreferences({ audiobookDefaultSpeed: rawValue });
    }
  }

  protected onSkipBackwardChange(rawValue: string): void {
    const parsed = Number(rawValue);
    if (parsed === 10 || parsed === 15 || parsed === 30) {
      this.appPreferences.updatePreferences({
        audiobookSkipBackwardSeconds: parsed as AudiobookSkipInterval,
      });
    }
  }

  protected onSkipForwardChange(rawValue: string): void {
    const parsed = Number(rawValue);
    if (parsed === 10 || parsed === 15 || parsed === 30) {
      this.appPreferences.updatePreferences({
        audiobookSkipForwardSeconds: parsed as AudiobookSkipInterval,
      });
    }
  }

  protected onAutoRewindInput(event: Event): void {
    const rawValue = Number((event.target as HTMLInputElement | null)?.value);
    if (Number.isFinite(rawValue)) {
      this.appPreferences.updatePreferences({ audiobookAutoRewindSeconds: Math.round(rawValue) });
    }
  }

  protected toggleAutoLogSessions(): void {
    this.appPreferences.updatePreferences({
      audiobookAutoLogSessions: !this.appPreferences.audiobookAutoLogSessions(),
    });
  }

  protected toggleSyncWithEbook(): void {
    this.appPreferences.updatePreferences({
      audiobookSyncWithEbook: !this.appPreferences.audiobookSyncWithEbook(),
    });
  }

  protected resetAudiobookPreferences(): void {
    this.appPreferences.resetAudiobookPreferences();
  }
}
