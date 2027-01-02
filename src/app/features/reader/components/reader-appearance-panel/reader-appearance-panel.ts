import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import {
  LucideAlignJustify,
  LucideAlignLeft,
  LucideCheck,
  LucideClock,
  LucideColumns2,
  LucideDynamicIcon,
  LucideMinus,
  LucidePlus,
  LucideRotateCcw,
  LucideScrollText,
  LucideBookOpen,
  LucideX,
} from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import {
  EbookReaderFontFamily,
  EbookReaderLayout,
  EbookReaderTextAlign,
  EbookReaderTheme,
} from '../../../../core/models/app-preferences.model';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { PdfZoomMode, ReaderColumnSpread } from '../../models/reader.model';
import {
  formatFontSizePercent,
  READER_FONT_SIZE_BOUNDS,
  READER_LINE_HEIGHT_BOUNDS,
  READER_MARGIN_PRESETS,
  ReaderMarginPreset,
  resolveMarginPreset,
} from '../../utils/reader-stylesheet.utils';

interface ThemeOption {
  readonly id: EbookReaderTheme;
  readonly swatchBg: string;
  readonly swatchFg: string;
  readonly isAuto?: boolean;
}

@Component({
  selector: 'app-reader-appearance-panel',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './reader-appearance-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      :host-context(html[data-reduced-motion='reduce']) .reader-appearance-sheet {
        transition: none !important;
        transform: none !important;
      }
      @media (prefers-reduced-motion: reduce) {
        .reader-appearance-sheet {
          transition: none !important;
        }
      }
    `,
  ],
})
export class ReaderAppearancePanelComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly appPreferences = inject(AppPreferencesService);

  readonly isOpen = input<boolean>(false);
  readonly maxColumnCount = input<ReaderColumnSpread>(2);
  readonly isFixedLayout = input<boolean>(false);
  readonly isPdfMode = input<boolean>(false);
  readonly pdfZoomMode = input<PdfZoomMode>('fit-width');
  readonly pdfZoomScale = input<number>(1);

  readonly closeRequested = output<void>();
  readonly maxColumnCountChange = output<ReaderColumnSpread>();
  readonly speedTestRequested = output<void>();
  readonly pdfZoomModeChange = output<PdfZoomMode>();
  readonly pdfZoomStep = output<number>();
  readonly pdfZoomReset = output<void>();

  protected readonly X = LucideX;
  protected readonly Check = LucideCheck;
  protected readonly Clock = LucideClock;
  protected readonly Minus = LucideMinus;
  protected readonly Plus = LucidePlus;
  protected readonly RotateCcw = LucideRotateCcw;
  protected readonly AlignLeft = LucideAlignLeft;
  protected readonly AlignJustify = LucideAlignJustify;
  protected readonly BookOpen = LucideBookOpen;
  protected readonly ScrollText = LucideScrollText;
  protected readonly Columns2 = LucideColumns2;

  protected readonly fontSizeBounds = READER_FONT_SIZE_BOUNDS;
  protected readonly lineHeightBounds = READER_LINE_HEIGHT_BOUNDS;

  protected readonly themeOptions: readonly ThemeOption[] = [
    {
      id: 'auto',
      swatchBg: 'linear-gradient(135deg, #fcfaf5 50%, #18181b 50%)',
      swatchFg: '#1f1d1a',
      isAuto: true,
    },
    { id: 'paper', swatchBg: '#fcfaf5', swatchFg: '#1f1d1a' },
    { id: 'sepia', swatchBg: '#f4ecd8', swatchFg: '#3b2f21' },
    { id: 'night', swatchBg: '#18181b', swatchFg: '#e4e4e7' },
    { id: 'midnight', swatchBg: '#000000', swatchFg: '#d4d4d8' },
  ];

  protected readonly fontOptions: readonly EbookReaderFontFamily[] = [
    'serif',
    'sans',
    'mono',
    'dyslexic',
  ];

  protected readonly marginPresets: readonly ReaderMarginPreset[] = ['compact', 'balanced', 'wide'];

  protected readonly prefs = this.appPreferences.readerPreferences;
  protected readonly fontSizePercent = computed(() =>
    formatFontSizePercent(this.prefs().fontSizePx)
  );
  protected readonly activeMarginPreset = computed(() =>
    resolveMarginPreset(this.prefs().marginPx)
  );
  protected readonly lineHeightFormatted = computed(() => this.prefs().lineHeight.toFixed(1));
  protected readonly pdfZoomPercent = computed(() =>
    Math.round(Math.max(0.25, Math.min(4, this.pdfZoomScale())) * 100)
  );

  protected selectTheme(theme: EbookReaderTheme): void {
    this.appPreferences.updateReaderPreferences({ theme });
  }

  protected selectLayout(layout: EbookReaderLayout): void {
    this.appPreferences.updateReaderPreferences({ layout });
  }

  protected toggleColumns(cols: ReaderColumnSpread): void {
    this.maxColumnCountChange.emit(cols);
  }

  protected selectFontFamily(fontFamily: EbookReaderFontFamily): void {
    this.appPreferences.updateReaderPreferences({ fontFamily });
  }

  protected stepFontSize(delta: number): void {
    const next = Math.min(
      READER_FONT_SIZE_BOUNDS.max,
      Math.max(READER_FONT_SIZE_BOUNDS.min, this.prefs().fontSizePx + delta)
    );
    this.appPreferences.updateReaderPreferences({ fontSizePx: next });
  }

  protected onFontSizeInput(event: Event): void {
    const value = Number((event.target as HTMLInputElement | null)?.value);
    if (Number.isFinite(value)) {
      this.appPreferences.updateReaderPreferences({ fontSizePx: value });
    }
  }

  protected stepLineHeight(delta: number): void {
    const next = Math.round((this.prefs().lineHeight + delta) * 10) / 10;
    const clamped = Math.min(
      READER_LINE_HEIGHT_BOUNDS.max,
      Math.max(READER_LINE_HEIGHT_BOUNDS.min, next)
    );
    this.appPreferences.updateReaderPreferences({ lineHeight: clamped });
  }

  protected onLineHeightInput(event: Event): void {
    const value = Number((event.target as HTMLInputElement | null)?.value);
    if (Number.isFinite(value)) {
      this.appPreferences.updateReaderPreferences({ lineHeight: value });
    }
  }

  protected selectMarginPreset(preset: ReaderMarginPreset): void {
    this.appPreferences.updateReaderPreferences({
      marginPx: READER_MARGIN_PRESETS[preset],
    });
  }

  protected selectTextAlign(textAlign: EbookReaderTextAlign): void {
    this.appPreferences.updateReaderPreferences({ textAlign });
  }

  protected toggleAutoHideHud(): void {
    const current = this.prefs().autoHideHud;
    this.appPreferences.updateReaderPreferences({ autoHideHud: !current });
  }

  protected resetDefaults(): void {
    this.appPreferences.resetReaderPreferences();
  }

  protected getThemeLabel(theme: EbookReaderTheme): string {
    const copy = this.i18n.t().reader;
    const map: Record<EbookReaderTheme, string> = {
      auto: copy.themeAuto,
      paper: copy.themePaper,
      sepia: copy.themeSepia,
      night: copy.themeNight,
      midnight: copy.themeMidnight,
    };
    return map[theme];
  }

  protected getFontLabel(font: EbookReaderFontFamily): string {
    const copy = this.i18n.t().reader;
    const map: Record<EbookReaderFontFamily, string> = {
      serif: copy.fontSerif,
      sans: copy.fontSans,
      mono: copy.fontMono,
      dyslexic: copy.fontDyslexic,
    };
    return map[font];
  }

  protected getMarginLabel(preset: ReaderMarginPreset): string {
    const copy = this.i18n.t().reader;
    const map: Record<ReaderMarginPreset, string> = {
      compact: copy.marginCompact,
      balanced: copy.marginBalanced,
      wide: copy.marginWide,
    };
    return map[preset];
  }
}
