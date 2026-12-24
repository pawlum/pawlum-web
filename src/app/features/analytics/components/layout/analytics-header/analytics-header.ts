import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import {
  LucideCheck,
  LucideClock,
  LucideDynamicIcon,
  LucideLayoutGrid,
  LucideRotateCcw,
  LucideSlidersHorizontal,
  LucideSparkles,
} from '../../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { AnalyticsPeriodMode } from '../../../models/analytics.model';
import { AnalyticsService } from '../../../services/analytics.service';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';

@Component({
  selector: 'app-analytics-header',
  standalone: true,
  imports: [LucideDynamicIcon, UiSelectComponent],
  templateUrl: './analytics-header.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full',
  },
})
export class AnalyticsHeaderComponent {
  private readonly analyticsService = inject(AnalyticsService);
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly i18n = inject(I18nService);

  protected readonly SlidersHorizontal = LucideSlidersHorizontal;
  protected readonly Check = LucideCheck;
  protected readonly RotateCcw = LucideRotateCcw;
  protected readonly Sparkles = LucideSparkles;
  protected readonly Clock = LucideClock;
  protected readonly LayoutGrid = LucideLayoutGrid;

  readonly editMode = input<boolean>(false);
  readonly showExportCard = input<boolean>(false);
  readonly showSessionHistory = input<boolean>(false);

  readonly editModeToggle = output<void>();
  readonly openPresets = output<void>();
  readonly exportCard = output<void>();
  readonly sessionHistory = output<void>();

  protected readonly periodMode = this.analyticsService.periodMode;
  protected readonly selectedYear = this.analyticsService.selectedYear;
  protected readonly availableYears = this.analyticsService.availableYears;
  protected readonly currentReferenceYear = computed(() =>
    this.analyticsService.referenceDate().getFullYear()
  );

  protected readonly activePreset = computed(() => this.appPreferences.analyticsLayout().preset);

  protected readonly activePresetLabel = computed(() => {
    const labels = this.i18n.t().stats.layout.presets;
    switch (this.activePreset()) {
      case 'editorial':
        return labels.editorial;
      case 'minimalist':
        return labels.minimalist;
      case 'habits-focus':
        return labels.habitsFocus;
      case 'collector':
        return labels.collector;
      case 'deep-data':
        return labels.deepData;
      case 'custom':
      default:
        return labels.custom;
    }
  });

  protected readonly yearSelectOptions = computed<readonly UiSelectOption[]>(() =>
    this.availableYears().map((year) => ({
      value: String(year),
      label: String(year),
    }))
  );

  protected setPeriodMode(mode: AnalyticsPeriodMode): void {
    this.analyticsService.setPeriodMode(mode);
  }

  protected onYearSelectChange(value: string): void {
    const year = Number(value);
    if (Number.isFinite(year)) {
      this.analyticsService.selectYear(year);
    }
  }

  protected resetLayout(): void {
    this.appPreferences.resetAnalyticsLayout();
  }
}
