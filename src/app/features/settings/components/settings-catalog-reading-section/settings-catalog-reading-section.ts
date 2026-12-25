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
  LucideCheck,
  LucideClock,
  LucideDynamicIcon,
  LucideRotateCcw,
} from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import {
  ANALYTICS_BUILTIN_PRESETS,
  AnalyticsBuiltinPresetId,
} from '../../../../core/models/analytics-layout.model';
import {
  DefaultBookFormat,
  DefaultBookStatus,
  DEFAULT_READING_SPEED_WPM,
  EbookMetadataMergePolicy,
  EbookReaderFontFamily,
  EbookReaderLayout,
  EbookReaderTextAlign,
  EbookReaderTheme,
  ExploreLanguageScope,
  ExploreRefreshFrequency,
  MAX_READING_SPEED_WPM,
  MIN_READING_SPEED_WPM,
  RatingReminderInterval,
} from '../../../../core/models/app-preferences.model';
import {
  CONFIRM_SUPPRESSION_KEYS,
  ConfirmSuppressionKey,
} from '../../../../core/models/confirm-dialog.model';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { ConfirmDialogService } from '../../../../core/services/confirm-dialog.service';
import { UiStateService } from '../../../../core/services/ui-state.service';
import { ExploreDiscoveryService } from '../../../explore/services/explore-discovery.service';
import { LocalHeuristicRecommendationsProvider } from '../../../explore/services/local-recommendations.provider';
import { SUPPORTED_PURCHASE_CURRENCIES } from '@domain/books/models/book.model';
import { ReadingStatsService } from '@domain/books/services/reading-stats.service';
import {
  isValidBooksGoal,
  isValidPagesGoal,
  parseGoalInteger,
} from '@shared/components/annual-goal-editor-modal/annual-goal-editor-modal';
import {
  CATALOG_SORT_OPTIONS,
  CatalogSortOption,
  CatalogViewMode,
} from '../../../books/models/catalog-filter.model';
import { CatalogFilterService } from '../../../books/services/catalog-filter.service';
import { ReadingSpeedTestModalComponent } from '@shared/components/reading-speed-test-modal/reading-speed-test-modal';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';
import { SettingsAudiobookSectionComponent } from '../settings-audiobook-section/settings-audiobook-section';

