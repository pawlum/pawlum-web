import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import {
  LucideCheck,
  LucideDynamicIcon,
  LucideMonitor,
  LucideMoon,
  LucidePanelBottom,
  LucidePanelLeft,
  LucidePanelRight,
  LucidePanelTop,
  LucideSparkles,
  LucideSun,
} from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { SupportedLocale } from '../../../../core/i18n/i18n.types';
import {
  ContentWidthPreference,
  ModalDrawerSidePreference,
  ReducedMotionPreference,
} from '../../../../core/models/app-preferences.model';
import { FamiliarVisibilityMode } from '../../../../core/models/reading-familiar.model';
import {
  THEME_PACK_REGISTRY,
  ThemePackDefinition,
  ThemePackId,
  getThemePackDefinition,
} from '../../../../core/models/theme-pack.model';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { DockPositionService } from '../../../../core/services/dock-position.service';
import { AccentPalette, ThemeMode, ThemeService } from '../../../../core/services/theme.service';
import { DockPosition, MobileDockPosition } from '../../../../core/utils/dock-snap.utils';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';
import { SettingsShortcutsPanelComponent } from '../settings-shortcuts-panel/settings-shortcuts-panel';

interface AccentSwatchOption {
  readonly id: AccentPalette;
  readonly colorHex: string;
}

type ThemeModeIcon =
  typeof LucideSun | typeof LucideMoon | typeof LucideSparkles | typeof LucideMonitor;
type DockPositionIcon =
  | typeof LucidePanelLeft
  | typeof LucidePanelRight
  | typeof LucidePanelTop
  | typeof LucidePanelBottom;

interface ThemeModeOption {
  readonly mode: ThemeMode;
  readonly testId: string;
  readonly icon: ThemeModeIcon;
}

const ACCENT_SWATCH_OPTIONS: readonly AccentSwatchOption[] = [
  { id: 'blue', colorHex: '#2563eb' },
  { id: 'indigo', colorHex: '#4f46e5' },
  { id: 'emerald', colorHex: '#059669' },
  { id: 'amber', colorHex: '#b45309' },
  { id: 'rose', colorHex: '#be123c' },
] as const;

const THEME_MODE_OPTIONS: readonly ThemeModeOption[] = [
  { mode: 'light', testId: 'theme-light-btn', icon: LucideSun },
  { mode: 'dark', testId: 'theme-dark-btn', icon: LucideMoon },
  { mode: 'amoled', testId: 'theme-amoled-btn', icon: LucideSparkles },
  { mode: 'system', testId: 'theme-system-btn', icon: LucideMonitor },
] as const;

const DOCK_POSITION_ICONS: Record<DockPosition, DockPositionIcon> = {
  left: LucidePanelLeft,
  right: LucidePanelRight,
  top: LucidePanelTop,
  bottom: LucidePanelBottom,
};

