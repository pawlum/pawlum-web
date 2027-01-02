import { signal, WritableSignal } from '@angular/core';
import {
  ComponentFixture,
  DeferBlockBehavior,
  DeferBlockState,
  TestBed,
} from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { UiStateService } from '../../../../core/services/ui-state.service';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { AnalyticsService } from '../../services/analytics.service';
import { StatsPage } from './stats-page';

describe('StatsPage Integration', () => {
  let fixture: ComponentFixture<StatsPage>;
  let booksSignal: WritableSignal<Book[]>;
  let logsSignal: WritableSignal<ReadingLog[]>;
  let uiOpenCreateSpy: ReturnType<typeof vi.fn>;
  let booksOpenCreateSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.setSystemTime(new Date('2026-06-15T12:00:00'));
    booksSignal = signal<Book[]>([]);
    logsSignal = signal<ReadingLog[]>([]);
    uiOpenCreateSpy = vi.fn();
    booksOpenCreateSpy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [StatsPage],
      providers: [
        provideRouter([]),
        AnalyticsService,
        {
          provide: BooksService,
          useValue: {
            books: booksSignal.asReadonly(),
            openCreateModal: booksOpenCreateSpy,
          },
        },
        { provide: ReadingLogService, useValue: { readingLogs: logsSignal.asReadonly() } },
        {
          provide: UiStateService,
          useValue: {
            openCreateModal: uiOpenCreateSpy,
            acquireScrollLock: vi.fn(),
            releaseScrollLock: vi.fn(),
          },
        },
      ],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
    }).compileComponents();

    fixture = TestBed.createComponent(StatsPage);
    fixture.detectChanges();
  });

  afterEach(() => vi.useRealTimers());

  it('renders the empty state when library has no books and opens create modal on CTA click', () => {
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="stats-empty-state"]')).not.toBeNull();
    expect(el.querySelector('app-analytics-header')).toBeNull();
    expect(el.querySelector('app-analytics-kpi-grid')).toBeNull();
    expect(el.querySelector('app-reading-velocity-chart')).toBeNull();
    expect(el.querySelector('app-library-composition-section')).toBeNull();
    expect(el.querySelector('app-reading-habits-section')).toBeNull();

    const ctaBtn = el.querySelector('[data-testid="stats-empty-cta"]') as HTMLButtonElement | null;
    expect(ctaBtn).not.toBeNull();
    ctaBtn?.click();

    expect(uiOpenCreateSpy).toHaveBeenCalledTimes(1);
  });

  it('coordinates all analytics child sections and updates reactively when period filter changes', async () => {
    const currentYear = new Date().getFullYear();
    const prevYear = currentYear - 1;

    booksSignal.set([
      {
        id: 'book-current',
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: 500,
        currentPage: 500,
        status: 'completed',
        format: 'Físico',
        rating: 9.5,
        startDate: `${currentYear}-02-01`,
        endDate: `${currentYear}-02-10`,
        createdAt: `${currentYear}-02-01T10:00:00.000Z`,
        updatedAt: `${currentYear}-02-10T10:00:00.000Z`,
      },
      {
        id: 'book-prev',
        title: 'Foundation',
        author: 'Isaac Asimov',
        totalPages: 300,
        currentPage: 300,
        status: 'completed',
        format: 'Ebook',
        rating: 8,
        startDate: `${prevYear}-05-01`,
        endDate: `${prevYear}-05-06`,
        createdAt: `${prevYear}-05-01T10:00:00.000Z`,
        updatedAt: `${prevYear}-05-06T10:00:00.000Z`,
      },
    ]);

    logsSignal.set([
      {
        id: 'log-1',
        bookId: 'book-current',
        date: `${currentYear}-02-05T19:00:00.000Z`,
        pagesRead: 120,
        timeSpentMinutes: 60,
        createdAt: `${currentYear}-02-05T19:00:00.000Z`,
      },
      {
        id: 'log-2',
        bookId: 'book-prev',
        date: `${prevYear}-05-03T18:00:00.000Z`,
        pagesRead: 300,
        timeSpentMinutes: 150,
        createdAt: `${prevYear}-05-03T18:00:00.000Z`,
      },
    ]);

    fixture.detectChanges();
    for (const block of await fixture.getDeferBlocks()) {
      await block.render(DeferBlockState.Complete);
    }
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="stats-empty-state"]')).toBeNull();
    expect(el.querySelector('app-analytics-header')).not.toBeNull();
    expect(el.querySelector('app-analytics-kpi-grid')).not.toBeNull();
    expect(el.querySelector('app-reading-velocity-chart')).not.toBeNull();
    expect(el.querySelector('app-genre-distribution-widget')).not.toBeNull();
    expect(el.querySelector('app-top-authors-widget')).not.toBeNull();
    expect(el.querySelector('app-library-composition-section')).not.toBeNull();
    expect(el.querySelector('app-rating-profile-widget')).not.toBeNull();
    expect(el.querySelector('app-reading-habits-section')).not.toBeNull();
    expect(el.querySelector('app-length-longevity-widget')).not.toBeNull();
    expect(el.querySelector('app-publication-eras-widget')).not.toBeNull();
    expect(el.querySelector('app-saga-analytics-widget')).not.toBeNull();
    expect(el.querySelector('app-backlog-publishers-widget')).not.toBeNull();
    expect(el.querySelector('app-ownership-spending-widget')).not.toBeNull();

    // Default is current year: only 1 book completed & 500 hybrid pages
    const completedCard = el.querySelector('[data-testid="kpi-card-completed-books"]');
    expect(completedCard?.textContent).toContain('1');

    // Switch to all-time via header button
    const allTimeBtn = el.querySelector(
      '[data-testid="period-btn-all-time"]'
    ) as HTMLButtonElement | null;
    expect(allTimeBtn).not.toBeNull();
    allTimeBtn?.click();
    fixture.detectChanges();

    expect(completedCard?.textContent).toContain('2');
    expect(el.querySelector('[data-testid="format-donut-total"]')?.textContent?.trim()).toBe('2');
    expect(el.querySelector('app-activity-heatmap-widget')).not.toBeNull();
  });

  describe('Modular Bento Layout & Customize Mode', () => {
    beforeEach(() => {
      localStorage.clear();
      booksSignal.set([
        {
          id: 'book-1',
          title: 'Dune',
          author: 'Frank Herbert',
          totalPages: 500,
          currentPage: 500,
          status: 'completed',
          format: 'Físico',
          rating: 9,
          createdAt: '2026-01-10T10:00:00.000Z',
          updatedAt: '2026-01-20T10:00:00.000Z',
        },
      ]);
      fixture.detectChanges();
    });

    it('toggles customize mode, reorders widgets via Move Down/Up, and updates DOM order', () => {
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid="analytics-layout-toolbar"]')).toBeNull();

      (el.querySelector('[data-testid="analytics-customize-btn"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(el.querySelector('[data-testid="analytics-layout-toolbar"]')).not.toBeNull();

      const getDomOrder = (): string[] =>
        Array.from(el.querySelectorAll('app-analytics-widget-shell')).map(
          (node) => node.getAttribute('data-widget-id') ?? ''
        );

      const initialOrder = getDomOrder();
      expect(initialOrder[0]).toBe('kpi-grid');
      expect(initialOrder[1]).toBe('activity-heatmap');

      (el.querySelector('[data-testid="widget-move-down-kpi-grid"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      const afterMoveDown = getDomOrder();
      expect(afterMoveDown[0]).toBe('activity-heatmap');
      expect(afterMoveDown[1]).toBe('kpi-grid');

      (el.querySelector('[data-testid="widget-move-up-kpi-grid"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(getDomOrder()[0]).toBe('kpi-grid');
    });

    it('hides a widget into the hidden tray and restores it on click', async () => {
      const el = fixture.nativeElement as HTMLElement;

      (el.querySelector('[data-testid="analytics-customize-btn"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(el.querySelector('[data-testid="hidden-widgets-tray"]')).toBeNull();

      (
        el.querySelector('[data-testid="widget-hide-reading-velocity"]') as HTMLButtonElement
      ).click();
      fixture.detectChanges();

      expect(el.querySelector('app-reading-velocity-chart')).toBeNull();
      const restoreBtn = el.querySelector(
        '[data-testid="restore-widget-reading-velocity"]'
      ) as HTMLButtonElement | null;
      expect(restoreBtn).not.toBeNull();

      restoreBtn?.click();
      fixture.detectChanges();
      for (const block of await fixture.getDeferBlocks()) {
        await block.render(DeferBlockState.Complete);
      }
      fixture.detectChanges();

      expect(el.querySelector('app-reading-velocity-chart')).not.toBeNull();
      expect(el.querySelector('[data-testid="hidden-widgets-tray"]')).toBeNull();
    });

    it('switches presets via presets modal and resets layout back to editorial', async () => {
      const el = fixture.nativeElement as HTMLElement;

      (el.querySelector('[data-testid="analytics-customize-btn"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      (
        el.querySelector('[data-testid="analytics-presets-trigger-btn"]') as HTMLButtonElement
      ).click();
      fixture.detectChanges();
      for (const block of await fixture.getDeferBlocks()) {
        await block.render(DeferBlockState.Complete);
      }
      fixture.detectChanges();

      (el.querySelector('[data-testid="preset-btn-minimalist"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      const minimalistIds = Array.from(el.querySelectorAll('app-analytics-widget-shell')).map(
        (node) => node.getAttribute('data-widget-id') ?? ''
      );
      expect(minimalistIds).toEqual([
        'kpi-grid',
        'activity-heatmap',
        'reading-velocity',
        'goal-projection',
      ]);
      expect(el.querySelector('[data-testid="hidden-widgets-tray"]')).not.toBeNull();

      (el.querySelector('[data-testid="layout-reset-btn"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      const editorialIds = Array.from(el.querySelectorAll('app-analytics-widget-shell')).map(
        (node) => node.getAttribute('data-widget-id') ?? ''
      );
      expect(editorialIds.length).toBe(17);
      expect(el.querySelector('[data-testid="hidden-widgets-tray"]')).toBeNull();
    });
  });

  describe('Direct Book Detail Navigation', () => {
    beforeEach(async () => {
      booksSignal.set([
        {
          id: 'book-dune',
          title: 'Dune',
          author: 'Frank Herbert',
          totalPages: 720,
          currentPage: 720,
          status: 'completed',
          format: 'Físico',
          rating: 9.5,
          genre: ['Ciencia ficción'],
          startDate: '2026-02-01',
          endDate: '2026-02-12',
          createdAt: '2026-02-01T10:00:00.000Z',
          updatedAt: '2026-02-12T10:00:00.000Z',
        },
      ]);
      fixture.detectChanges();
      for (const block of await fixture.getDeferBlocks()) {
        await block.render(DeferBlockState.Complete);
      }
      fixture.detectChanges();
    });

    it('opens BookDetailModal when clicking a book in PersonalRecordsWidget', async () => {
      const el = fixture.nativeElement as HTMLElement;
      const recordBtn = el.querySelector(
        '[data-testid="record-card-longest-book"]'
      ) as HTMLButtonElement | null;
      expect(recordBtn).not.toBeNull();
      recordBtn?.click();
      fixture.detectChanges();
      await fixture.whenStable();

      const modal = el.querySelector('app-book-detail-modal');
      expect(modal).not.toBeNull();
      expect(modal?.textContent).toContain('Dune');
    });

    it('opens BookDetailModal when clicking a book in TopBooksRankingWidget', async () => {
      const el = fixture.nativeElement as HTMLElement;
      const rankingBtn = el.querySelector(
        '[data-testid="top-book-row-longest-0"]'
      ) as HTMLButtonElement | null;
      expect(rankingBtn).not.toBeNull();
      rankingBtn?.click();
      fixture.detectChanges();
      await fixture.whenStable();

      const modal = el.querySelector('app-book-detail-modal');
      expect(modal).not.toBeNull();
      expect(modal?.textContent).toContain('Dune');
    });

    it('opens BookDetailModal when clicking a book in LengthLongevityWidget', async () => {
      const el = fixture.nativeElement as HTMLElement;
      const longevityBtn = el.querySelector(
        '[data-testid="longevity-fastest"]'
      ) as HTMLButtonElement | null;
      expect(longevityBtn).not.toBeNull();
      longevityBtn?.click();
      fixture.detectChanges();
      await fixture.whenStable();

      const modal = el.querySelector('app-book-detail-modal');
      expect(modal).not.toBeNull();
      expect(modal?.textContent).toContain('Dune');
    });

    it('opens BookDetailModal when clicking a book row inside AnalyticsDrilldownModal', async () => {
      const el = fixture.nativeElement as HTMLElement;
      fixture.componentInstance['onDrilldownSelected']({ kind: 'genre', genre: 'Ciencia ficción' });
      fixture.detectChanges();
      await fixture.whenStable();

      const drilldownBtn = el.querySelector(
        '[data-testid="drilldown-book-item-book-dune"]'
      ) as HTMLButtonElement | null;
      expect(drilldownBtn).not.toBeNull();
      drilldownBtn?.click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(el.querySelector('app-analytics-drilldown-modal')).toBeNull();
      const modal = el.querySelector('app-book-detail-modal');
      expect(modal).not.toBeNull();
      expect(modal?.textContent).toContain('Dune');
    });
  });
});
