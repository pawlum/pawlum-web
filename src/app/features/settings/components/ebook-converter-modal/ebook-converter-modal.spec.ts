import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { BackgroundTaskService } from '@core/services/background-task.service';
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
  let convertMock: ReturnType<typeof vi.fn<EbookConverterService['convert']>>;
  let getFileMock: ReturnType<typeof vi.fn>;
  let saveFileMock: ReturnType<typeof vi.fn>;
  let updateBookMock: ReturnType<typeof vi.fn>;
  let confirmMock: ReturnType<typeof vi.fn>;
  let navigateMock: ReturnType<typeof vi.fn>;
  let toastMock: ReturnType<typeof vi.fn>;
  let reducedMotionSignal: ReturnType<typeof signal<'system' | 'reduce'>>;
  let converterService: EbookConverterService;
  let bgTasks: BackgroundTaskService;

  beforeEach(async () => {
    convertMock = vi.fn<EbookConverterService['convert']>();
    getFileMock = vi.fn();
    saveFileMock = vi.fn().mockResolvedValue(undefined);
    updateBookMock = vi.fn().mockResolvedValue(undefined);
    confirmMock = vi.fn().mockResolvedValue(true);
    navigateMock = vi.fn().mockResolvedValue(true);
    toastMock = vi.fn();
    reducedMotionSignal = signal<'system' | 'reduce'>('system');

    await TestBed.configureTestingModule({
      imports: [EbookConverterModalComponent],
      providers: [
        EbookConverterService,
        {
          provide: AppPreferencesService,
          useValue: {
            reducedMotion: reducedMotionSignal,
            backgroundTaskAutoDismiss: signal<'5s' | '10s' | 'manual'>('manual'),
            backgroundSystemNotifications: signal(false),
          },
        },
        {
          provide: EbookStorageService,
          useValue: { getFile: getFileMock, saveFile: saveFileMock },
        },
        {
          provide: BooksService,
          useValue: { update: updateBookMock, getById: vi.fn().mockResolvedValue(undefined) },
        },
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

    converterService = TestBed.inject(EbookConverterService);
    bgTasks = TestBed.inject(BackgroundTaskService);
    vi.spyOn(converterService, 'convert').mockImplementation(convertMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    document.documentElement.removeAttribute('data-reduced-motion');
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

  it('anchors modal as bottom-sheet on mobile and desktop and delays close animation', () => {
    vi.useFakeTimers();
    mount(createBook());
    const el = fixture.nativeElement as HTMLElement;
    const backdrop = el.querySelector<HTMLElement>(
      '[data-testid="ebook-converter-modal-backdrop"]'
    );
    const sheet = el.querySelector<HTMLElement>('[data-testid="ebook-converter-modal"]');

    expect(backdrop?.className).toContain('sheet-backdrop');
    expect(backdrop?.className).toContain('items-end');
    expect(backdrop?.className).toContain('justify-center');
    expect(backdrop?.className).not.toContain('sm:items-center');
    expect(sheet?.className).toContain('sheet-bottom');
    expect(sheet?.className).toContain('rounded-t-2xl');
    expect(sheet?.className).toContain('rounded-b-none');
    expect(sheet?.className).toContain('border-b-0');

    let closedCount = 0;
    fixture.componentInstance.closed.subscribe(() => {
      closedCount++;
    });

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(backdrop?.classList.contains('sheet-backdrop--closing')).toBe(true);
    expect(closedCount).toBe(0);

    vi.advanceTimersByTime(180);
    expect(closedCount).toBe(1);
  });

  it('closes immediately with zero delay when reducedMotion preference is active', () => {
    reducedMotionSignal.set('reduce');
    mount(createBook());
    let closedCount = 0;
    fixture.componentInstance.closed.subscribe(() => {
      closedCount++;
    });

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closedCount).toBe(1);
  });

  it('hides replace button and shows download-only notice for RTF conversion results', async () => {
    const book = createBook();
    getFileMock.mockResolvedValue({
      bookId: book.id,
      fileName: 'dune.epub',
      mimeType: 'application/epub+zip',
      format: 'epub',
      sizeBytes: 1024,
      uploadedAt: '2026-01-01T00:00:00.000Z',
      blob: new Blob(['fake epub'], { type: 'application/epub+zip' }),
    });
    convertMock.mockResolvedValue({
      blob: new Blob(['{\\rtf1}'], { type: 'application/rtf' }),
      fileName: 'dune.rtf',
      mimeType: 'application/rtf',
      targetFormat: 'rtf',
      sizeBytes: 128,
      durationMs: 40,
    });

    mount(book);
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('[data-testid="converter-target-rtf"]')?.click();
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('[data-testid="converter-start-btn"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="converter-download-btn"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="converter-replace-btn"]')).toBeNull();
    expect(el.querySelector('[data-testid="converter-rtf-download-only-notice"]')).not.toBeNull();
  });

  it('replaces linked eBook seamlessly when target format is MOBI', async () => {
    const book = createBook();
    getFileMock.mockResolvedValue({
      bookId: book.id,
      fileName: 'dune.epub',
      mimeType: 'application/epub+zip',
      format: 'epub',
      sizeBytes: 1024,
      uploadedAt: '2026-01-01T00:00:00.000Z',
      blob: new Blob(['fake epub'], { type: 'application/epub+zip' }),
    });
    convertMock.mockResolvedValue({
      blob: new Blob(['mobi'], { type: 'application/x-mobipocket-ebook' }),
      fileName: 'dune.mobi',
      mimeType: 'application/x-mobipocket-ebook',
      targetFormat: 'mobi',
      sizeBytes: 512,
      durationMs: 55,
    });

    mount(book);
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('[data-testid="converter-target-mobi"]')?.click();
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('[data-testid="converter-start-btn"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('[data-testid="converter-replace-btn"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(saveFileMock).toHaveBeenCalledOnce();
    const updatedArg = updateBookMock.mock.calls[0][1] as Book;
    expect(updatedArg.ebook?.format).toBe('mobi');
    expect(updatedArg.ebook?.fileName).toBe('dune.mobi');
  });

  it('minimizes conversion to background without aborting and completes with panel actions', async () => {
    reducedMotionSignal.set('reduce');
    const book = createBook();
    getFileMock.mockResolvedValue({
      bookId: book.id,
      fileName: 'dune.epub',
      mimeType: 'application/epub+zip',
      format: 'epub',
      sizeBytes: 1024,
      uploadedAt: '2026-01-01T00:00:00.000Z',
      blob: new Blob(['fake epub'], { type: 'application/epub+zip' }),
    });

    let resolveConvert!: (res: EbookConversionResult) => void;
    let capturedSignal: AbortSignal | undefined;
    convertMock.mockImplementation(
      (_file: File, _opts: unknown, callbacks?: { signal?: AbortSignal }) =>
        new Promise<EbookConversionResult>((resolve) => {
          capturedSignal = callbacks?.signal;
          resolveConvert = resolve;
        })
    );

    mount(book);
    let closedCount = 0;
    fixture.componentInstance.closed.subscribe(() => {
      closedCount++;
    });

    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('[data-testid="converter-start-btn"]')?.click();
    fixture.detectChanges();
    await Promise.resolve();

    const minimizeBtn = el.querySelector<HTMLButtonElement>(
      '[data-testid="ebook-converter-minimize-btn"]'
    );
    expect(minimizeBtn).not.toBeNull();
    minimizeBtn?.click();
    fixture.detectChanges();

    expect(closedCount).toBe(1);
    expect(toastMock).toHaveBeenCalledOnce();
    expect(capturedSignal?.aborted).toBe(false);

    // Simulate modal destroyed while worker is still running
    fixture.destroy();
    expect(capturedSignal?.aborted).toBe(false);
    expect(bgTasks.activeCount()).toBe(1);

    resolveConvert({
      blob: new Blob(['mobi'], { type: 'application/x-mobipocket-ebook' }),
      fileName: 'dune.mobi',
      mimeType: 'application/x-mobipocket-ebook',
      targetFormat: 'mobi',
      sizeBytes: 512,
      durationMs: 60,
    });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(bgTasks.activeCount()).toBe(0);
    expect(bgTasks.tasks()[0]?.status).toBe('completed');
    expect(bgTasks.tasks()[0]?.actions?.map((a) => a.id)).toEqual(['download', 'replace']);
  });

  it('aborts active conversion when explicit Cancel button is clicked', async () => {
    const book = createBook();
    getFileMock.mockResolvedValue({
      bookId: book.id,
      fileName: 'dune.epub',
      mimeType: 'application/epub+zip',
      format: 'epub',
      sizeBytes: 1024,
      uploadedAt: '2026-01-01T00:00:00.000Z',
      blob: new Blob(['fake epub'], { type: 'application/epub+zip' }),
    });

    let capturedSignal: AbortSignal | undefined;
    convertMock.mockImplementation(
      (_file: File, _opts: unknown, callbacks?: { signal?: AbortSignal }) =>
        new Promise<EbookConversionResult>((_resolve, reject) => {
          capturedSignal = callbacks?.signal;
          callbacks?.signal?.addEventListener('abort', () => {
            reject(new EbookConversionError('CANCELLED', 'cancelled'));
          });
        })
    );

    mount(book);
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('[data-testid="converter-start-btn"]')?.click();
    fixture.detectChanges();
    await Promise.resolve();

    el.querySelector<HTMLButtonElement>('[data-testid="converter-modal-cancel-btn"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(capturedSignal?.aborted).toBe(true);
    expect(bgTasks.tasks()[0]?.status).toBe('cancelled');
    expect(el.querySelector('[data-testid="converter-modal-error"]')).not.toBeNull();
  });

  it('minimizes instead of aborting when Escape is pressed during conversion', async () => {
    reducedMotionSignal.set('reduce');
    const book = createBook();
    getFileMock.mockResolvedValue({
      bookId: book.id,
      fileName: 'dune.epub',
      mimeType: 'application/epub+zip',
      format: 'epub',
      sizeBytes: 1024,
      uploadedAt: '2026-01-01T00:00:00.000Z',
      blob: new Blob(['fake epub'], { type: 'application/epub+zip' }),
    });

    let capturedSignal: AbortSignal | undefined;
    convertMock.mockImplementation(
      (_file: File, _opts: unknown, callbacks?: { signal?: AbortSignal }) =>
        new Promise<EbookConversionResult>(() => {
          capturedSignal = callbacks?.signal;
        })
    );

    mount(book);
    let closedCount = 0;
    fixture.componentInstance.closed.subscribe(() => {
      closedCount++;
    });

    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('[data-testid="converter-start-btn"]')?.click();
    fixture.detectChanges();
    await Promise.resolve();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(closedCount).toBe(1);
    expect(capturedSignal?.aborted).toBe(false);
    expect(bgTasks.activeCount()).toBe(1);
  });
});
