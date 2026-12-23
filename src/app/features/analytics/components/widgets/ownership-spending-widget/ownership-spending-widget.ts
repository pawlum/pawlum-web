import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { formatLocalizedCurrency } from '../../../../../core/utils/date-formatter';
import { CurrencySpendSummary, OwnershipBreakdownKey } from '../../../models/analytics.model';
import { AnalyticsService } from '../../../services/analytics.service';

const OWNERSHIP_BAR_COLORS: Readonly<Record<OwnershipBreakdownKey, string>> = {
  owned: 'bg-accent',
  borrowed: 'bg-sky-500',
  wishlist: 'bg-amber-500',
  unowned: 'bg-slate-400',
  unspecified: 'bg-stone-300 dark:bg-stone-600',
};

@Component({
  selector: 'app-ownership-spending-widget',
  standalone: true,
  imports: [],
  templateUrl: './ownership-spending-widget.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OwnershipSpendingWidgetComponent {
  private readonly analytics = inject(AnalyticsService);
  protected readonly i18n = inject(I18nService);

  protected readonly data = this.analytics.ownershipSpending;
  protected readonly selectedCurrencyCode = signal<string | null>(null);

  protected readonly visibleBreakdown = computed(() =>
    this.data().breakdown.filter((item) => item.count > 0)
  );

  protected readonly activeCurrency = computed<CurrencySpendSummary | null>(() => {
    const currencies = this.data().currencies;
    if (currencies.length === 0) {
      return null;
    }
    const requested = this.selectedCurrencyCode();
    if (requested) {
      const match = currencies.find((item) => item.currency === requested);
      if (match) {
        return match;
      }
    }
    return currencies[0];
  });

  protected readonly hasAnyData = computed(
    () => this.data().hasOwnershipData || this.data().hasSpendingData
  );

  protected readonly maxTimelineAmount = computed(() => {
    const active = this.activeCurrency();
    if (!active || active.timeline.length === 0) {
      return 0;
    }
    return Math.max(0, ...active.timeline.map((point) => point.amount));
  });

  protected readonly hasTimelineActivity = computed(() => this.maxTimelineAmount() > 0);

  protected selectCurrency(currency: string): void {
    this.selectedCurrencyCode.set(currency);
  }

  protected formatMoney(amount: number, currency: string): string {
    return formatLocalizedCurrency(amount, currency, this.i18n.intlLocale());
  }

  protected formatBooksCount(count: number): string {
    return this.i18n.t().stats.ownershipSpending.booksCount.replace('{count}', String(count));
  }

  protected formatEstimatedHint(count: number): string {
    return this.i18n
      .t()
      .stats.ownershipSpending.estimatedDateHint.replace('{count}', String(count));
  }

  protected barColorClass(key: OwnershipBreakdownKey): string {
    return OWNERSHIP_BAR_COLORS[key];
  }

  protected timelineBarHeightPercent(amount: number): number {
    const max = this.maxTimelineAmount();
    if (max <= 0 || amount <= 0) {
      return 0;
    }
    return Math.max(8, Math.round((amount / max) * 100));
  }

  protected statusLabel(key: OwnershipBreakdownKey): string {
    return this.i18n.t().stats.ownershipSpending.statuses[key];
  }
}
