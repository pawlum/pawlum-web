import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BooksService } from '@domain/books/services/books.service';
import { RatingReminderService } from '@domain/books/services/rating-reminder.service';
import { Book } from '@domain/books/models/book.model';
import { BookRatingPromptModalComponent } from './book-rating-prompt-modal';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: overrides.id ?? 'book-prompt-1',
    title: overrides.title ?? 'El nombre del viento',
    author: overrides.author ?? 'Patrick Rothfuss',
    status: overrides.status ?? 'completed',
    totalPages: overrides.totalPages ?? 880,
    currentPage: overrides.currentPage ?? 880,
    format: overrides.format ?? { id: 'fmt-physical', name: 'Physical' },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

describe('BookRatingPromptModalComponent', () => {
  let fixture: ComponentFixture<BookRatingPromptModalComponent>;
  let booksService: BooksService;
  let ratingReminder: RatingReminderService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [BookRatingPromptModalComponent],
    }).compileComponents();

    booksService = TestBed.inject(BooksService);
    ratingReminder = TestBed.inject(RatingReminderService);

    const book = makeBook();
    booksService.books.set([book]);
    ratingReminder.openPrompt(book.id);

    fixture = TestBed.createComponent(BookRatingPromptModalComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renders book title, author, and 5 accessible star buttons', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('El nombre del viento');
    expect(el.textContent).toContain('Patrick Rothfuss');

    const starButtons = el.querySelectorAll('[data-testid^="rating-prompt-star-"]');
    expect(starButtons).toHaveLength(5);

    const saveBtn = el.querySelector<HTMLButtonElement>('[data-testid="rating-prompt-save-btn"]');
    expect(saveBtn?.disabled).toBe(true);
  });

  it('selects a star rating and saves it to BooksService', async () => {
    const updateSpy = vi.spyOn(booksService, 'update').mockResolvedValue();
    const el = fixture.nativeElement as HTMLElement;

    const star4 = el.querySelector<HTMLButtonElement>('[data-testid="rating-prompt-star-4"]');
    star4?.click();
    fixture.detectChanges();

    const saveBtn = el.querySelector<HTMLButtonElement>('[data-testid="rating-prompt-save-btn"]');
    expect(saveBtn?.disabled).toBe(false);

    saveBtn?.click();
    await fixture.whenStable();

    expect(updateSpy).toHaveBeenCalledWith(
      'book-prompt-1',
      expect.objectContaining({ id: 'book-prompt-1', rating: 4 })
    );
    expect(ratingReminder.activePromptBookId()).toBeNull();
  });

  it('snoozes reminder on "Remind me later"', () => {
    vi.useFakeTimers();
    try {
      const spy = vi.spyOn(ratingReminder, 'scheduleLater');
      const el = fixture.nativeElement as HTMLElement;
      const laterBtn = el.querySelector<HTMLButtonElement>(
        '[data-testid="rating-prompt-later-btn"]'
      );

      laterBtn?.click();
      vi.advanceTimersByTime(180);
      expect(spy).toHaveBeenCalledWith('book-prompt-1');
      expect(ratingReminder.activePromptBookId()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('permanently suppresses reminder on "Don\'t ask again"', () => {
    vi.useFakeTimers();
    try {
      const spy = vi.spyOn(ratingReminder, 'dismissBook');
      const el = fixture.nativeElement as HTMLElement;
      const dismissBtn = el.querySelector<HTMLButtonElement>(
        '[data-testid="rating-prompt-dismiss-btn"]'
      );

      dismissBtn?.click();
      vi.advanceTimersByTime(180);
      expect(spy).toHaveBeenCalledWith('book-prompt-1');
      expect(ratingReminder.activePromptBookId()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
