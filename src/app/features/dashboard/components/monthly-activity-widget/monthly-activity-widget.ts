import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import { ThemeService } from '@core/services/theme.service';
import { formatLocalizedDate, formatLocalizedNumber } from '@core/utils/date-formatter';
import type { Book, ReadingLog } from '@domain/books/models/book.model';
import {
  type ActivityIntensityLevel,
  type MonthlyActivityDay,
  buildMonthlyActivitySummary,
  formatActivityDuration,
} from '../../utils/monthly-activity.utils';

const LEGEND_LEVELS: readonly ActivityIntensityLevel[] = [0, 1, 2, 3, 4];

@Component({
  selector: 'app-monthly-activity-widget',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './monthly-activity-widget.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonthlyActivityWidgetComponent {
  protected readonly i18n = inject(I18nService);
  private readonly themeService = inject(ThemeService);

  readonly logs = input<ReadingLog[]>([]);
  readonly books = input<Book[]>([]);
  /** Optional override for deterministic testing or custom anchor date. */
  readonly referenceDate = input<Date | null>(null);
  /** Emits the selected YYYY-MM-DD date when an in-window day cell is clicked. */
  readonly daySelected = output<string>();

  protected readonly legendLevels = LEGEND_LEVELS;
  protected readonly isFelineTheme = computed(() => this.themeService.themePack() === 'feline');
  protected readonly isMinimalTheme = computed(() => this.themeService.themePack() === 'minimal');

  protected readonly summary = computed(() =>
    buildMonthlyActivitySummary(this.logs(), this.books(), this.referenceDate() ?? new Date(), 30)
  );

  protected readonly locale = this.i18n.intlLocale;

  protected readonly formattedPages = computed(() =>
    formatLocalizedNumber(this.summary().totalPages, this.locale())
  );

  protected readonly formattedDuration = computed(() => {
    const copy = this.i18n.t().dashboard.monthlyActivity;
    return formatActivityDuration(this.summary().totalMinutes, copy.hoursShort, copy.minutesShort);
  });

  protected readonly weekdayHeaders = computed(() => {
    const wd = this.i18n.t().dashboard.weekDays;
    return [wd.mon, wd.tue, wd.wed, wd.thu, wd.fri, wd.sat, wd.sun];
  });

  protected getCellTitle(cell: MonthlyActivityDay): string {
    const copy = this.i18n.t().dashboard.monthlyActivity;
    const formattedDate = formatLocalizedDate(cell.dateIso, false, this.locale());
    if (!cell.inWindow) {
      return `${formattedDate} · ${copy.outOfWindowLabel}`;
    }
    if (cell.pagesRead === 0 && cell.minutesRead === 0) {
      return `${formattedDate} · ${copy.noActivityDay}`;
    }
    const parts = [formattedDate];
    if (cell.pagesRead > 0) {
      parts.push(`${cell.pagesRead} ${this.i18n.t().dashboard.pagesReadBadge}`);
    }
    if (cell.minutesRead > 0) {
      parts.push(`${cell.minutesRead} ${copy.minutesShort}`);
    }
    return parts.join(' · ');
  }

  protected getSquareOpacity(level: ActivityIntensityLevel): string {
    switch (level) {
      case 0:
        return '1';
      case 1:
        return '0.28';
      case 2:
        return '0.5';
      case 3:
        return '0.75';
      case 4:
        return '1';
    }
  }

  protected getPawOpacity(level: ActivityIntensityLevel): string {
    switch (level) {
      case 0:
        return '0.22';
      case 1:
        return '0.38';
      case 2:
        return '0.58';
      case 3:
        return '0.78';
      case 4:
        return '1';
    }
  }

  protected getPawCellBackground(level: ActivityIntensityLevel): string | null {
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

  protected getPawCellBorderColor(level: ActivityIntensityLevel): string | null {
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
}
