import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
import { UiStateService } from '@core/services/ui-state.service';
import { Book } from '@domain/books/models/book.model';
import { EbookFileRecord } from '@domain/books/models/ebook.model';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { EbookConversionError, EbookConversionResult } from '../../models/ebook-converter.model';
import { EbookConverterService } from '../../services/ebook-converter.service';
import { EbookConverterModalComponent } from './ebook-converter-modal';

function createBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'Dune',
    author: 'Frank Herbert',
    status: 'reading',
    totalPages: 688,
    currentPage: 120,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    ebook: {
      format: 'epub',
      fileName: 'dune.epub',
      sizeBytes: 102400,
      uploadedAt: '2026-01-01T00:00:00.000Z',
      estimatedPages: 500,
      progressFraction: 0.42,
      lastCfi: 'epubcfi(/6/4!/4/2)',
    },
    ...overrides,
  };
}

describe('EbookConverterModalComponent', () => {
  let fixture: ComponentFixture<EbookConverterModalComponent>;
  let convertMock: ReturnType<typeof vi.fn>;
  let getFileMock: ReturnType<typeof vi.fn>;
  let saveFileMock: ReturnType<typeof vi.fn>;
  let updateBookMock: ReturnType<typeof vi.fn>;
  let confirmMock: ReturnType<typeof vi.fn>;
  let navigateMock: ReturnType<typeof vi.fn>;
  let toastMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    convertMock = vi.fn();
    getFileMock = vi.fn();
    saveFileMock = vi.fn().mockResolvedValue(undefined);
    updateBookMock = vi.fn().mockResolvedValue(undefined);
    confirmMock = vi.fn().mockResolvedValue(true);
    navigateMock = vi.fn().mockResolvedValue(true);
    toastMock = vi.fn();

    await TestBed.configureTestingModule({
      imports: [EbookConverterModalComponent],
      providers: [
        { provide: EbookConverterService, useValue: { convert: convertMock } },
        {
          provide: EbookStorageService,
          useValue: { getFile: getFileMock, saveFile: saveFileMock },
        },
        { provide: BooksService, useValue: { update: updateBookMock } },
        {
          provide: ConfirmDialogService,
          useValue: { confirm: confirmMock, activeDialog: () => null },
        },
        {
          provide: Router,
          useValue: { navigate: navigateMock },
        },
        {
          provide: UiStateService,
          useValue: {
            acquireScrollLock: vi.fn(),
            releaseScrollLock: vi.fn(),
            showToast: toastMock,
          },
        },
      ],
    }).compileComponents();
  });

  function mount(book: Book): void {
    fixture = TestBed.createComponent(EbookConverterModalComponent);
    fixture.componentRef.setInput('book', book);
    fixture.detectChanges();
  }

  it('shows PDF exclusion notice and navigates to reader when source is PDF', () => {
    const pdfBook = createBook({
      ebook: {
        format: 'pdf',
        fileName: 'manual.pdf',
        sizeBytes: 2048,
        uploadedAt: '2026-01-01T00:00:00.000Z',
      },
    });
    mount(pdfBook);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="converter-pdf-notice"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="converter-start-btn"]')).toBeNull();

    const openBtn = el.querySelector<HTMLButtonElement>(
      '[data-testid="converter-open-reader-btn"]'
    );
    expect(openBtn).not.toBeNull();
    openBtn?.click();

    expect(navigateMock).toHaveBeenCalledWith(['/reader', 'book-1']);
  });

  it('converts linked EPUB, shows download/replace buttons, and replaces preserving totalPages/currentPage while clearing lastCfi', async () => {
    const book = createBook();
    const record: EbookFileRecord = {
      bookId: book.id,
      fileName: 'dune.epub',
      mimeType: 'application/epub+zip',
      format: 'epub',
      sizeBytes: 1024,
      uploadedAt: '2026-01-01T00:00:00.000Z',
      blob: new Blob(['fake epub'], { type: 'application/epub+zip' }),
    };
    const converted: EbookConversionResult = {
      blob: new Blob(['converted pdf'], { type: 'application/pdf' }),
      fileName: 'dune.pdf',
      mimeType: 'application/pdf',
      targetFormat: 'pdf',
      sizeBytes: 2048,
      durationMs: 120,
    };
    getFileMock.mockResolvedValue(record);
    convertMock.mockResolvedValue(converted);

    mount(book);
    const el = fixture.nativeElement as HTMLElement;
    const replacedEvents: Book[] = [];
    fixture.componentInstance.replaced.subscribe((b) => replacedEvents.push(b));

    const pdfTargetBtn = el.querySelector<HTMLButtonElement>(
      '[data-testid="converter-target-pdf"]'
    );
    expect(pdfTargetBtn).not.toBeNull();
    pdfTargetBtn?.click();
    fixture.detectChanges();

    expect(el.querySelector('#converter-modal-pdf-size')).not.toBeNull();

    const startBtn = el.querySelector<HTMLButtonElement>('[data-testid="converter-start-btn"]');
    startBtn?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(convertMock).toHaveBeenCalledOnce();
    expect(el.querySelector('[data-testid="converter-modal-result"]')).not.toBeNull();

    const replaceBtn = el.querySelector<HTMLButtonElement>('[data-testid="converter-replace-btn"]');
    replaceBtn?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(confirmMock).toHaveBeenCalledOnce();
    expect(saveFileMock).toHaveBeenCalledOnce();
    expect(updateBookMock).toHaveBeenCalledOnce();

    const updatedArg = updateBookMock.mock.calls[0][1] as Book;
    expect(updatedArg.totalPages).toBe(688);
    expect(updatedArg.currentPage).toBe(120);
    expect(updatedArg.ebook?.format).toBe('pdf');
    expect(updatedArg.ebook?.fileName).toBe('dune.pdf');
    expect(updatedArg.ebook?.progressFraction).toBe(0.42);
    expect(updatedArg.ebook?.lastCfi).toBeUndefined();
    expect(replacedEvents).toHaveLength(1);
    expect(toastMock).toHaveBeenCalledOnce();
  });

  it('shows localized error message when conversion throws DRM_PROTECTED', async () => {
    const book = createBook();
    getFileMock.mockResolvedValue({
      bookId: book.id,
      fileName: 'dune.epub',
      mimeType: 'application/epub+zip',
      format: 'epub',
      sizeBytes: 1024,
      uploadedAt: '2026-01-01T00:00:00.000Z',
      blob: new Blob(['drm'], { type: 'application/epub+zip' }),
    });
    convertMock.mockRejectedValue(new EbookConversionError('DRM_PROTECTED', 'DRM detected'));

    mount(book);
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('[data-testid="converter-start-btn"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const errorEl = el.querySelector('[data-testid="converter-modal-error"]');
    expect(errorEl).not.toBeNull();
    expect(errorEl?.textContent?.toLowerCase()).toContain('drm');
  });

  it('shows error when linked binary file is missing from storage', async () => {
    getFileMock.mockResolvedValue(null);
    mount(createBook());
    const el = fixture.nativeElement as HTMLElement;

    el.querySelector<HTMLButtonElement>('[data-testid="converter-start-btn"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="converter-modal-error"]')).not.toBeNull();
    expect(convertMock).not.toHaveBeenCalled();
  });

  it('emits closed on Escape key press', () => {
    mount(createBook());
    let closedCount = 0;
    fixture.componentInstance.closed.subscribe(() => {
      closedCount++;
    });

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closedCount).toBe(1);
  });
});
