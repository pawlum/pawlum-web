import { SettingsConfirmationsCardComponent } from './subsections/settings-confirmations-card';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideArrowUpRight,
  LucideDynamicIcon,
  LucideRotateCcw,
} from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import {
  ANALYTICS_BUILTIN_PRESETS,
  AnalyticsBuiltinPresetId,
} from '../../../../core/models/analytics-layout.model';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { UiStateService } from '../../../../core/services/ui-state.service';
import { ReadingStatsService } from '@domain/books/services/reading-stats.service';
import {
  isValidBooksGoal,
  isValidPagesGoal,
  parseGoalInteger,
} from '@shared/components/annual-goal-editor-modal/annual-goal-editor-modal';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';
import { SettingsReadingDefaultsCardComponent } from './subsections/settings-reading-defaults-card';
import { SettingsCatalogDefaultsCardComponent } from './subsections/settings-catalog-defaults-card';
import { SettingsEbookReaderCardComponent } from './subsections/settings-ebook-reader-card';
import { SettingsExploreDiscoveryCardComponent } from './subsections/settings-explore-discovery-card';
import { SettingsAudiobookSectionComponent } from '../settings-audiobook-section/settings-audiobook-section';

@Component({
  selector: 'app-settings-catalog-reading-section',
  standalone: true,
  imports: [
    LucideDynamicIcon,
    RouterLink,
    SettingsAudiobookSectionComponent,
    SettingsExploreDiscoveryCardComponent,
    SettingsEbookReaderCardComponent,
    SettingsCatalogDefaultsCardComponent,
    SettingsReadingDefaultsCardComponent,
    SettingsConfirmationsCardComponent,
    UiSelectComponent,
  ],
  templateUrl: './settings-catalog-reading-section.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex flex-col gap-[var(--space-section-gap)]',
  },
})
export class SettingsCatalogReadingSectionComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly readingStats = inject(ReadingStatsService);
  private readonly uiState = inject(UiStateService);

  protected readonly reducedMotion = this.appPreferences.reducedMotion;

  protected readonly ArrowUpRight = LucideArrowUpRight;
  protected readonly RotateCcw = LucideRotateCcw;

  protected readonly analyticsPresets = ANALYTICS_BUILTIN_PRESETS;
  protected readonly booksGoalRaw = signal<string>(String(this.readingStats.goals().targetBooks));
  protected readonly pagesGoalRaw = signal<string>(String(this.readingStats.goals().targetPages));

  protected readonly parsedBooksGoal = computed<number | null>(() =>
    parseGoalInteger(this.booksGoalRaw())
  );
  protected readonly parsedPagesGoal = computed<number | null>(() =>
    parseGoalInteger(this.pagesGoalRaw())
  );
  protected readonly isBooksGoalValid = computed<boolean>(() =>
    isValidBooksGoal(this.parsedBooksGoal())
  );
  protected readonly isPagesGoalValid = computed<boolean>(() =>
    isValidPagesGoal(this.parsedPagesGoal())
  );
  protected readonly areGoalInputsValid = computed<boolean>(
    () => this.isBooksGoalValid() && this.isPagesGoalValid()
  );
  protected readonly hasGoalChanges = computed<boolean>(() => {
    const current = this.readingStats.goals();
    return (
      this.parsedBooksGoal() !== current.targetBooks ||
      this.parsedPagesGoal() !== current.targetPages
    );
  });

  constructor() {
    effect(() => {
      const current = this.readingStats.goals();
      this.booksGoalRaw.set(String(current.targetBooks));
      this.pagesGoalRaw.set(String(current.targetPages));
    });
  }

  protected readonly analyticsPresetOptions = computed<readonly UiSelectOption[]>(() => {
    const opts: UiSelectOption[] = [];
    if (this.appPreferences.analyticsLayout().preset === 'custom') {
      opts.push({
        value: 'custom',
        label: this.i18n.t().settings.catalogReading.analyticsPresetCustom,
        disabled: true,
      });
    }
    for (const preset of this.analyticsPresets) {
      opts.push({ value: preset, label: this.getAnalyticsPresetLabel(preset) });
    }
    return opts;
  });

  protected onAnalyticsPresetChange(rawValue: string): void {
    if ((ANALYTICS_BUILTIN_PRESETS as readonly string[]).includes(rawValue)) {
      this.appPreferences.applyAnalyticsPreset(rawValue as AnalyticsBuiltinPresetId);
    }
  }

  protected getAnalyticsPresetLabel(preset: AnalyticsBuiltinPresetId): string {
    const copy = this.i18n.t().settings.catalogReading;
    const map: Record<AnalyticsBuiltinPresetId, string> = {
      editorial: copy.analyticsPresetEditorial,
      minimalist: copy.analyticsPresetMinimalist,
      'habits-focus': copy.analyticsPresetHabitsFocus,
      collector: copy.analyticsPresetCollector,
      'deep-data': copy.analyticsPresetDeepData,
    };
    return map[preset];
  }

  protected resetAnalyticsLayout(): void {
    this.appPreferences.resetAnalyticsLayout();
  }

  protected onBooksGoalInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.booksGoalRaw.set(target.value);
  }

  protected onPagesGoalInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.pagesGoalRaw.set(target.value);
  }

  protected saveAnnualGoals(): void {
    const booksVal = this.parsedBooksGoal();
    const pagesVal = this.parsedPagesGoal();
    if (
      booksVal === null ||
      pagesVal === null ||
      !this.areGoalInputsValid() ||
      !this.hasGoalChanges()
    ) {
      return;
    }

    const current = this.readingStats.goals();
    const saved = this.readingStats.saveGoals({
      year: current.year,
      targetBooks: booksVal,
      targetPages: pagesVal,
    });
    if (saved) {
      this.uiState.showToast(this.i18n.t().settings.catalogReading.annualGoalsSavedToast);
    }
  }
}
