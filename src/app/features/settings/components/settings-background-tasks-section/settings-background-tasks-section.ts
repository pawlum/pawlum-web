import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LucideBell, LucideDynamicIcon } from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { BackgroundTaskAutoDismiss } from '../../../../core/models/app-preferences.model';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import {
  SystemNotificationPermission,
  getSystemNotificationPermission,
  requestSystemNotificationPermission,
} from '../../../../core/utils/background-notifications.utils';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';

@Component({
  selector: 'app-settings-background-tasks-section',
  standalone: true,
  imports: [LucideDynamicIcon, UiSelectComponent],
  templateUrl: './settings-background-tasks-section.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
})
export class SettingsBackgroundTasksSectionComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly appPreferences = inject(AppPreferencesService);

  protected readonly BellIcon = LucideBell;
  protected readonly permissionState = signal<SystemNotificationPermission>(
    getSystemNotificationPermission()
  );
  protected readonly isRequestingPermission = signal(false);

  protected readonly autoDismissOptions = computed<readonly UiSelectOption[]>(() => {
    const copy = this.i18n.t().settings.backgroundTasks;
    return [
      { value: '5s', label: copy.autoDismiss5s },
      { value: '10s', label: copy.autoDismiss10s },
      { value: 'manual', label: copy.autoDismissManual },
    ];
  });

  protected readonly helperHint = computed<string | null>(() => {
    const copy = this.i18n.t().settings.backgroundTasks;
    const state = this.permissionState();
    if (state === 'unsupported') {
      return copy.unsupportedHint;
    }
    if (state === 'denied') {
      return copy.permissionDeniedHint;
    }
    return null;
  });

  protected onAutoDismissChange(value: string): void {
    const next: BackgroundTaskAutoDismiss = value === '10s' || value === 'manual' ? value : '5s';
    this.appPreferences.setBackgroundTaskAutoDismiss(next);
  }

  protected async toggleSystemNotifications(): Promise<void> {
    if (this.isRequestingPermission()) {
      return;
    }
    if (this.appPreferences.backgroundSystemNotifications()) {
      this.appPreferences.setBackgroundSystemNotifications(false);
      return;
    }

    const currentPermission = getSystemNotificationPermission();
    this.permissionState.set(currentPermission);

    if (currentPermission === 'unsupported' || currentPermission === 'denied') {
      this.appPreferences.setBackgroundSystemNotifications(false);
      return;
    }

    if (currentPermission === 'granted') {
      this.appPreferences.setBackgroundSystemNotifications(true);
      return;
    }

    this.isRequestingPermission.set(true);
    try {
      const result = await requestSystemNotificationPermission();
      this.permissionState.set(result);
      this.appPreferences.setBackgroundSystemNotifications(result === 'granted');
    } finally {
      this.isRequestingPermission.set(false);
    }
  }
}
