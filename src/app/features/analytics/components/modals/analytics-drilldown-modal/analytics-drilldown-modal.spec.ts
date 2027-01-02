import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import { Book } from '@domain/books/models/book.model';
import { AnalyticsDrilldownItem } from '../../../models/analytics.model';
import { AnalyticsService } from '../../../services/analytics.service';
import { AnalyticsDrilldownModalComponent } from './analytics-drilldown-modal';

describe('AnalyticsDrilldownModalComponent', () => {
  const sampleBooks: Book[] = [
    {
      id: 'b1',
      title: 'Dune',
      author: 'Frank Herbert',
      status: 'completed',
      totalPages: 412,
      currentPage: 412,
      rating: 5,
      genre: ['Sci-Fi'],
      series: { id: 'saga-dune', name: 'Dune Chronicles', volumeNumber: 1 },
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const sampleItems: AnalyticsDrilldownItem[] = [
    {
      book: sampleBooks[0],
      pagesInContext: 42,
      minutesInContext: 50,
      isEstimated: true,
      sagaId: 'saga-dune',
      sagaName: 'Dune Chronicles',
    },
  ];

  const getDrilldownItemsMock = vi.fn().mockReturnValue(sampleItems);

  const mockUiState = {
    acquireScrollLock: vi.fn(),
    releaseScrollLock: vi.fn(),
  };

  beforeEach(async () => {
    mockUiState.acquireScrollLock.mockClear();
    mockUiState.releaseScrollLock.mockClear();

    await TestBed.configureTestingModule({
      imports: [AnalyticsDrilldownModalComponent],
      providers: [
        provideRouter([]),
        {
          provide: UiStateService,
          useValue: mockUiState,
        },
        {
          provide: AnalyticsService,
          useValue: {
            getDrilldownBooks: vi.fn().mockReturnValue(sampleBooks),
            getDrilldownItems: getDrilldownItemsMock,
          },
        },
      ],
    }).compileComponents();
  });

  it('acquires scroll lock on init and releases it on destroy', () => {
    const fixture = TestBed.createComponent(AnalyticsDrilldownModalComponent);
    fixture.componentRef.setInput('filter', { kind: 'genre', genre: 'Sci-Fi' });
    fixture.detectChanges();

    expect(mockUiState.acquireScrollLock).toHaveBeenCalledTimes(1);

    fixture.destroy();
    expect(mockUiState.releaseScrollLock).toHaveBeenCalledTimes(1);
  });

  it('renders matching books and catalog link', () => {
    const fixture = TestBed.createComponent(AnalyticsDrilldownModalComponent);
    fixture.componentRef.setInput('filter', { kind: 'genre', genre: 'Sci-Fi' });
    fixture.detectChanges();

    const heading = fixture.nativeElement.querySelector(
      '[data-testid="analytics-drilldown-heading"]'
    ) as HTMLElement;
    expect(heading.textContent).toContain('Sci-Fi');
    expect(heading.textContent).toContain('1');

    const bookItem = fixture.nativeElement.querySelector(
      '[data-testid="drilldown-book-item-b1"]'
    ) as HTMLButtonElement | null;
    expect(bookItem).toBeTruthy();
    expect(bookItem?.textContent).toContain('Dune');

    const catalogLink = fixture.nativeElement.querySelector(
      '[data-testid="drilldown-open-catalog-link"]'
    );
    expect(catalogLink).toBeTruthy();

    const sagaLink = fixture.nativeElement.querySelector(
      '[data-testid="drilldown-saga-link-b1"]'
    ) as HTMLAnchorElement | null;
    expect(sagaLink).toBeTruthy();
    expect(sagaLink?.getAttribute('href')).toContain('/series?saga=saga-dune');
  });

  it('renders date drill-down summary and per-book contextual metrics with estimated pill', async () => {
    const i18n = TestBed.inject(I18nService);
    await i18n.setLocale('es');

    const fixture = TestBed.createComponent(AnalyticsDrilldownModalComponent);
    fixture.componentRef.setInput('filter', { kind: 'date', date: '2026-03-10' });
    fixture.detectChanges();

    const heading = fixture.nativeElement.querySelector(
      '[data-testid="analytics-drilldown-heading"]'
    ) as HTMLElement;
    expect(heading.textContent).toContain('10/03/2026');
    expect(heading.textContent).not.toContain('2026-03-10');

    await i18n.setLocale('en');
    fixture.detectChanges();
    expect(heading.textContent).toContain('03/10/2026');
    expect(heading.textContent).not.toContain('2026-03-10');

    const summary = fixture.nativeElement.querySelector(
      '[data-testid="drilldown-date-summary"]'
    ) as HTMLElement | null;
    expect(summary?.textContent).toContain('42');
    expect(summary?.textContent).toContain('50');

    const pagesBadge = fixture.nativeElement.querySelector(
      '[data-testid="drilldown-book-context-pages-b1"]'
    ) as HTMLElement | null;
    expect(pagesBadge?.textContent).toContain('+42');

    const estimatedPill = fixture.nativeElement.querySelector(
      '[data-testid="drilldown-book-estimated-b1"]'
    ) as HTMLElement | null;
    expect(estimatedPill).toBeTruthy();

    const panel = fixture.nativeElement.querySelector(
      '[data-testid="analytics-drilldown-panel"]'
    ) as HTMLElement | null;
    expect(panel?.classList.contains('max-w-md')).toBe(true);
    expect(panel?.classList.contains('max-w-2xl')).toBe(false);
  });

  it('preserves max-w-2xl panel width for non-date drilldown categories', () => {
    const fixture = TestBed.createComponent(AnalyticsDrilldownModalComponent);
    fixture.componentRef.setInput('filter', { kind: 'genre', genre: 'Sci-Fi' });
    fixture.detectChanges();

    const panel = fixture.nativeElement.querySelector(
      '[data-testid="analytics-drilldown-panel"]'
    ) as HTMLElement | null;
    expect(panel?.classList.contains('max-w-2xl')).toBe(true);
    expect(panel?.classList.contains('max-w-md')).toBe(false);
  });

  it('emits closed on Escape key press', () => {
    vi.useFakeTimers();
    try {
      const fixture = TestBed.createComponent(AnalyticsDrilldownModalComponent);
      fixture.componentRef.setInput('filter', { kind: 'genre', genre: 'Sci-Fi' });
      const closedSpy = vi.fn();
      fixture.componentInstance.closed.subscribe(closedSpy);
      fixture.detectChanges();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(closedSpy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
