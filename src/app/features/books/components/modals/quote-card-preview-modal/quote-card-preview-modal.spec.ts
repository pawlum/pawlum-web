import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Book } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { QUOTE_CARD_DIMENSIONS } from '../../../utils/quote-card-export.utils';
import { QuoteCardPreviewModalComponent } from './quote-card-preview-modal';

describe('QuoteCardPreviewModalComponent', () => {
  let fixture: ComponentFixture<QuoteCardPreviewModalComponent>;

  const sampleBook: Book = {
    id: 'book-1',
    title: 'Dune',
    author: 'Frank Herbert',
    status: 'reading',
    formats: ['physical'],
    currentPage: 120,
    totalPages: 500,
    genre: ['Sci-Fi'],
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const sampleAnnotation: ReadingAnnotation = {
    id: 'ann-1',
    bookId: 'book-1',
    type: 'quote',
    content: 'El miedo es el asesino de la mente.',
    pageNumber: 42,
    chapter: 'Cap. 2',
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  };

  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    clearRect: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn((text: string) => ({ width: text.length * 10 })),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arcTo: vi.fn(),
    clip: vi.fn(),
    drawImage: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  } as unknown as CanvasRenderingContext2D;

  beforeEach(async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) =>
      cb(new Blob(['png'], { type: 'image/png' }))
    );
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:quote-card');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    await TestBed.configureTestingModule({
      imports: [QuoteCardPreviewModalComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(QuoteCardPreviewModalComponent);
    fixture.componentRef.setInput('book', sampleBook);
    fixture.componentRef.setInput('annotation', sampleAnnotation);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders all 4 style options and 3 aspect ratios', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="quote-card-style-editorial-light"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="quote-card-style-editorial-dark"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="quote-card-style-cover-tint"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="quote-card-style-warm-paper"]')).not.toBeNull();

    expect(el.querySelector('[data-testid="quote-card-ratio-1:1"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="quote-card-ratio-4:5"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="quote-card-ratio-9:16"]')).not.toBeNull();
  });

  it('updates canvas dimensions when aspect ratio is switched', () => {
    const el: HTMLElement = fixture.nativeElement;
    const canvas = el.querySelector(
      '[data-testid="quote-card-preview-canvas"]'
    ) as HTMLCanvasElement;

    expect(canvas.width).toBe(QUOTE_CARD_DIMENSIONS['4:5'].width);
    expect(canvas.height).toBe(QUOTE_CARD_DIMENSIONS['4:5'].height);

    const storyBtn = el.querySelector('[data-testid="quote-card-ratio-9:16"]') as HTMLButtonElement;
    storyBtn.click();
    fixture.detectChanges();

    expect(canvas.width).toBe(QUOTE_CARD_DIMENSIONS['9:16'].width);
    expect(canvas.height).toBe(QUOTE_CARD_DIMENSIONS['9:16'].height);
  });

  it('triggers PNG download when Download button is clicked', async () => {
    const el: HTMLElement = fixture.nativeElement;
    const downloadBtn = el.querySelector(
      '[data-testid="quote-card-download-btn"]'
    ) as HTMLButtonElement;
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    try {
      downloadBtn.click();
      fixture.detectChanges();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(clickSpy).toHaveBeenCalledTimes(1);
        expect(downloadBtn.disabled).toBe(false);
      });
    } finally {
      clickSpy.mockRestore();
    }
  });

  it('emits closed on Escape key and close button click', () => {
    vi.useFakeTimers();
    try {
      const el: HTMLElement = fixture.nativeElement;
      const closedSpy = vi.fn();
      fixture.componentInstance.closed.subscribe(closedSpy);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(closedSpy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(1);

      const closeBtn = el.querySelector('[data-testid="quote-card-close"]') as HTMLButtonElement;
      closeBtn.click();
      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
