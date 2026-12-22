import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { AnalyticsDrilldownFilter } from '../../../models/analytics.model';
import { AnalyticsService } from '../../../services/analytics.service';
import { GenreDistributionWidgetComponent } from './genre-distribution-widget';

describe('GenreDistributionWidgetComponent', () => {
  let fixture: ComponentFixture<GenreDistributionWidgetComponent>;
  let analyticsService: AnalyticsService;
  let booksSignal: ReturnType<typeof signal<Book[]>>;
  let logsSignal: ReturnType<typeof signal<ReadingLog[]>>;

  const createBook = (overrides: Partial<Book> & { id: string; title: string }): Book => ({
    author: 'Author',
    totalPages: 300,
    currentPage: 300,
    status: 'completed',
    format: 'Físico',
    endDate: '2026-03-10',
    createdAt: '2026-02-01T10:00:00.000Z',
    updatedAt: '2026-03-10T10:00:00.000Z',
    ...overrides,
  });

  beforeEach(async () => {
    localStorage.clear();
    booksSignal = signal<Book[]>([]);
    logsSignal = signal<ReadingLog[]>([]);

    await TestBed.configureTestingModule({
      imports: [GenreDistributionWidgetComponent],
      providers: [
        AnalyticsService,
        { provide: BooksService, useValue: { books: booksSignal.asReadonly() } },
        { provide: ReadingLogService, useValue: { readingLogs: logsSignal.asReadonly() } },
      ],
    }).compileComponents();

    analyticsService = TestBed.inject(AnalyticsService);
    analyticsService.setReferenceDate(new Date('2026-06-15T12:00:00'));

    fixture = TestBed.createComponent(GenreDistributionWidgetComponent);
    fixture.detectChanges();
  });

  it('renders empty state when no books have genres', () => {
    booksSignal.set([createBook({ id: 'b1', title: 'No Genre' })]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="genres-empty-state"]')).not.toBeNull();
  });

  it('switches ranking modes, expands beyond 8 genres, and emits drilldown on click', () => {
    const genres = [
      'Sci-Fi',
      'Fantasy',
      'Mystery',
      'History',
      'Essay',
      'Horror',
      'Biography',
      'Poetry',
      'Drama',
    ];
    booksSignal.set([
      createBook({
        id: 'g1a',
        title: 'G1A',
        genre: ['Sci-Fi'],
        totalPages: 200,
        currentPage: 200,
        rating: 7,
      }),
      createBook({
        id: 'g1b',
        title: 'G1B',
        genre: ['Sci-Fi'],
        totalPages: 200,
        currentPage: 200,
        rating: 7,
      }),
      ...genres.slice(1).map((g, i) =>
        createBook({
          id: `g-${i}`,
          title: `Book ${g}`,
          genre: [g],
          totalPages: g === 'Fantasy' ? 900 : 150,
          currentPage: g === 'Fantasy' ? 900 : 150,
          rating: g === 'Mystery' ? 9.5 : 6,
        })
      ),
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[data-testid^="genre-row-"]').length).toBe(8);

    // Expand to show all 9
    (el.querySelector('[data-testid="genres-toggle-all"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelectorAll('[data-testid^="genre-row-"]').length).toBe(9);

    // Switch to pages -> Fantasy (900 pages) comes first (canonical ES label: Fantasía)
    (el.querySelector('[data-testid="genre-mode-pages"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const firstRowPages = el.querySelector('[data-testid^="genre-row-"]');
    expect(firstRowPages?.getAttribute('data-testid')).toBe('genre-row-Fantasía');

    // Switch to rating -> Mystery (9.5) comes first (canonical ES label: Misterio)
    (el.querySelector('[data-testid="genre-mode-rating"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const firstRowRating = el.querySelector('[data-testid^="genre-row-"]');
    expect(firstRowRating?.getAttribute('data-testid')).toBe('genre-row-Misterio');

    const emitted: AnalyticsDrilldownFilter[] = [];
    fixture.componentInstance.drilldown.subscribe((f) => emitted.push(f));
    (firstRowRating as HTMLButtonElement).click();
    expect(emitted).toEqual([{ kind: 'genre', genre: 'Misterio' }]);
  });
});
