import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LucideDynamicIcon } from '@core/icons/lucide-icons';
import { UiSelectComponent } from '@shared/components/ui-select/ui-select';
import { SettingsShortcutsPanelComponent } from '../settings-shortcuts-panel/settings-shortcuts-panel';
import { SettingsPreferencesBase } from './settings-preferences-base';
import { SettingsAppearanceThemeCardComponent } from './settings-appearance-theme-card';
import { SettingsShellLayoutCardComponent } from './settings-shell-layout-card';
@Component({
  selector: 'app-settings-preferences-section',
  standalone: true,
  imports: [
    LucideDynamicIcon,
    UiSelectComponent,
    SettingsShortcutsPanelComponent,
    SettingsAppearanceThemeCardComponent,
    SettingsShellLayoutCardComponent,
  ],
  templateUrl: './settings-preferences-section.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class SettingsPreferencesSectionComponent extends SettingsPreferencesBase {}
