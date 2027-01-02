import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UiStateService } from '@core/services/ui-state.service';
import type { Book, ReadingLog } from '@domain/books/models/book.model';
import { DayActivityModalComponent } from './day-activity-modal';

describe('DayActivityModalComponent', () => {
  const sampleBooks: Book[] = [
    {
      id: 'book-1',
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 500,
      currentPage: 200,
      status: 'reading',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-03-15T20:00:00.000Z',
    },
    {
      id: 'book-2',
      title: 'Foundation',
      author: 'Isaac Asimov',
      totalPages: 320,
      currentPage: 100,
      status: 'reading',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-03-15T21:00:00.000Z',
    },
  ];

  const sampleLogs: ReadingLog[] = [
    {
      id: 'log-1',
      bookId: 'book-1',
      date: '2026-03-15T10:00',
      pagesRead: 45,
      timeSpentMinutes: 50,
      notes: 'Great opening chapter.',
      createdAt: '2026-03-15T10:00:00.000Z',
    },
    {
      id: 'log-2',
      bookId: 'book-2',
      date: '2026-03-15T20:00',
      pagesRead: 30,
      timeSpentMinutes: 25,
      createdAt: '2026-03-15T20:00:00.000Z',
    },
    {
      id: 'log-other-day',
      bookId: 'book-1',
      date: '2026-03-14T18:00',
      pagesRead: 100,
      timeSpentMinutes: 90,
      createdAt: '2026-03-14T18:00:00.000Z',
    },
  ];

  const mockUiState = {
    acquireScrollLock: vi.fn(),
    releaseScrollLock: vi.fn(),
  };

  beforeEach(async () => {
    mockUiState.acquireScrollLock.mockClear();
    mockUiState.releaseScrollLock.mockClear();

    await TestBed.configureTestingModule({
      imports: [DayActivityModalComponent],
      providers: [{ provide: UiStateService, useValue: mockUiState }],
    }).compileComponents();
  });

  it('acquires scroll lock on init and releases on destroy', () => {
    const fixture = TestBed.createComponent(DayActivityModalComponent);
    fixture.componentRef.setInput('dateIso', '2026-03-15');
    fixture.componentRef.setInput('logs', sampleLogs);
    fixture.componentRef.setInput('books', sampleBooks);
    fixture.detectChanges();

    expect(mockUiState.acquireScrollLock).toHaveBeenCalledTimes(1);
    fixture.destroy();
    expect(mockUiState.releaseScrollLock).toHaveBeenCalledTimes(1);
  });

  it('displays active-day totals, sessions, notes, and emits bookSelected on click', () => {
    const fixture = TestBed.createComponent(DayActivityModalComponent);
    fixture.componentRef.setInput('dateIso', '2026-03-15');
    fixture.componentRef.setInput('logs', sampleLogs);
    fixture.componentRef.setInput('books', sampleBooks);
    const bookSelectedSpy = vi.fn();
    fixture.componentInstance.bookSelected.subscribe(bookSelectedSpy);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const panel = el.querySelector('[data-testid="day-activity-panel"]');
    expect(panel?.classList.contains('max-w-md')).toBe(true);

    const summary = el.querySelector('[data-testid="day-activity-summary"]');
    expect(summary?.textContent).toContain('+75');
    expect(summary?.textContent).toContain('75 min');
    expect(summary?.textContent).toContain('2');

    expect(el.textContent).toContain('Great opening chapter.');
    expect(el.textContent).toContain('Foundation');
    expect(el.textContent).not.toContain('+100');

    const bookBtn = el.querySelector(
      '[data-testid="day-activity-book-book-1"]'
    ) as HTMLButtonElement;
    bookBtn.click();
    expect(bookSelectedSpy).toHaveBeenCalledWith('book-1');
  });

  it('displays clean empty state when no logs exist for the selected day', () => {
    const fixture = TestBed.createComponent(DayActivityModalComponent);
    fixture.componentRef.setInput('dateIso', '2026-03-10');
    fixture.componentRef.setInput('logs', sampleLogs);
    fixture.componentRef.setInput('books', sampleBooks);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="day-activity-empty"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="day-activity-summary"]')).toBeNull();
  });

  it('emits closed on Escape key and backdrop click, but not on panel click', () => {
    vi.useFakeTimers();
    try {
      const fixture = TestBed.createComponent(DayActivityModalComponent);
      fixture.componentRef.setInput('dateIso', '2026-03-15');
      fixture.componentRef.setInput('logs', sampleLogs);
      fixture.componentRef.setInput('books', sampleBooks);
      const closedSpy = vi.fn();
      fixture.componentInstance.closed.subscribe(closedSpy);
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const panel = el.querySelector('[data-testid="day-activity-panel"]') as HTMLElement;
      panel.click();
      vi.advanceTimersByTime(180);
      expect(closedSpy).not.toHaveBeenCalled();

      const backdrop = el.querySelector('[data-testid="day-activity-backdrop"]') as HTMLElement;
      backdrop.click();
      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(1);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders audiobook duration and decimal % badge without +0 págs, plus decimal % for reading sessions', () => {
    const audioLog: ReadingLog = {
      id: 'audio-book-1-2026-03-15',
      bookId: 'book-1',
      date: '2026-03-15T22:00',
      pagesRead: 0,
      timeSpentMinutes: 35,
      source: 'audiobook',
      progressPercentDelta: 4.5,
      createdAt: '2026-03-15T22:00:00.000Z',
    };
    const fixture = TestBed.createComponent(DayActivityModalComponent);
    fixture.componentRef.setInput('dateIso', '2026-03-15');
    fixture.componentRef.setInput('logs', [audioLog, ...sampleLogs]);
    fixture.componentRef.setInput('books', sampleBooks);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const audioBadge = el.querySelector('[data-testid="day-activity-audiobook-badge"]');
    expect(audioBadge?.textContent).toContain('35 min');
    expect(el.textContent).not.toContain('+0 págs.');

    const pctTexts = Array.from(
      el.querySelectorAll('[data-testid="day-activity-percent-badge"]')
    ).map((node) => node.textContent?.trim() ?? '');
    expect(pctTexts.some((txt) => txt.includes('4,50%') || txt.includes('4.50%'))).toBe(true);
    expect(pctTexts.some((txt) => txt.includes('9,00%') || txt.includes('9.00%'))).toBe(true);
  });
});
