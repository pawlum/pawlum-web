import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { ThemeService } from '@core/services/theme.service';
import type { Book, ReadingLog } from '@domain/books/models/book.model';
import { MonthlyActivityWidgetComponent } from './monthly-activity-widget';

describe('MonthlyActivityWidgetComponent', () => {
  let fixture: ComponentFixture<MonthlyActivityWidgetComponent>;
  let themeService: ThemeService;

  const sampleLogs: ReadingLog[] = [
    {
      id: 'log-1',
      bookId: 'book-1',
      date: '2026-03-12T18:00',
      pagesRead: 40,
      timeSpentMinutes: 60,
      createdAt: '2026-03-12T18:00:00.000Z',
    },
    {
      id: 'log-2',
      bookId: 'book-1',
      date: '2026-03-15T20:00',
      pagesRead: 80,
      timeSpentMinutes: 75,
      createdAt: '2026-03-15T20:00:00.000Z',
    },
  ];

  const sampleBooks: Book[] = [
    {
      id: 'book-1',
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 500,
      currentPage: 500,
      status: 'completed',
      endDate: '2026-03-15',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-03-15T20:00:00.000Z',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MonthlyActivityWidgetComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    themeService = TestBed.inject(ThemeService);
    themeService.setThemePack('editorial');

    fixture = TestBed.createComponent(MonthlyActivityWidgetComponent);
    fixture.componentRef.setInput('logs', sampleLogs);
    fixture.componentRef.setInput('books', sampleBooks);
    fixture.componentRef.setInput('referenceDate', new Date(2026, 2, 15));
    fixture.detectChanges();
  });

  it('displays rolling 30-day totals with tabular-nums formatting', () => {
    const el = fixture.nativeElement as HTMLElement;
    const pagesEl = el.querySelector('[data-testid="monthly-pages-total"]');
    const timeEl = el.querySelector('[data-testid="monthly-time-total"]');
    const completedEl = el.querySelector('[data-testid="monthly-completed-total"]');

    expect(pagesEl?.textContent?.trim()).toBe('120');
    expect(pagesEl?.classList.contains('tabular-nums')).toBe(true);
    expect(timeEl?.textContent?.trim()).toBe('2 h 15 min');
    expect(completedEl?.textContent?.trim()).toBe('1');
    expect(el.querySelector('a[href="/stats"]')).not.toBeNull();
  });

  it('renders square cells in editorial and minimal themes without paw SVGs', () => {
    const el = fixture.nativeElement as HTMLElement;
    const article = el.querySelector('article');

    expect(article?.getAttribute('data-cell-style')).toBe('square');
    expect(el.querySelector('symbol#pawlum-paw-cell')).toBeNull();
    expect(el.querySelectorAll('[role="gridcell"]')).toHaveLength(30);

    themeService.setThemePack('minimal');
    fixture.detectChanges();

    expect(article?.getAttribute('data-cell-style')).toBe('square');
    expect(el.querySelector('symbol#pawlum-paw-cell')).toBeNull();
    const activeCell = el.querySelector('[data-activity-date="2026-03-15"]');
    expect(activeCell?.classList.contains('rounded-[2px]')).toBe(true);
  });

  it('renders reusable cat-paw SVG cells exclusively in feline theme', () => {
    themeService.setThemePack('feline');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const article = el.querySelector('article');

    expect(article?.getAttribute('data-cell-style')).toBe('paw');
    expect(el.querySelector('symbol#pawlum-paw-cell')).not.toBeNull();
    expect(el.querySelectorAll('[role="gridcell"] svg use[href="#pawlum-paw-cell"]')).toHaveLength(
      30
    );

    const peakCell = el.querySelector('[data-activity-date="2026-03-15"]') as HTMLElement | null;
    expect(peakCell?.getAttribute('data-activity-level')).toBe('4');
    expect(peakCell?.getAttribute('aria-label')).toContain('80');
    expect(peakCell?.classList.contains('border')).toBe(true);
    expect(peakCell?.style.backgroundColor).toBeTruthy();
    expect(peakCell?.style.borderColor).toBeTruthy();

    const inactiveCell = el.querySelector(
      '[data-activity-date="2026-03-14"]'
    ) as HTMLElement | null;
    expect(inactiveCell?.getAttribute('data-activity-level')).toBe('0');
    expect(inactiveCell?.classList.contains('border')).toBe(true);
    expect(inactiveCell?.classList.contains('border-subtle')).toBe(true);

    const outOfWindowCell = el.querySelector('[role="presentation"]') as HTMLElement | null;
    expect(outOfWindowCell?.classList.contains('border')).toBe(true);
    expect(outOfWindowCell?.classList.contains('border-subtle')).toBe(true);
  });

  it('constrains the calendar grid compactly, emits daySelected for in-window buttons, and keeps out-of-window cells non-interactive', () => {
    const daySelectedSpy = vi.fn();
    fixture.componentInstance.daySelected.subscribe(daySelectedSpy);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.max-w-\\[252px\\]')).not.toBeNull();

    const inWindowButtons = el.querySelectorAll('button[role="gridcell"]');
    expect(inWindowButtons).toHaveLength(30);

    const targetBtn = el.querySelector(
      'button[data-activity-date="2026-03-15"]'
    ) as HTMLButtonElement | null;
    expect(targetBtn).not.toBeNull();
    targetBtn?.click();
    expect(daySelectedSpy).toHaveBeenCalledWith('2026-03-15');

    const outOfWindowCells = el.querySelectorAll('[role="presentation"]');
    expect(outOfWindowCells.length).toBeGreaterThan(0);
    for (const cell of Array.from(outOfWindowCells)) {
      expect(cell.tagName).not.toBe('BUTTON');
    }
  });
});
