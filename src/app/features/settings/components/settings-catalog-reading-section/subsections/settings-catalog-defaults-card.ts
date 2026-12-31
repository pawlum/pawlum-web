import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';
import {
  CATALOG_SORT_OPTIONS,
  CatalogSortOption,
  CatalogViewMode,
} from '@features/books/models/catalog-filter.model';
import { CatalogFilterService } from '@features/books/services/catalog-filter.service';

@Component({
  selector: 'app-settings-catalog-defaults-card',
  standalone: true,
  imports: [UiSelectComponent],
  templateUrl: './settings-catalog-defaults-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class SettingsCatalogDefaultsCardComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly catalogFilter = inject(CatalogFilterService);
  protected readonly sortOptions = CATALOG_SORT_OPTIONS;
  protected readonly viewModeOptions = computed<readonly UiSelectOption[]>(() => [
    { value: 'grid', label: this.i18n.t().settings.catalogReading.viewGrid },
    { value: 'detailed', label: this.i18n.t().settings.catalogReading.viewDetailed },
    { value: 'compact', label: this.i18n.t().settings.catalogReading.viewCompact },
  ]);

  protected readonly sortSelectOptions = computed<readonly UiSelectOption[]>(() =>
    this.sortOptions.map((opt) => ({ value: opt, label: this.getSortLabel(opt) }))
  );

  protected onViewModeChange(rawValue: string): void {
    const nextMode: CatalogViewMode =
      rawValue === 'detailed' || rawValue === 'compact' ? rawValue : 'grid';
    this.catalogFilter.setViewMode(nextMode);
  }

  protected onSortByChange(rawValue: string): void {
    const sortVal = rawValue as CatalogSortOption;
    if (CATALOG_SORT_OPTIONS.includes(sortVal)) {
      this.catalogFilter.setSortOption(sortVal);
    }
  }

  protected getSortLabel(option: CatalogSortOption): string {
    const labels = this.i18n.t().catalog.sortOptions;
    const map: Record<CatalogSortOption, string> = {
      recent: labels.recent,
      'title-asc': labels.titleAsc,
      'title-desc': labels.titleDesc,
      'author-asc': labels.authorAsc,
      'rating-desc': labels.ratingDesc,
      'progress-desc': labels.progressDesc,
      'pages-desc': labels.pagesDesc,
    };
    return map[option];
  }

  protected toggleShowCardQuickActions(): void {
    this.appPreferences.updatePreferences({
      showCardQuickActions: !this.appPreferences.showCardQuickActions(),
    });
  }

  protected toggleShowCardProgressBar(): void {
    this.appPreferences.updatePreferences({
      showCardProgressBar: !this.appPreferences.showCardProgressBar(),
    });
  }
}
