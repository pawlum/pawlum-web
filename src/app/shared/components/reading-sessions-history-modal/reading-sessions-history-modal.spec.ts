import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { UiStateService } from '@core/services/ui-state.service';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { ReadingSessionsHistoryModalComponent } from './reading-sessions-history-modal';

function makeBook(id: string, title: string, author: string): Book {
  return {
    id,
    title,
    author,
    totalPages: 400,
    currentPage: 120,
    status: 'reading',
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  };
}

function makeLog(
  id: string,
  bookId: string,
  date: string,
  pagesRead: number,
  timeSpentMinutes?: number
): ReadingLog {
  return {
    id,
    bookId,
    date,
    pagesRead,
    timeSpentMinutes,
    createdAt: `${date.slice(0, 10)}T12:00:00.000Z`,
  };
}

describe('ReadingSessionsHistoryModalComponent', () => {
  let fixture: ComponentFixture<ReadingSessionsHistoryModalComponent>;
  let component: ReadingSessionsHistoryModalComponent;
  let booksSignal: ReturnType<typeof signal<Book[]>>;
  let logsSignal: ReturnType<typeof signal<ReadingLog[]>>;
  let removeSpy: ReturnType<typeof vi.fn>;
  let acquireLockSpy: ReturnType<typeof vi.fn>;
  let releaseLockSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.useFakeTimers();
    booksSignal = signal<Book[]>([
      makeBook('b1', 'El nombre del viento', 'Patrick Rothfuss'),
      makeBook('b2', 'Dune', 'Frank Herbert'),
    ]);
    logsSignal = signal<ReadingLog[]>([
      makeLog('l1', 'b1', '2026-03-10T20:00', 40, 50),
      makeLog('l2', 'b2', '2025-11-05T19:00', 60, 75),
      makeLog('l3', 'b1', '2026-01-15T21:00', 25, 30),
    ]);
    removeSpy = vi.fn().mockResolvedValue(undefined);
    acquireLockSpy = vi.fn();
    releaseLockSpy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [ReadingSessionsHistoryModalComponent],
      providers: [
        I18nService,
        {
          provide: BooksService,
          useValue: { books: booksSignal },
        },
        {
          provide: ReadingLogService,
          useValue: {
            readingLogs: logsSignal,
            remove: removeSpy,
          },
        },
        {
          provide: UiStateService,
          useValue: {
            acquireScrollLock: acquireLockSpy,
            releaseScrollLock: releaseLockSpy,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReadingSessionsHistoryModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
    fixture.destroy();
  });

  it('acquires scroll lock on init and releases it on destroy', () => {
    expect(acquireLockSpy).toHaveBeenCalledTimes(1);
    fixture.destroy();
    expect(releaseLockSpy).toHaveBeenCalledTimes(1);
  });

  it('renders sessions sorted by date descending with summary strip', () => {
    const rows = fixture.nativeElement.querySelectorAll('[data-testid="sessions-history-row"]');
    expect(rows.length).toBe(3);
    expect(rows[0].textContent).toContain('El nombre del viento');
    expect(rows[0].textContent).toContain('+40');
    expect(rows[2].textContent).toContain('Dune');

    const summary = fixture.nativeElement.querySelector('[data-testid="sessions-history-summary"]');
    expect(summary.textContent).toContain('3');
    expect(summary.textContent).toContain('125');
    expect(summary.textContent).toContain('2h 35min');
  });

  it('renders empty state when no logs exist', () => {
    logsSignal.set([]);
    fixture.detectChanges();

    const empty = fixture.nativeElement.querySelector('[data-testid="sessions-history-empty"]');
    expect(empty).not.toBeNull();
    expect(empty.textContent).toContain('Aún no hay sesiones registradas');
  });

  it('filters by debounced search query (title and author)', () => {
    const searchInput = fixture.nativeElement.querySelector(
      '[data-testid="sessions-history-search"]'
    ) as HTMLInputElement;
    searchInput.value = 'Herbert';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    // Before debounce finishes, all 3 rows still visible
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="sessions-history-row"]').length
    ).toBe(3);

    vi.advanceTimersByTime(150);
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('[data-testid="sessions-history-row"]');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('Dune');

    const clearBtn = fixture.nativeElement.querySelector(
      '[data-testid="sessions-history-clear-btn"]'
    ) as HTMLButtonElement;
    clearBtn.click();
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="sessions-history-row"]').length
    ).toBe(3);
  });

  it('applies initialYear and date range filters', () => {
    fixture.componentRef.setInput('initialYear', '2026');
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="sessions-history-row"]').length
    ).toBe(2);

    const fromInput = fixture.nativeElement.querySelector(
      '[data-testid="sessions-history-date-from"]'
    ) as HTMLInputElement;
    fromInput.value = '2026-02-01';
    fromInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('[data-testid="sessions-history-row"]');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('+40');
  });

  it('batches logs in chunks of 50 with Load more button', () => {
    const manyLogs: ReadingLog[] = [];
    for (let i = 0; i < 65; i++) {
      const day = String((i % 28) + 1).padStart(2, '0');
      const month = i < 28 ? '03' : i < 56 ? '02' : '01';
      manyLogs.push(makeLog(`many-${i}`, i % 2 === 0 ? 'b1' : 'b2', `2026-${month}-${day}`, 10));
    }
    logsSignal.set(manyLogs);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="sessions-history-row"]').length
    ).toBe(50);

    const loadMoreBtn = fixture.nativeElement.querySelector(
      '[data-testid="sessions-history-load-more-btn"]'
    ) as HTMLButtonElement;
    expect(loadMoreBtn).not.toBeNull();
    loadMoreBtn.click();
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="sessions-history-row"]').length
    ).toBe(65);
    expect(
      fixture.nativeElement.querySelector('[data-testid="sessions-history-load-more-btn"]')
    ).toBeNull();
  });

  it('emits editRequested when clicking edit and calls readingLogService.remove when clicking delete', async () => {
    const editSpy = vi.fn();
    component.editRequested.subscribe(editSpy);

    const editBtn = fixture.nativeElement.querySelector(
      '[data-testid="session-row-edit-btn"]'
    ) as HTMLButtonElement;
    editBtn.click();
    expect(editSpy).toHaveBeenCalledWith(expect.objectContaining({ id: 'l1' }));

    const deleteBtn = fixture.nativeElement.querySelector(
      '[data-testid="session-row-delete-btn"]'
    ) as HTMLButtonElement;
    deleteBtn.click();
    await Promise.resolve();
    expect(removeSpy).toHaveBeenCalledWith('l1');
  });

  it('emits closed on Escape only when not suspended', () => {
    const closedSpy = vi.fn();
    component.closed.subscribe(closedSpy);

    fixture.componentRef.setInput('suspended', true);
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    vi.advanceTimersByTime(180);
    expect(closedSpy).not.toHaveBeenCalled();

    fixture.componentRef.setInput('suspended', false);
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    vi.advanceTimersByTime(180);
    expect(closedSpy).toHaveBeenCalledTimes(1);
  });

  it('emits bookSelected when clicking a session row book target and omits button for orphan logs', () => {
    const bookSpy = vi.fn();
    component.bookSelected.subscribe(bookSpy);

    const bookBtns = fixture.nativeElement.querySelectorAll(
      '[data-testid="session-row-book-btn"]'
    ) as NodeListOf<HTMLButtonElement>;
    expect(bookBtns.length).toBe(3);

    bookBtns[0].click();
    expect(bookSpy).toHaveBeenCalledWith('b1');

    // Add an orphan log referencing a missing book
    logsSignal.update((current) => [
      ...current,
      makeLog('l-orphan', 'missing-id', '2026-04-01', 15),
    ]);
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('[data-testid="sessions-history-row"]');
    expect(rows.length).toBe(4);
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="session-row-book-btn"]').length
    ).toBe(3);
  });

  it('renders audiobook badge with duration and decimal % without +0 págs', () => {
    logsSignal.set([
      {
        id: 'audio-b1-2026-03-12',
        bookId: 'b1',
        date: '2026-03-12',
        pagesRead: 0,
        timeSpentMinutes: 28,
        source: 'audiobook',
        progressPercentDelta: 5.25,
        createdAt: '2026-03-12T10:00:00.000Z',
      },
      makeLog('l1', 'b1', '2026-03-10T20:00', 40, 50),
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const audioBadge = el.querySelector('[data-testid="session-row-audiobook-badge"]');
    expect(audioBadge?.textContent).toContain('28 min');
    expect(el.textContent).not.toContain('+0 págs.');

    const pctTexts = Array.from(
      el.querySelectorAll('[data-testid="session-row-percent-badge"]')
    ).map((node) => node.textContent?.trim() ?? '');
    expect(pctTexts.some((txt) => txt.includes('5,25%') || txt.includes('5.25%'))).toBe(true);
    expect(pctTexts.some((txt) => txt.includes('10,00%') || txt.includes('10.00%'))).toBe(true);
  });
});
