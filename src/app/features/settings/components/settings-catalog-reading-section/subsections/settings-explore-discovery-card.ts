import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { ExploreLanguageScope, ExploreRefreshFrequency } from '@core/models/app-preferences.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { UiStateService } from '@core/services/ui-state.service';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';
import { ExploreDiscoveryService } from '@features/explore/services/explore-discovery.service';
import { LocalHeuristicRecommendationsProvider } from '@features/explore/services/local-recommendations.provider';

@Component({
  selector: 'app-settings-explore-discovery-card',
  standalone: true,
  imports: [UiSelectComponent],
  templateUrl: './settings-explore-discovery-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class SettingsExploreDiscoveryCardComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly appPreferences = inject(AppPreferencesService);
  private readonly exploreDiscovery = inject(ExploreDiscoveryService);
  private readonly localRecommendations = inject(LocalHeuristicRecommendationsProvider);
  private readonly uiState = inject(UiStateService);

  protected readonly exploreRefreshOptions = computed<readonly UiSelectOption[]>(() => {
    const copy = this.i18n.t().settings.catalogReading;
    return [
      { value: 'daily', label: copy.exploreRefreshDaily },
      { value: 'weekly', label: copy.exploreRefreshWeekly },
      { value: 'manual', label: copy.exploreRefreshManual },
      { value: 'off', label: copy.exploreRefreshOff },
    ];
  });

  protected readonly exploreLanguageOptions = computed<readonly UiSelectOption[]>(() => {
    const copy = this.i18n.t().settings.catalogReading;
    return [
      { value: 'app', label: copy.exploreLanguageApp },
      { value: 'es', label: copy.exploreLanguageEs },
      { value: 'en', label: copy.exploreLanguageEn },
      { value: 'global', label: copy.exploreLanguageGlobal },
    ];
  });

  protected onExploreRefreshChange(rawValue: string): void {
    const value: ExploreRefreshFrequency =
      rawValue === 'weekly' || rawValue === 'manual' || rawValue === 'off' ? rawValue : 'daily';
    this.appPreferences.updatePreferences({ exploreRefreshFrequency: value });
  }

  protected onExploreLanguageScopeChange(rawValue: string): void {
    const value: ExploreLanguageScope =
      rawValue === 'es' || rawValue === 'en' || rawValue === 'global' ? rawValue : 'app';
    this.appPreferences.updatePreferences({ exploreLanguageScope: value });
  }

  protected toggleExploreRecommendations(): void {
    this.appPreferences.updatePreferences({
      exploreRecommendationsEnabled: !this.appPreferences.exploreRecommendationsEnabled(),
    });
  }

  protected async clearExploreCache(): Promise<void> {
    await this.exploreDiscovery.clearExploreCache();
    this.localRecommendations.clearSessionCache();
    this.uiState.showToast(this.i18n.t().settings.catalogReading.exploreCacheClearedToast);
  }
}
