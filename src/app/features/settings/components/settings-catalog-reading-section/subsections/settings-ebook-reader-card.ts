import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LucideDynamicIcon, LucideRotateCcw } from '@core/icons/lucide-icons';
import { I18nService } from '@core/i18n/i18n.service';
import {
  EbookMetadataMergePolicy,
  EbookReaderFontFamily,
  EbookReaderLayout,
  EbookReaderTextAlign,
  EbookReaderTheme,
} from '@core/models/app-preferences.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';

@Component({
  selector: 'app-settings-ebook-reader-card',
  standalone: true,
  imports: [LucideDynamicIcon, UiSelectComponent],
  templateUrl: './settings-ebook-reader-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class SettingsEbookReaderCardComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly RotateCcw = LucideRotateCcw;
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
}
