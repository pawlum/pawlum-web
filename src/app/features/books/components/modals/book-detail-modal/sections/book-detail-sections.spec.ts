import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { vi } from 'vitest';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { BookDetailCoverRailComponent } from './book-detail-cover-rail/book-detail-cover-rail';
import { BookDetailMediaCardsComponent } from './book-detail-media-cards/book-detail-media-cards';
import { BookDetailMetadataBlockComponent } from './book-detail-metadata-block/book-detail-metadata-block';
import { BookDetailSessionsSectionComponent } from './book-detail-sessions-section/book-detail-sessions-section';

describe('book detail sections', () => {
  const book: Book = {
    id: 'book',
    title: 'Book',
    author: 'Author',
    totalPages: 200,
    currentPage: 50,
    status: 'reading',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    genre: ['Fantasy'],
    synopsis: 'A'.repeat(240),
  };
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [
        BookDetailCoverRailComponent,
        BookDetailMediaCardsComponent,
        BookDetailMetadataBlockComponent,
        BookDetailSessionsSectionComponent,
      ],
      providers: [{ provide: BooksService, useValue: { books: signal([book]) } }],
    })
  );

  it('displays progress and emits the reading log action', () => {
    const fixture = TestBed.createComponent(BookDetailCoverRailComponent);
    fixture.componentRef.setInput('book', book);
    const listener = vi.fn();
    fixture.componentInstance.logRequested.subscribe(listener);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('25%');
    const action = Array.from(root.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Registrar')
    );
    expect(action).toBeDefined();
    action?.click();
    expect(listener).toHaveBeenCalledOnce();
  });

  it('emits attachment actions from the media cards', () => {
    const fixture = TestBed.createComponent(BookDetailMediaCardsComponent);
    fixture.componentRef.setInput('book', book);
    const listener = vi.fn();
    fixture.componentInstance.attachEbook.subscribe(listener);
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-testid="detail-attach-ebook-btn"]')
      ?.click();
    expect(listener).toHaveBeenCalledOnce();
  });

  it('emits genre navigation and expands a long synopsis', () => {
    const fixture = TestBed.createComponent(BookDetailMetadataBlockComponent);
    fixture.componentRef.setInput('book', book);
    const listener = vi.fn();
    fixture.componentInstance.genreSelected.subscribe(listener);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    Array.from(root.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'Fantasy')
      ?.click();
    expect(listener).toHaveBeenCalledWith('Fantasy');
    root.querySelector<HTMLButtonElement>('[data-testid="detail-synopsis-toggle"]')?.click();
    fixture.detectChanges();
    expect(root.querySelector('.detail-synopsis-text')?.classList.contains('line-clamp-4')).toBe(
      false
    );
  });

  it('expands sessions and emits the selected log for editing', () => {
    const fixture = TestBed.createComponent(BookDetailSessionsSectionComponent);
    const logs: ReadingLog[] = ['a', 'b', 'c'].map((id) => ({
      id,
      bookId: book.id,
      date: '2026-01-01',
      createdAt: '2026-01-01',
      pagesRead: 1,
      timeSpentMinutes: 1,
    }));
    fixture.componentRef.setInput('bookLogs', logs);
    const listener = vi.fn();
    fixture.componentInstance.editRequested.subscribe(listener);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('#reading-sessions-list > div')).toHaveLength(2);
    root.querySelector<HTMLButtonElement>('[aria-controls="reading-sessions-list"]')?.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('#reading-sessions-list > div')).toHaveLength(3);
    root.querySelector<HTMLButtonElement>('#reading-sessions-list button')?.click();
    expect(listener).toHaveBeenCalledWith(logs[0]);
  });
});