@Component({
  selector: 'app-settings-catalog-reading-section',
  standalone: true,
  imports: [
    LucideDynamicIcon,
    ReadingSpeedTestModalComponent,
    RouterLink,
    SettingsAudiobookSectionComponent,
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
  protected readonly catalogFilter = inject(CatalogFilterService);
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly confirmDialogService = inject(ConfirmDialogService);
  protected readonly readingStats = inject(ReadingStatsService);
  private readonly exploreDiscovery = inject(ExploreDiscoveryService);
  private readonly localRecommendations = inject(LocalHeuristicRecommendationsProvider);
  private readonly uiState = inject(UiStateService);

  protected readonly reducedMotion = this.appPreferences.reducedMotion;

  protected readonly ArrowUpRight = LucideArrowUpRight;
  protected readonly Check = LucideCheck;
  protected readonly Clock = LucideClock;
  protected readonly RotateCcw = LucideRotateCcw;

  protected readonly defaultReadingSpeedWpm = DEFAULT_READING_SPEED_WPM;
  protected readonly minReadingSpeedWpm = MIN_READING_SPEED_WPM;
  protected readonly maxReadingSpeedWpm = MAX_READING_SPEED_WPM;
  protected readonly isSpeedTestOpen = signal<boolean>(false);
  protected readonly hasOpenedSpeedTest = signal<boolean>(false);

  protected readonly analyticsPresets = ANALYTICS_BUILTIN_PRESETS;
  protected readonly sortOptions = CATALOG_SORT_OPTIONS;
  protected readonly formatOptions: readonly DefaultBookFormat[] = [
    'physical',
    'ebook',
    'audiobook',
  ];
  protected readonly statusOptions: readonly DefaultBookStatus[] = ['pending', 'reading'];
  protected readonly purchaseCurrencies = SUPPORTED_PURCHASE_CURRENCIES;
  protected readonly confirmationKeys = CONFIRM_SUPPRESSION_KEYS;
  protected readonly ebookMergePolicies: readonly EbookMetadataMergePolicy[] = [
    'ask',
    'fill-empty',
    'never',
  ];
  protected readonly readerThemes: readonly EbookReaderTheme[] = [
    'auto',
    'paper',
    'sepia',
    'night',
    'midnight',
  ];
  protected readonly readerLayouts: readonly EbookReaderLayout[] = ['paginated', 'scrolled'];
  protected readonly readerFontFamilies: readonly EbookReaderFontFamily[] = [
    'serif',
    'sans',
    'mono',
    'dyslexic',
  ];
  protected readonly readerAlignments: readonly EbookReaderTextAlign[] = ['left', 'justify'];

  protected readonly hasSuppressedConfirms = computed(
    () => this.confirmDialogService.suppressedKeys().length > 0
  );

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

  protected readonly viewModeOptions = computed<readonly UiSelectOption[]>(() => [
    { value: 'grid', label: this.i18n.t().settings.catalogReading.viewGrid },
    { value: 'detailed', label: this.i18n.t().settings.catalogReading.viewDetailed },
    { value: 'compact', label: this.i18n.t().settings.catalogReading.viewCompact },
  ]);

  protected readonly sortSelectOptions = computed<readonly UiSelectOption[]>(() =>
    this.sortOptions.map((opt) => ({ value: opt, label: this.getSortLabel(opt) }))
  );

  protected readonly formatSelectOptions = computed<readonly UiSelectOption[]>(() =>
    this.formatOptions.map((format) => ({ value: format, label: this.getFormatLabel(format) }))
  );

  protected readonly statusSelectOptions = computed<readonly UiSelectOption[]>(() =>
    this.statusOptions.map((status) => ({ value: status, label: this.i18n.t().status[status] }))
  );

  protected readonly ratingReminderOptions = computed<readonly UiSelectOption[]>(() => {
    const copy = this.i18n.t().settings.catalogReading;
    return [
      { value: 'off', label: copy.ratingReminderOff },
      { value: '1d', label: copy.ratingReminder1d },
      { value: '3d', label: copy.ratingReminder3d },
      { value: '7d', label: copy.ratingReminder7d },
    ];
  });

  protected readonly purchaseCurrencyOptions = computed<readonly UiSelectOption[]>(() =>
    this.purchaseCurrencies.map((code) => ({ value: code, label: code }))
  );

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

  protected readonly ebookMergePolicyOptions = computed<readonly UiSelectOption[]>(() =>
    this.ebookMergePolicies.map((policy) => ({
      value: policy,
      label: this.getEbookMergePolicyLabel(policy),
    }))
  );

  protected readonly readerThemeOptions = computed<readonly UiSelectOption[]>(() =>
    this.readerThemes.map((theme) => ({ value: theme, label: this.getReaderThemeLabel(theme) }))
  );

  protected readonly readerLayoutOptions = computed<readonly UiSelectOption[]>(() =>
    this.readerLayouts.map((layout) => ({
      value: layout,
      label: this.getReaderLayoutLabel(layout),
    }))
  );

  protected readonly readerFontFamilyOptions = computed<readonly UiSelectOption[]>(() =>
    this.readerFontFamilies.map((fontFamily) => ({
      value: fontFamily,
      label: this.getReaderFontFamilyLabel(fontFamily),
    }))
  );

  protected readonly readerAlignOptions = computed<readonly UiSelectOption[]>(() =>
    this.readerAlignments.map((align) => ({
      value: align,
      label: this.getReaderAlignLabel(align),
    }))
  );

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

  protected onDefaultFormatChange(rawValue: string): void {
    const nextFormat: DefaultBookFormat =
      rawValue === 'ebook' || rawValue === 'audiobook' ? rawValue : 'physical';
    this.appPreferences.updatePreferences({ defaultBookFormat: nextFormat });
  }

  protected getFormatLabel(format: DefaultBookFormat): string {
    return this.i18n.t().bookForm.formats[format];
  }

  protected onDefaultStatusChange(rawValue: string): void {
    const nextStatus: DefaultBookStatus = rawValue === 'reading' ? 'reading' : 'pending';
    this.appPreferences.updatePreferences({ defaultBookStatus: nextStatus });
  }

  protected onRatingReminderIntervalChange(rawValue: string): void {
    const nextInterval: RatingReminderInterval =
      rawValue === 'off' || rawValue === '3d' || rawValue === '7d' ? rawValue : '1d';
    this.appPreferences.setRatingReminderInterval(nextInterval);
  }

  protected onDefaultPurchaseCurrencyChange(rawValue: string): void {
    const normalized = rawValue.trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(normalized)) {
      this.appPreferences.updatePreferences({ defaultPurchaseCurrency: normalized });
    }
  }

  protected toggleTrackReadingTime(): void {
    this.appPreferences.updatePreferences({
      trackReadingTime: !this.appPreferences.trackReadingTime(),
    });
  }

  protected onReadingSpeedInput(event: Event): void {
    const rawValue = Number((event.target as HTMLInputElement | null)?.value);
    if (Number.isFinite(rawValue)) {
      this.appPreferences.setReadingSpeedWpm(rawValue);
    }
  }

  protected resetReadingSpeed(): void {
    this.appPreferences.resetReadingSpeedWpm();
    this.uiState.showToast(this.i18n.t().settings.catalogReading.readingSpeedSavedToast);
  }

  protected openSpeedTest(): void {
    this.hasOpenedSpeedTest.set(true);
    this.isSpeedTestOpen.set(true);
  }

  protected closeSpeedTest(): void {
    this.isSpeedTestOpen.set(false);
  }

  protected isConfirmationEnabled(key: ConfirmSuppressionKey): boolean {
    return !this.confirmDialogService.isSuppressed(key);
  }

  protected toggleConfirmationPrompt(key: ConfirmSuppressionKey): void {
    const currentlySuppressed = this.confirmDialogService.isSuppressed(key);
    this.confirmDialogService.setSuppressed(key, !currentlySuppressed);
  }

  protected getConfirmationLabel(key: ConfirmSuppressionKey): string {
    const copy = this.i18n.t().settings.catalogReading;
    const map: Record<ConfirmSuppressionKey, string> = {
      deleteReadingLog: copy.confirmDeleteReadingLogLabel,
      unlinkSagaBook: copy.confirmUnlinkSagaBookLabel,
      manualAntiqueYear: copy.confirmManualAntiqueYearLabel,
    };
    return map[key];
  }

  protected resetSuppressedConfirms(): void {
    this.confirmDialogService.resetSuppressed();
  }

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

  protected onEbookMergePolicyChange(rawValue: string): void {
    if (rawValue === 'ask' || rawValue === 'fill-empty' || rawValue === 'never') {
      this.appPreferences.updatePreferences({ ebookMetadataMergePolicy: rawValue });
    }
  }

  protected getEbookMergePolicyLabel(policy: EbookMetadataMergePolicy): string {
    const copy = this.i18n.t().settings.catalogReading;
    const map: Record<EbookMetadataMergePolicy, string> = {
      ask: copy.ebookMergePolicyAsk,
      'fill-empty': copy.ebookMergePolicyFillEmpty,
      never: copy.ebookMergePolicyNever,
    };
    return map[policy];
  }

  protected togglePreservePhysicalPages(): void {
    this.appPreferences.updatePreferences({
      ebookPreservePhysicalPages: !this.appPreferences.ebookPreservePhysicalPages(),
    });
  }

  protected toggleAutoLogSessions(): void {
    this.appPreferences.updatePreferences({
      ebookAutoLogSessions: !this.appPreferences.ebookAutoLogSessions(),
    });
  }

  protected onReaderThemeChange(rawValue: string): void {
    if (
      rawValue === 'auto' ||
      rawValue === 'paper' ||
      rawValue === 'sepia' ||
      rawValue === 'night' ||
      rawValue === 'midnight'
    ) {
      this.appPreferences.updateReaderPreferences({ theme: rawValue });
    }
  }

  protected getReaderThemeLabel(theme: EbookReaderTheme): string {
    const copy = this.i18n.t().settings.catalogReading;
    const map: Record<EbookReaderTheme, string> = {
      auto: copy.readerThemeAuto,
      paper: copy.readerThemePaper,
      sepia: copy.readerThemeSepia,
      night: copy.readerThemeNight,
      midnight: copy.readerThemeMidnight,
    };
    return map[theme];
  }

  protected onReaderLayoutChange(rawValue: string): void {
    if (rawValue === 'paginated' || rawValue === 'scrolled') {
      this.appPreferences.updateReaderPreferences({ layout: rawValue });
    }
  }

  protected getReaderLayoutLabel(layout: EbookReaderLayout): string {
    const copy = this.i18n.t().settings.catalogReading;
    return layout === 'paginated' ? copy.readerLayoutPaginated : copy.readerLayoutScrolled;
  }

  protected onReaderFontFamilyChange(rawValue: string): void {
    if (
      rawValue === 'serif' ||
      rawValue === 'sans' ||
      rawValue === 'mono' ||
      rawValue === 'dyslexic'
    ) {
      this.appPreferences.updateReaderPreferences({ fontFamily: rawValue });
    }
  }

  protected getReaderFontFamilyLabel(fontFamily: EbookReaderFontFamily): string {
    const copy = this.i18n.t().settings.catalogReading;
    const map: Record<EbookReaderFontFamily, string> = {
      serif: copy.readerFontSerif,
      sans: copy.readerFontSans,
      mono: copy.readerFontMono,
      dyslexic: copy.readerFontDyslexic,
    };
    return map[fontFamily];
  }

  protected onReaderFontSizeInput(event: Event): void {
    const rawValue = Number((event.target as HTMLInputElement | null)?.value);
    if (Number.isFinite(rawValue)) {
      this.appPreferences.updateReaderPreferences({ fontSizePx: rawValue });
    }
  }

  protected onReaderLineHeightInput(event: Event): void {
    const rawValue = Number((event.target as HTMLInputElement | null)?.value);
    if (Number.isFinite(rawValue)) {
      this.appPreferences.updateReaderPreferences({ lineHeight: rawValue });
    }
  }

  protected onReaderMarginInput(event: Event): void {
    const rawValue = Number((event.target as HTMLInputElement | null)?.value);
    if (Number.isFinite(rawValue)) {
      this.appPreferences.updateReaderPreferences({ marginPx: rawValue });
    }
  }

  protected onReaderAlignChange(rawValue: string): void {
    if (rawValue === 'left' || rawValue === 'justify') {
      this.appPreferences.updateReaderPreferences({ textAlign: rawValue });
    }
  }

  protected getReaderAlignLabel(align: EbookReaderTextAlign): string {
    const copy = this.i18n.t().settings.catalogReading;
    return align === 'left' ? copy.readerAlignLeft : copy.readerAlignJustify;
  }

  protected toggleReaderAutoHideHud(): void {
    const current = this.appPreferences.readerPreferences().autoHideHud;
    this.appPreferences.updateReaderPreferences({ autoHideHud: !current });
  }

  protected resetReaderPreferences(): void {
    this.appPreferences.resetReaderPreferences();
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