@Component({
  selector: 'app-settings-preferences-section',
  standalone: true,
  imports: [LucideDynamicIcon, UiSelectComponent, SettingsShortcutsPanelComponent],
  templateUrl: './settings-preferences-section.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
})
export class SettingsPreferencesSectionComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly themeService = inject(ThemeService);
  protected readonly dockPositionService = inject(DockPositionService);
  protected readonly appPreferences = inject(AppPreferencesService);

  protected readonly Check = LucideCheck;
  protected readonly themePacks: readonly ThemePackDefinition[] = THEME_PACK_REGISTRY;
  protected readonly themeOptions = THEME_MODE_OPTIONS;
  protected readonly accentSwatches = ACCENT_SWATCH_OPTIONS;
  protected readonly activePackDefaultAccent = computed<AccentPalette>(
    () => getThemePackDefinition(this.themeService.themePack()).defaultAccent
  );
  protected readonly dockIcons = DOCK_POSITION_ICONS;
  protected readonly desktopDockPositions: readonly DockPosition[] = [
    'left',
    'right',
    'top',
    'bottom',
  ];
  protected readonly mobileDockPositions: readonly MobileDockPosition[] = ['bottom', 'top'];
  protected readonly reducedMotionOptions: readonly ReducedMotionPreference[] = [
    'system',
    'reduce',
  ];
  protected readonly contentWidthOptions: readonly ContentWidthPreference[] = [
    'standard',
    'wide',
    'fluid',
  ];
  protected readonly modalDrawerSideOptions: readonly ModalDrawerSidePreference[] = [
    'auto',
    'right',
    'left',
  ];
  protected readonly readingFamiliarModes: readonly FamiliarVisibilityMode[] = [
    'auto',
    'always',
    'hidden',
  ];

  protected readonly localeOptions = computed<readonly UiSelectOption[]>(() => [
    { value: 'es', label: this.i18n.t().settings.spanishOption },
    { value: 'en', label: this.i18n.t().settings.englishOption },
  ]);

  protected onLocaleChange(value: string): void {
    const nextLocale: SupportedLocale = value === 'en' ? 'en' : 'es';
    this.i18n.setLocale(nextLocale);
  }

  protected setTheme(theme: ThemeMode): void {
    this.themeService.setTheme(theme);
  }

  protected setThemePack(packId: ThemePackId): void {
    this.themeService.setThemePack(packId);
  }

  protected getThemePackCopy(packId: ThemePackId): {
    name: string;
    description: string;
    fontLabel: string;
  } {
    return this.i18n.t().settings.preferences.themePacks[packId];
  }

  protected getThemeLabel(mode: ThemeMode): string {
    const prefs = this.i18n.t().settings.preferences;
    const labels: Record<ThemeMode, string> = {
      light: prefs.themeLight,
      dark: prefs.themeDark,
      amoled: prefs.themeAmoled,
      system: prefs.themeSystem,
    };
    return labels[mode];
  }

  protected setAccent(accent: AccentPalette): void {
    this.themeService.setAccent(accent);
  }

  protected getAccentLabel(accent: AccentPalette): string {
    return this.i18n.t().settings.preferences.accents[accent];
  }

  protected toggleAdaptiveCoverTint(): void {
    this.appPreferences.updatePreferences({
      adaptiveCoverTint: !this.appPreferences.adaptiveCoverTint(),
    });
  }

  protected toggleKeyboardShortcuts(): void {
    this.appPreferences.updatePreferences({
      keyboardShortcutsEnabled: !this.appPreferences.keyboardShortcutsEnabled(),
    });
  }

  protected toggleDashboardQuoteRecall(): void {
    this.appPreferences.updatePreferences({
      showDashboardQuoteRecall: !this.appPreferences.showDashboardQuoteRecall(),
    });
  }

  protected toggleDashboardDiscoveryShelf(): void {
    this.appPreferences.updatePreferences({
      showDashboardDiscoveryShelf: !this.appPreferences.showDashboardDiscoveryShelf(),
    });
  }

  protected toggleShowTopHeader(): void {
    this.appPreferences.updatePreferences({
      showTopHeader: !this.appPreferences.showTopHeader(),
    });
  }

  protected setReadingFamiliarMode(mode: FamiliarVisibilityMode): void {
    this.appPreferences.updatePreferences({ readingFamiliarMode: mode });
  }

  protected getReadingFamiliarModeLabel(mode: FamiliarVisibilityMode): string {
    const prefs = this.i18n.t().settings.preferences;
    const labels: Record<FamiliarVisibilityMode, string> = {
      auto: prefs.readingFamiliarAuto,
      always: prefs.readingFamiliarAlways,
      hidden: prefs.readingFamiliarHidden,
    };
    return labels[mode];
  }

  protected setReducedMotion(mode: ReducedMotionPreference): void {
    this.appPreferences.updatePreferences({ reducedMotion: mode });
  }

  protected getReducedMotionLabel(mode: ReducedMotionPreference): string {
    const prefs = this.i18n.t().settings.preferences;
    return mode === 'reduce' ? prefs.reducedMotionReduce : prefs.reducedMotionSystem;
  }

  protected setContentWidth(width: ContentWidthPreference): void {
    this.appPreferences.updatePreferences({ contentWidth: width });
  }

  protected getContentWidthLabel(width: ContentWidthPreference): string {
    const prefs = this.i18n.t().settings.preferences;
    const labels: Record<ContentWidthPreference, string> = {
      standard: prefs.contentWidthStandard,
      wide: prefs.contentWidthWide,
      fluid: prefs.contentWidthFluid,
    };
    return labels[width];
  }

  protected setModalDrawerSide(side: ModalDrawerSidePreference): void {
    this.appPreferences.updatePreferences({ modalDrawerSide: side });
  }

  protected getModalDrawerSideLabel(side: ModalDrawerSidePreference): string {
    const prefs = this.i18n.t().settings.preferences;
    const labels: Record<ModalDrawerSidePreference, string> = {
      auto: prefs.modalDrawerSideAuto,
      right: prefs.modalDrawerSideRight,
      left: prefs.modalDrawerSideLeft,
    };
    return labels[side];
  }

  protected setDesktopDock(position: DockPosition): void {
    this.dockPositionService.setDesktopPosition(position);
  }

  protected setMobileDock(position: MobileDockPosition): void {
    this.dockPositionService.setMobilePosition(position);
  }

  protected getDockPositionLabel(position: DockPosition): string {
    const nav = this.i18n.t().nav;
    const labels: Record<DockPosition, string> = {
      left: nav.dockLeft,
      right: nav.dockRight,
      top: nav.dockTop,
      bottom: nav.dockBottom,
    };
    return labels[position];
  }
}
