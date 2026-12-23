import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { ThemeService } from '../../../../../core/services/theme.service';
import {
  formatLocalizedDate,
  getDateTimeFormatter,
} from '../../../../../core/utils/date-formatter';
import { AnalyticsHeatmapCell, HeatmapIntensityLevel } from '../../../models/analytics.model';
import { AnalyticsService } from '../../../services/analytics.service';

export interface HeatmapMonthLabel {
  weekIndex: number;
  label: string;
}

@Component({
  selector: 'app-activity-heatmap-widget',
  standalone: true,
  templateUrl: './activity-heatmap-widget.html',
  styles: [
    `
      :host-context(html[data-reduced-motion='reduce']) .heatmap-cell-btn {
        transition: none;
      }
      :host-context(html[data-reduced-motion='reduce']) .heatmap-cell-btn:hover {
        transform: none;
      }
      @media (prefers-reduced-motion: reduce) {
        .heatmap-cell-btn {
          transition: none;
        }
        .heatmap-cell-btn:hover {
          transform: none;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActivityHeatmapWidgetComponent {
  readonly i18n = inject(I18nService);
  private readonly analyticsService = inject(AnalyticsService);
  private readonly themeService = inject(ThemeService);

  readonly daySelected = output<AnalyticsHeatmapCell>();

  readonly heatmap = this.analyticsService.heatmapData;
  readonly showTimeMetrics = this.analyticsService.showTimeMetrics;
  protected readonly isFelineTheme = computed(() => this.themeService.themePack() === 'feline');

  readonly selectedCell = signal<AnalyticsHeatmapCell | null>(null);
  readonly hoveredCell = signal<AnalyticsHeatmapCell | null>(null);

  readonly legendLevels: readonly HeatmapIntensityLevel[] = [0, 1, 2, 3, 4];

  readonly hasActivity = computed(() => this.heatmap().activeDays > 0);

  readonly inspectedCell = computed<AnalyticsHeatmapCell | null>(
    () => this.hoveredCell() ?? this.selectedCell()
  );

  readonly inspectedDateLabel = computed<string>(() => {
    const cell = this.inspectedCell();
    if (!cell) {
      return '';
    }
    return formatLocalizedDate(cell.date, false, this.i18n.intlLocale());
  });

  readonly weekdayLabels = computed<string[]>(() => {
    const weekDays = this.i18n.t().dashboard.weekDays;
    return [
      weekDays.mon,
      weekDays.tue,
      weekDays.wed,
      weekDays.thu,
      weekDays.fri,
      weekDays.sat,
      weekDays.sun,
    ];
  });

  readonly monthLabels = computed<string[]>(() => {
    const weeks = this.heatmap().weeks;
    const formatter = getDateTimeFormatter(this.i18n.intlLocale(), { month: 'short' });
    let lastMonthKey = '';

    return weeks.map((week, idx) => {
      const targetCell = week.find((cell) => cell.inPeriod) ?? week[0];
      if (!targetCell) {
        return '';
      }
      const monthKey = targetCell.date.slice(0, 7);
      if (monthKey === lastMonthKey) {
        return '';
      }
      // Avoid crowding the very first column if the next column already starts a new month
      if (idx === 0 && weeks[1]) {
        const nextCell = weeks[1].find((c) => c.inPeriod) ?? weeks[1][0];
        if (nextCell && nextCell.date.slice(0, 7) !== monthKey) {
          lastMonthKey = monthKey;
          return '';
        }
      }
      lastMonthKey = monthKey;
      const date = new Date(`${targetCell.date}T00:00:00`);
      if (Number.isNaN(date.getTime())) {
        return '';
      }
      return formatter.format(date).replace(/\.$/, '');
    });
  });

  isCellActive(cell: AnalyticsHeatmapCell): boolean {
    return cell.inPeriod && (cell.pages > 0 || cell.booksCount > 0 || cell.timeMinutes > 0);
  }

  intensityColor(level: HeatmapIntensityLevel): string | null {
    switch (level) {
      case 1:
        return 'color-mix(in srgb, var(--accent-primary) 30%, var(--surface-subtle))';
      case 2:
        return 'color-mix(in srgb, var(--accent-primary) 54%, var(--surface-subtle))';
      case 3:
        return 'color-mix(in srgb, var(--accent-primary) 78%, var(--surface-subtle))';
      case 4:
        return 'var(--accent-primary)';
      default:
        return null;
    }
  }

  pawOpacity(level: HeatmapIntensityLevel): number {
    switch (level) {
      case 1:
        return 0.38;
      case 2:
        return 0.6;
      case 3:
        return 0.82;
      case 4:
        return 1;
      default:
        return 0.22;
    }
  }

  pawCellBackground(level: HeatmapIntensityLevel): string | null {
    switch (level) {
      case 1:
        return 'color-mix(in srgb, var(--accent-primary) 10%, var(--surface-subtle))';
      case 2:
        return 'color-mix(in srgb, var(--accent-primary) 18%, var(--surface-subtle))';
      case 3:
        return 'color-mix(in srgb, var(--accent-primary) 26%, var(--surface-subtle))';
      case 4:
        return 'color-mix(in srgb, var(--accent-primary) 34%, var(--surface-subtle))';
      default:
        return null;
    }
  }

  pawCellBorderColor(level: HeatmapIntensityLevel): string | null {
    switch (level) {
      case 1:
        return 'color-mix(in srgb, var(--accent-primary) 30%, var(--border-subtle))';
      case 2:
        return 'color-mix(in srgb, var(--accent-primary) 42%, var(--border-subtle))';
      case 3:
        return 'color-mix(in srgb, var(--accent-primary) 55%, var(--border-subtle))';
      case 4:
        return 'color-mix(in srgb, var(--accent-primary) 70%, var(--border-subtle))';
      default:
        return null;
    }
  }

  cellAriaLabel(cell: AnalyticsHeatmapCell): string {
    const formattedDate = formatLocalizedDate(cell.date, false, this.i18n.intlLocale());
    const t = this.i18n.t().stats.heatmap;
    const parts: string[] = [`${cell.pages} ${t.tooltipPages}`];
    if (cell.booksCount > 0) {
      const unit = cell.booksCount === 1 ? t.bookSingularUnit : t.booksUnit;
      parts.push(`${cell.booksCount} ${unit}`);
    }
    if (this.showTimeMetrics() && cell.timeMinutes > 0) {
      parts.push(`${cell.timeMinutes} min`);
    }
    return `${formattedDate}: ${parts.join(' · ')}`;
  }

  onHoverCell(cell: AnalyticsHeatmapCell | null): void {
    this.hoveredCell.set(cell);
  }

  onSelectCell(cell: AnalyticsHeatmapCell): void {
    if (!this.isCellActive(cell)) {
      return;
    }
    this.selectedCell.set(cell);
    this.daySelected.emit(cell);
  }
}
