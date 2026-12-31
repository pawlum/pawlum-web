import { ChangeDetectionStrategy, Component } from '@angular/core';
import { SettingsPreferencesBase } from './settings-preferences-base';
@Component({
  selector: 'app-settings-shell-layout-card',
  standalone: true,
  imports: [],
  templateUrl: './settings-shell-layout-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class SettingsShellLayoutCardComponent extends SettingsPreferencesBase {}
