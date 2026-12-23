import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { Book } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { QuoteRecallWidgetComponent } from './quote-recall-widget';

describe('QuoteRecallWidgetComponent', () => {
  const sampleBook: Book = {
    id: 'book-1',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 650,
    currentPage: 120,
    status: 'reading',
    ebook: {
      fileName: 'dune.epub',
      format: 'epub',
      sizeBytes: 1024,
      uploadedAt: '2026-01-01T00:00:00.000Z',
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const quoteAnnotation: ReadingAnnotation = {
    id: 'ann-1',
    bookId: 'book-1',
    type: 'quote',
    content: 'Fear is the mind-killer.',
    commentary: 'Bene Gesserit litany',
    pageNumber: 42,
    cfi: 'epubcfi(/6/4!/4/2)',
    favorite: true,
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  };

  const noteAnnotation: ReadingAnnotation = {
    id: 'ann-2',
    bookId: 'book-1',
    type: 'note',
    content: 'Check ecological themes in chapter 3.',
    pageNumber: 88,
    createdAt: '2026-01-03T00:00:00.000Z',
    updatedAt: '2026-01-03T00:00:00.000Z',
  };

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [QuoteRecallWidgetComponent],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renders the recall entry, book info, and emits openBook, openInReader, and exportQuoteCard', () => {
    const fixture = TestBed.createComponent(QuoteRecallWidgetComponent);
    fixture.componentRef.setInput('candidates', [quoteAnnotation]);
    fixture.componentRef.setInput('books', [sampleBook]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="quote-recall-widget"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="quote-recall-content"]')?.textContent).toContain(
      'Fear is the mind-killer.'
    );
    expect(host.querySelector('[data-testid="quote-recall-book-title"]')?.textContent).toContain(
      'Dune'
    );
    expect(host.querySelector('[data-testid="quote-recall-location"]')?.textContent).toContain(
      'p. 42'
    );

    const shuffleBtn = host.querySelector(
      '[data-testid="quote-recall-shuffle-btn"]'
    ) as HTMLButtonElement;
    expect(shuffleBtn.disabled).toBe(true);

    const openBookSpy = vi.fn();
    const openReaderSpy = vi.fn();
    const exportSpy = vi.fn();
    fixture.componentInstance.openBook.subscribe(openBookSpy);
    fixture.componentInstance.openInReader.subscribe(openReaderSpy);
    fixture.componentInstance.exportQuoteCard.subscribe(exportSpy);

    (host.querySelector('[data-testid="quote-recall-open-book-btn"]') as HTMLButtonElement).click();
    expect(openBookSpy).toHaveBeenCalledWith(sampleBook);

    (
      host.querySelector('[data-testid="quote-recall-open-reader-btn"]') as HTMLButtonElement
    ).click();
    expect(openReaderSpy).toHaveBeenCalledWith({
      book: sampleBook,
      cfi: 'epubcfi(/6/4!/4/2)',
    });

    (host.querySelector('[data-testid="quote-recall-export-btn"]') as HTMLButtonElement).click();
    expect(exportSpy).toHaveBeenCalledWith({
      annotation: quoteAnnotation,
      book: sampleBook,
    });
  });

  it('shuffles to a different annotation without repeating the current one when multiple exist', () => {
    const fixture = TestBed.createComponent(QuoteRecallWidgetComponent);
    fixture.componentRef.setInput('candidates', [quoteAnnotation, noteAnnotation]);
    fixture.componentRef.setInput('books', [sampleBook]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const shuffleBtn = host.querySelector(
      '[data-testid="quote-recall-shuffle-btn"]'
    ) as HTMLButtonElement;
    expect(shuffleBtn.disabled).toBe(false);

    const initialText =
      host.querySelector('[data-testid="quote-recall-content"]')?.textContent?.trim() ?? '';
    shuffleBtn.click();
    fixture.detectChanges();

    const nextText =
      host.querySelector('[data-testid="quote-recall-content"]')?.textContent?.trim() ?? '';
    expect(nextText).not.toBe(initialText);
    expect([quoteAnnotation.content, noteAnnotation.content]).toContain(nextText);
  });

  it('honors adaptiveCoverTint preference for book tinting', () => {
    const appPreferences = TestBed.inject(AppPreferencesService);
    const fixture = TestBed.createComponent(QuoteRecallWidgetComponent);
    fixture.componentRef.setInput('candidates', [quoteAnnotation]);
    fixture.componentRef.setInput('books', [sampleBook]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const article = host.querySelector('[data-testid="quote-recall-widget"]') as HTMLElement;
    expect(article.getAttribute('data-book-tint-active')).toBe('true');

    appPreferences.updatePreferences({ adaptiveCoverTint: false });
    fixture.detectChanges();
    expect(article.getAttribute('data-book-tint-active')).toBeNull();
  });

  it('uses symmetrical grid action layout with full-width primary CTA when 3 buttons are shown', () => {
    const fixture = TestBed.createComponent(QuoteRecallWidgetComponent);
    fixture.componentRef.setInput('candidates', [quoteAnnotation]);
    fixture.componentRef.setInput('books', [sampleBook]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const actions = host.querySelector('[data-testid="quote-recall-actions"]') as HTMLElement;
    expect(actions).not.toBeNull();
    expect(actions.className).toContain('grid');
    expect(actions.className).toContain('grid-cols-2');
    expect(actions.className).toContain('sm:flex');

    const exportBtn = host.querySelector('[data-testid="quote-recall-export-btn"]') as HTMLElement;
    expect(exportBtn.classList.contains('col-span-2')).toBe(true);
    expect(exportBtn.className).toContain('min-h-11');

    // With 2 buttons (no cfi/ebook), primary CTA stays half-width in the 2-column grid
    fixture.componentRef.setInput('candidates', [noteAnnotation]);
    fixture.detectChanges();
    const updatedExportBtn = host.querySelector(
      '[data-testid="quote-recall-export-btn"]'
    ) as HTMLElement;
    expect(updatedExportBtn.classList.contains('col-span-2')).toBe(false);
    expect(host.querySelector('[data-testid="quote-recall-open-reader-btn"]')).toBeNull();
  });
});
