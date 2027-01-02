import { compareLexicographic, formatShortMonth } from '@core/utils/date-formatter';
import { Book } from '@domain/books/models/book.model';
import {
  CurrencySpendSummary,
  OwnershipBreakdownItem,
  OwnershipBreakdownKey,
  OwnershipSpendingSummary,
  SpendTimelinePoint,
} from '../models/analytics.model';
import {
  buildYearMonthKeys,
  extractIsoDate,
  extractYearFromIso,
  isIsoDateInWindow,
  PeriodWindow,
} from './analytics-period.utils';

const OWNERSHIP_ORDER: readonly OwnershipBreakdownKey[] = [
  'owned',
  'borrowed',
  'wishlist',
  'unowned',
  'unspecified',
];

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundPerPage(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function normalizeCurrencyCode(raw?: string | null): string | null {
  if (!raw) return null;
  const normalized = raw.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(normalized) ? normalized : null;
}

interface CurrencyAccumulator {
  currency: string;
  periodSpend: number;
  periodBooksCount: number;
  allTimeSpend: number;
  allTimeBooksCount: number;
  totalPagesOfPricedBooks: number;
  estimatedDateCount: number;
  buckets: Map<string, { amount: number; booksCount: number }>;
}

function createAccumulator(currency: string): CurrencyAccumulator {
  return {
    currency,
    periodSpend: 0,
    periodBooksCount: 0,
    allTimeSpend: 0,
    allTimeBooksCount: 0,
    totalPagesOfPricedBooks: 0,
    estimatedDateCount: 0,
    buckets: new Map(),
  };
}

function buildTimeline(
  buckets: ReadonlyMap<string, { amount: number; booksCount: number }>,
  window: PeriodWindow,
  locale: string
): SpendTimelinePoint[] {
  if (window.mode === 'all-time') {
    const years = Array.from(buckets.keys()).sort();
    return years.map((yearKey) => {
      const entry = buckets.get(yearKey) ?? { amount: 0, booksCount: 0 };
      return {
        key: yearKey,
        label: yearKey,
        amount: roundMoney(entry.amount),
        booksCount: entry.booksCount,
      };
    });
  }

  const monthKeys =
    window.mode === 'last-12-months' ? window.rollingMonths : buildYearMonthKeys(window.targetYear);

  return monthKeys.map((monthKey) => {
    const entry = buckets.get(monthKey) ?? { amount: 0, booksCount: 0 };
    return {
      key: monthKey,
      label: formatShortMonth(monthKey, locale),
      amount: roundMoney(entry.amount),
      booksCount: entry.booksCount,
    };
  });
}

export function computeOwnershipSpending(
  books: readonly Book[],
  window: PeriodWindow,
  defaultPurchaseCurrency: string,
  locale = 'es-ES'
): OwnershipSpendingSummary {
  const activeBooks = books.filter((book) => book.status !== 'discarded');
  const totalBooks = activeBooks.length;

  const counts = new Map<OwnershipBreakdownKey, number>();
  for (const key of OWNERSHIP_ORDER) {
    counts.set(key, 0);
  }

  let hasOwnershipData = false;
  const fallbackCurrency = normalizeCurrencyCode(defaultPurchaseCurrency) ?? 'EUR';
  const currencyMap = new Map<string, CurrencyAccumulator>();

  for (const book of activeBooks) {
    const ownershipKey: OwnershipBreakdownKey = book.ownershipStatus ?? 'unspecified';
    if (book.ownershipStatus) {
      hasOwnershipData = true;
    }
    counts.set(ownershipKey, (counts.get(ownershipKey) ?? 0) + 1);

    const price = book.purchasePrice;
    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
      continue;
    }

    const currency = normalizeCurrencyCode(book.purchaseCurrency) ?? fallbackCurrency;
    let acc = currencyMap.get(currency);
    if (!acc) {
      acc = createAccumulator(currency);
      currencyMap.set(currency, acc);
    }

    acc.allTimeSpend += price;
    acc.allTimeBooksCount += 1;
    if (
      typeof book.totalPages === 'number' &&
      Number.isFinite(book.totalPages) &&
      book.totalPages > 0
    ) {
      acc.totalPagesOfPricedBooks += book.totalPages;
    }

    const explicitPurchaseIso = extractIsoDate(book.purchaseDate);
    const createdFallbackIso = extractIsoDate(book.createdAt.slice(0, 10));
    const attributionIso = explicitPurchaseIso ?? createdFallbackIso;

    if (!attributionIso) {
      continue;
    }

    const monthKey = attributionIso.slice(0, 7);
    const year = extractYearFromIso(attributionIso);

    if (!isIsoDateInWindow(attributionIso, monthKey, year, window)) {
      continue;
    }

    acc.periodSpend += price;
    acc.periodBooksCount += 1;
    if (!explicitPurchaseIso) {
      acc.estimatedDateCount += 1;
    }

    const bucketKey = window.mode === 'all-time' ? String(year) : monthKey;
    const prevBucket = acc.buckets.get(bucketKey) ?? { amount: 0, booksCount: 0 };
    acc.buckets.set(bucketKey, {
      amount: prevBucket.amount + price,
      booksCount: prevBucket.booksCount + 1,
    });
  }

  const breakdown: OwnershipBreakdownItem[] = OWNERSHIP_ORDER.map((key) => {
    const count = counts.get(key) ?? 0;
    return {
      key,
      count,
      percentage: totalBooks > 0 ? Math.round((count / totalBooks) * 100) : 0,
    };
  });

  const currencies: CurrencySpendSummary[] = Array.from(currencyMap.values())
    .sort((a, b) => {
      if (a.currency === fallbackCurrency && b.currency !== fallbackCurrency) return -1;
      if (b.currency === fallbackCurrency && a.currency !== fallbackCurrency) return 1;
      if (b.allTimeBooksCount !== a.allTimeBooksCount) {
        return b.allTimeBooksCount - a.allTimeBooksCount;
      }
      return compareLexicographic(a.currency, b.currency);
    })
    .map((acc) => {
      const allTimeSpend = roundMoney(acc.allTimeSpend);
      const periodSpend = roundMoney(acc.periodSpend);
      return {
        currency: acc.currency,
        periodSpend,
        periodBooksCount: acc.periodBooksCount,
        allTimeSpend,
        allTimeBooksCount: acc.allTimeBooksCount,
        averageCostPerBook:
          acc.allTimeBooksCount > 0 ? roundMoney(allTimeSpend / acc.allTimeBooksCount) : 0,
        averageCostPerPage:
          acc.totalPagesOfPricedBooks > 0
            ? roundPerPage(allTimeSpend / acc.totalPagesOfPricedBooks)
            : null,
        estimatedDateCount: acc.estimatedDateCount,
        timeline: buildTimeline(acc.buckets, window, locale),
      };
    });

  return {
    totalBooks,
    hasOwnershipData,
    hasSpendingData: currencies.length > 0,
    breakdown,
    currencies,
  };
}
