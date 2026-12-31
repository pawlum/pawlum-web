import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LucideDynamicIcon } from '@core/icons/lucide-icons';
import { SettingsPreferencesBase } from './settings-preferences-base';
@Component({
  selector: 'app-settings-appearance-theme-card',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './settings-appearance-theme-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class SettingsAppearanceThemeCardComponent extends SettingsPreferencesBase {}
