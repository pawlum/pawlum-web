import { describe, expect, it } from 'vitest';
import { Book } from '@domain/books/models/book.model';
import { computePeriodWindow } from './analytics-period.utils';
import { computeOwnershipSpending } from './analytics-spending.utils';

function makeBook(overrides: Partial<Book> & { id: string }): Book {
  return {
    title: `Book ${overrides.id}`,
    author: 'Test Author',
    totalPages: 300,
    currentPage: 300,
    status: 'completed',
    createdAt: '2026-01-15T10:00:00.000Z',
    updatedAt: '2026-01-20T10:00:00.000Z',
    ...overrides,
  };
}

describe('analytics-spending.utils', () => {
  const refDate = new Date(2026, 5, 15); // 2026-06-15

  it('handles an empty library safely', () => {
    const window = computePeriodWindow('current-year', 2026, refDate);
    const result = computeOwnershipSpending([], window, 'EUR', 'es-ES');

    expect(result.totalBooks).toBe(0);
    expect(result.hasOwnershipData).toBe(false);
    expect(result.hasSpendingData).toBe(false);
    expect(result.currencies).toEqual([]);
    expect(result.breakdown.every((item) => item.count === 0 && item.percentage === 0)).toBe(true);
  });

  it('excludes discarded books and computes ownership distribution accurately', () => {
    const books: Book[] = [
      makeBook({ id: 'b1', ownershipStatus: 'owned' }),
      makeBook({ id: 'b2', ownershipStatus: 'owned' }),
      makeBook({ id: 'b3', ownershipStatus: 'borrowed' }),
      makeBook({ id: 'b4', ownershipStatus: 'wishlist' }),
      makeBook({ id: 'b5' }), // unspecified
      makeBook({ id: 'b6', status: 'discarded', ownershipStatus: 'unowned', purchasePrice: 99 }),
    ];
    const window = computePeriodWindow('all-time', 2026, refDate);
    const result = computeOwnershipSpending(books, window, 'EUR', 'es-ES');

    expect(result.totalBooks).toBe(5);
    expect(result.hasOwnershipData).toBe(true);
    expect(result.hasSpendingData).toBe(false);

    const byKey = new Map(result.breakdown.map((item) => [item.key, item]));
    expect(byKey.get('owned')).toEqual({ key: 'owned', count: 2, percentage: 40 });
    expect(byKey.get('borrowed')).toEqual({ key: 'borrowed', count: 1, percentage: 20 });
    expect(byKey.get('wishlist')).toEqual({ key: 'wishlist', count: 1, percentage: 20 });
    expect(byKey.get('unowned')).toEqual({ key: 'unowned', count: 0, percentage: 0 });
    expect(byKey.get('unspecified')).toEqual({ key: 'unspecified', count: 1, percentage: 20 });
  });

  it('strictly separates currencies, ignores zero/negative prices, and orders default currency first', () => {
    const books: Book[] = [
      makeBook({
        id: 'usd-1',
        purchasePrice: 20,
        purchaseCurrency: 'USD',
        purchaseDate: '2026-02-10',
        totalPages: 400,
      }),
      makeBook({
        id: 'usd-2',
        purchasePrice: 10,
        purchaseCurrency: 'USD',
        purchaseDate: '2025-11-05',
        totalPages: 200,
      }),
      makeBook({
        id: 'eur-1',
        purchasePrice: 15.5,
        purchaseCurrency: 'EUR',
        purchaseDate: '2026-03-01',
        totalPages: 310,
      }),
      makeBook({
        id: 'zero',
        purchasePrice: 0,
        purchaseCurrency: 'GBP',
        purchaseDate: '2026-03-01',
      }),
      makeBook({
        id: 'neg',
        purchasePrice: -5,
        purchaseCurrency: 'GBP',
        purchaseDate: '2026-03-01',
      }),
    ];

    const window = computePeriodWindow('current-year', 2026, refDate);
    const result = computeOwnershipSpending(books, window, 'EUR', 'es-ES');

    expect(result.currencies).toHaveLength(2);
    expect(result.currencies[0].currency).toBe('EUR');
    expect(result.currencies[1].currency).toBe('USD');

    const eur = result.currencies[0];
    expect(eur.periodSpend).toBe(15.5);
    expect(eur.periodBooksCount).toBe(1);
    expect(eur.allTimeSpend).toBe(15.5);
    expect(eur.allTimeBooksCount).toBe(1);
    expect(eur.averageCostPerBook).toBe(15.5);
    expect(eur.averageCostPerPage).toBe(0.05);

    const usd = result.currencies[1];
    expect(usd.periodSpend).toBe(20);
    expect(usd.periodBooksCount).toBe(1);
    expect(usd.allTimeSpend).toBe(30);
    expect(usd.allTimeBooksCount).toBe(2);
    expect(usd.averageCostPerBook).toBe(15);
    expect(usd.averageCostPerPage).toBe(0.05);
  });

  it('falls back to createdAt when purchaseDate is omitted and increments estimatedDateCount', () => {
    const books: Book[] = [
      makeBook({
        id: 'estimated',
        purchasePrice: 18,
        createdAt: '2026-04-02T09:00:00.000Z',
        totalPages: 0,
      }),
      makeBook({
        id: 'exact',
        purchasePrice: 12,
        purchaseDate: '2026-04-20',
        createdAt: '2025-01-01T09:00:00.000Z',
        totalPages: 0,
      }),
    ];

    const window = computePeriodWindow('current-year', 2026, refDate);
    const result = computeOwnershipSpending(books, window, 'EUR', 'en-US');

    expect(result.currencies).toHaveLength(1);
    const eur = result.currencies[0];
    expect(eur.periodSpend).toBe(30);
    expect(eur.periodBooksCount).toBe(2);
    expect(eur.estimatedDateCount).toBe(1);
    expect(eur.averageCostPerPage).toBeNull();

    const aprilBucket = eur.timeline.find((point) => point.key === '2026-04');
    expect(aprilBucket?.amount).toBe(30);
    expect(aprilBucket?.booksCount).toBe(2);
  });

  it('builds yearly timeline buckets in all-time mode', () => {
    const books: Book[] = [
      makeBook({
        id: 'b2024',
        purchasePrice: 14,
        purchaseCurrency: 'EUR',
        purchaseDate: '2024-06-01',
      }),
      makeBook({
        id: 'b2026',
        purchasePrice: 26,
        purchaseCurrency: 'EUR',
        purchaseDate: '2026-01-12',
      }),
    ];

    const window = computePeriodWindow('all-time', 2026, refDate);
    const result = computeOwnershipSpending(books, window, 'EUR', 'es-ES');

    expect(result.currencies[0].timeline).toEqual([
      { key: '2024', label: '2024', amount: 14, booksCount: 1 },
      { key: '2026', label: '2026', amount: 26, booksCount: 1 },
    ]);
  });
});
