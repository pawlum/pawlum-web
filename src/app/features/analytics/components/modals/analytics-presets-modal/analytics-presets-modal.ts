import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  output,
  viewChild,
} from '@angular/core';
import {
  LucideBarChart2,
  LucideCheck,
  LucideDynamicIcon,
  LucideFlame,
  LucideIconData,
  LucideLayoutGrid,
  LucideLibrary,
  LucideMinimize2,
  LucideX,
} from '../../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import {
  ANALYTICS_BUILTIN_PRESETS,
  AnalyticsBuiltinPresetId,
  getAnalyticsLayoutPreset,
} from '../../../../../core/models/analytics-layout.model';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import { createSheetCloseController } from '../../../../../core/utils/sheet-close.utils';

interface PresetsModalCopy {
  title: string;
  subtitle: string;
  closeLabel: string;
  activeBadge: string;
  customNotice: string;
  widgetsSuffix: string;
  descriptions: Record<AnalyticsBuiltinPresetId, string>;
}

const MODAL_COPY: Record<'es' | 'en', PresetsModalCopy> = {
  es: {
    title: 'Plantillas del panel',
    subtitle: 'Elige una distribución predefinida para tus estadísticas.',
    closeLabel: 'Cerrar selector de plantillas',
    activeBadge: 'Activa',
    customNotice: 'Tu panel actual tiene una configuración personalizada.',
    widgetsSuffix: 'widgets',
    descriptions: {
      editorial: 'Vista equilibrada con todos los gráficos, hábitos y récords.',
      minimalist: 'Solo los esenciales: resumen KPI, mapa, velocidad y objetivo.',
      'habits-focus': 'Prioriza racha, mapa diario, velocidad, metas y récords personales.',
      collector: 'Enfoque en composición, gasto, sagas, pendientes y tus favoritos.',
      'deep-data': 'Prioriza géneros, extensión, épocas y composición del catálogo.',
    },
  },
  en: {
    title: 'Dashboard templates',
    subtitle: 'Choose a preset layout for your statistics dashboard.',
    closeLabel: 'Close templates selector',
    activeBadge: 'Active',
    customNotice: 'Your current layout uses a custom arrangement.',
    widgetsSuffix: 'widgets',
    descriptions: {
      editorial: 'Balanced view with all charts, habits, and personal records.',
      minimalist: 'Essentials only: KPI summary, heatmap, velocity, and goal.',
      'habits-focus': 'Focuses on streaks, daily heatmap, reading pace, goals, and records.',
      collector: 'Focuses on catalog composition, spending, sagas, backlog, and favorites.',
      'deep-data': 'Prioritizes genres, length, publication eras, and composition.',
    },
  },
};

const PRESET_ICONS: Record<AnalyticsBuiltinPresetId, LucideIconData> = {
  editorial: LucideLayoutGrid,
  minimalist: LucideMinimize2,
  'habits-focus': LucideFlame,
  collector: LucideLibrary,
  'deep-data': LucideBarChart2,
};

interface PresetCardOption {
  id: AnalyticsBuiltinPresetId;
  label: string;
  description: string;
  visibleCount: number;
  icon: LucideIconData;
}

@Component({
  selector: 'app-analytics-presets-modal',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './analytics-presets-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class AnalyticsPresetsModalComponent {
  private readonly uiState = inject(UiStateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly i18n = inject(I18nService);

  readonly closed = output<void>();

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  protected readonly X = LucideX;
  protected readonly Check = LucideCheck;

  protected readonly activePreset = computed(() => this.appPreferences.analyticsLayout().preset);

  protected readonly copy = computed<PresetsModalCopy>(() =>
    this.i18n.locale() === 'en' ? MODAL_COPY.en : MODAL_COPY.es
  );

  protected readonly presetCards = computed<readonly PresetCardOption[]>(() => {
    const labels = this.i18n.t().stats.layout.presets;
    const modalCopy = this.copy();
    const labelMap: Record<AnalyticsBuiltinPresetId, string> = {
      editorial: labels.editorial,
      minimalist: labels.minimalist,
      'habits-focus': labels.habitsFocus,
      collector: labels.collector,
      'deep-data': labels.deepData,
    };

    return ANALYTICS_BUILTIN_PRESETS.map((id) => ({
      id,
      label: labelMap[id],
      description: modalCopy.descriptions[id],
      visibleCount: getAnalyticsLayoutPreset(id).widgets.filter((slot) => slot.visible).length,
      icon: PRESET_ICONS[id],
    }));
  });

  constructor() {
    this.uiState.acquireScrollLock();
    queueMicrotask(() => {
      this.closeButton()?.nativeElement.focus();
    });

    this.destroyRef.onDestroy(() => {
      this.uiState.releaseScrollLock();
    });
  }

  protected onEscape(): void {
    this.close();
  }

  protected selectPreset(preset: AnalyticsBuiltinPresetId): void {
    this.appPreferences.applyAnalyticsPreset(preset);
    this.close();
  }

  protected close(): void {
    this.closeController.close(() => {
      this.closed.emit();
    });
  }
}
