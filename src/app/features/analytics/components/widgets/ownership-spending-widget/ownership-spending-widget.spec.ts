import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { AnalyticsService } from '../../../services/analytics.service';
import { OwnershipSpendingWidgetComponent } from './ownership-spending-widget';

describe('OwnershipSpendingWidgetComponent', () => {
  let fixture: ComponentFixture<OwnershipSpendingWidgetComponent>;
  let booksSignal: WritableSignal<Book[]>;
  let logsSignal: WritableSignal<ReadingLog[]>;
  let analyticsService: AnalyticsService;

  beforeEach(async () => {
    booksSignal = signal<Book[]>([]);
    logsSignal = signal<ReadingLog[]>([]);

    await TestBed.configureTestingModule({
      imports: [OwnershipSpendingWidgetComponent],
      providers: [
        AnalyticsService,
        { provide: BooksService, useValue: { books: booksSignal.asReadonly() } },
        { provide: ReadingLogService, useValue: { readingLogs: logsSignal.asReadonly() } },
      ],
    }).compileComponents();

    analyticsService = TestBed.inject(AnalyticsService);
    analyticsService.setReferenceDate(new Date(2026, 5, 15));
    fixture = TestBed.createComponent(OwnershipSpendingWidgetComponent);
    fixture.detectChanges();
  });

  it('renders the helpful empty state when no ownership or spending data exists', () => {
    booksSignal.set([
      {
        id: 'plain',
        title: 'Plain Book',
        author: 'Author',
        totalPages: 250,
        currentPage: 100,
        status: 'reading',
        createdAt: '2026-02-01T10:00:00.000Z',
        updatedAt: '2026-02-01T10:00:00.000Z',
      },
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="ownership-spending-empty"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="spending-kpi-grid"]')).toBeNull();
  });

  it('renders ownership breakdown and single-currency KPIs without a currency switcher', () => {
    booksSignal.set([
      {
        id: 'b1',
        title: 'Owned Priced',
        author: 'Author A',
        totalPages: 400,
        currentPage: 400,
        status: 'completed',
        ownershipStatus: 'owned',
        purchasePrice: 20,
        purchaseCurrency: 'EUR',
        purchaseDate: '2026-03-10',
        createdAt: '2026-03-10T10:00:00.000Z',
        updatedAt: '2026-03-10T10:00:00.000Z',
      },
      {
        id: 'b2',
        title: 'Borrowed',
        author: 'Author B',
        totalPages: 200,
        currentPage: 50,
        status: 'reading',
        ownershipStatus: 'borrowed',
        createdAt: '2026-03-12T10:00:00.000Z',
        updatedAt: '2026-03-12T10:00:00.000Z',
      },
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="ownership-spending-empty"]')).toBeNull();
    expect(el.querySelector('[data-testid="currency-switcher"]')).toBeNull();
    expect(el.querySelector('[data-testid="ownership-row-owned"]')?.textContent).toContain('50%');
    expect(el.querySelector('[data-testid="ownership-row-borrowed"]')?.textContent).toContain(
      '50%'
    );
    expect(el.querySelector('[data-testid="spend-period-value"]')?.textContent).toContain('20');
    expect(el.querySelector('[data-testid="spend-estimated-date-hint"]')).toBeNull();
  });

  it('switches currencies cleanly when multiple currencies exist and shows estimated date hint', () => {
    booksSignal.set([
      {
        id: 'eur-1',
        title: 'EUR Book',
        author: 'Author A',
        totalPages: 300,
        currentPage: 300,
        status: 'completed',
        ownershipStatus: 'owned',
        purchasePrice: 15,
        purchaseCurrency: 'EUR',
        purchaseDate: '2026-02-01',
        createdAt: '2026-02-01T10:00:00.000Z',
        updatedAt: '2026-02-01T10:00:00.000Z',
      },
      {
        id: 'usd-1',
        title: 'USD Book',
        author: 'Author B',
        totalPages: 500,
        currentPage: 500,
        status: 'completed',
        ownershipStatus: 'owned',
        purchasePrice: 40,
        purchaseCurrency: 'USD',
        createdAt: '2026-04-01T10:00:00.000Z',
        updatedAt: '2026-04-01T10:00:00.000Z',
      },
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="currency-switcher"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="spend-period-value"]')?.textContent).toContain('15');

    const usdBtn = el.querySelector('[data-testid="currency-pill-USD"]') as HTMLButtonElement;
    usdBtn.click();
    fixture.detectChanges();

    expect(usdBtn.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('[data-testid="spend-period-value"]')?.textContent).toContain('40');
    expect(el.querySelector('[data-testid="spend-estimated-date-hint"]')).not.toBeNull();
  });
});
