import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { UiStateService } from '@core/services/ui-state.service';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { EreaderImportError, EreaderImportPreview } from '../../models/ereader-import.model';
import { EreaderImportService } from '../../services/ereader-import.service';
import { EreaderImportModalComponent } from './ereader-import-modal';

function makePreview(): EreaderImportPreview {
  return {
    sourceKind: 'koreader-lua',
    fileName: 'metadata.dune.lua',
    items: [
      {
        id: 'koreader-lua-1',
        imported: {
          sourceKind: 'koreader-lua',
          sourceFileName: 'metadata.dune.lua',
          title: 'Dune',
          author: 'Frank Herbert',
          totalPages: 500,
          currentPage: 300,
          percentFinished: 0.6,
          annotations: [
            { type: 'quote', text: 'Existing quote' },
            { type: 'quote', text: 'New quote' },
          ],
        },
        match: {
          bookId: 'book-1',
          title: 'Dune',
          author: 'Frank Herbert',
          reason: 'isbn',
          score: 1,
        },
        action: 'link',
        newAnnotations: [{ type: 'quote', text: 'New quote' }],
        duplicateAnnotationCount: 1,
      },
    ],
    totalAnnotations: 2,
    totalDuplicates: 1,
    matchedCount: 1,
    unmatchedCount: 0,
    warnings: [],
  };
}

describe('EreaderImportModalComponent', () => {
  let fixture: ComponentFixture<EreaderImportModalComponent>;
  let component: EreaderImportModalComponent;
  let i18n: I18nService;

  const libraryBooks = signal<Book[]>([
    {
      id: 'book-1',
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 500,
      currentPage: 100,
      status: 'reading',
      format: 'ebook',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ]);

  const uiStateMock = {
    acquireScrollLock: vi.fn(),
    releaseScrollLock: vi.fn(),
  };

  const ereaderImportMock = {
    parseFiles: vi.fn(),
    commitImport: vi.fn(),
    cancelActiveParsing: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [EreaderImportModalComponent],
      providers: [
        { provide: UiStateService, useValue: uiStateMock },
        { provide: BooksService, useValue: { books: libraryBooks } },
        { provide: EreaderImportService, useValue: ereaderImportMock },
      ],
    }).compileComponents();

    i18n = TestBed.inject(I18nService);
    i18n.setLocale('es');

    fixture = TestBed.createComponent(EreaderImportModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('acquires scroll lock on init, renders local privacy callout, and releases on destroy', () => {
    expect(uiStateMock.acquireScrollLock).toHaveBeenCalledTimes(1);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="ereader-privacy-callout"]')).toBeTruthy();
    const fileInput = el.querySelector(
      '[data-testid="ereader-import-file-input"]'
    ) as HTMLInputElement;
    expect(fileInput.id).toBe('ereader-import-file-input');
    expect(fileInput.name).toBe('ereaderImportFiles');

    fixture.destroy();
    expect(uiStateMock.releaseScrollLock).toHaveBeenCalledTimes(1);
  });

  it('transitions from file selection to dry-run preview and commits changes', async () => {
    const preview = makePreview();
    ereaderImportMock.parseFiles.mockResolvedValueOnce(preview);
    ereaderImportMock.commitImport.mockResolvedValueOnce({
      booksCreated: 0,
      booksUpdated: 1,
      annotationsImported: 1,
      duplicatesSkipped: 1,
    });

    const completedSpy = vi.fn();
    component.importCompleted.subscribe(completedSpy);

    const file = new File(['return {}'], 'metadata.dune.lua', { type: 'text/plain' });
    await component.processFiles([file]);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="ereader-import-preview"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="ereader-summary-books"]')?.textContent).toContain('1');
    expect(
      el.querySelector('[data-testid="ereader-summary-new-annotations"]')?.textContent
    ).toContain('1');
    expect(el.querySelector('[data-testid="ereader-summary-duplicates"]')?.textContent).toContain(
      '1'
    );

    const commitBtn = el.querySelector('[data-testid="ereader-commit-btn"]') as HTMLButtonElement;
    commitBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(ereaderImportMock.commitImport).toHaveBeenCalledTimes(1);
    expect(completedSpy).toHaveBeenCalledWith({
      booksCreated: 0,
      booksUpdated: 1,
      annotationsImported: 1,
      duplicatesSkipped: 1,
    });
    expect(el.querySelector('[data-testid="ereader-import-done"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="ereader-done-updated"]')?.textContent).toContain('1');
  });

  it('updates summary counts and disables commit when all rows are set to skip', async () => {
    ereaderImportMock.parseFiles.mockResolvedValueOnce(makePreview());
    await component.processFiles([new File(['return {}'], 'metadata.dune.lua')]);
    fixture.detectChanges();

    component.setRowSelection('koreader-lua-1', 'skip');
    fixture.detectChanges();

    expect(component.summaryStats().activeBooks).toBe(0);
    expect(component.summaryStats().newAnnotations).toBe(0);
    expect(component.canCommit()).toBe(false);

    component.setRowSelection('koreader-lua-1', 'create');
    fixture.detectChanges();

    expect(component.summaryStats().activeBooks).toBe(1);
    expect(component.summaryStats().newAnnotations).toBe(2);
    expect(component.canCommit()).toBe(true);
  });

  it('displays an accessible error banner when parsing fails', async () => {
    ereaderImportMock.parseFiles.mockRejectedValueOnce(
      new EreaderImportError('invalid-sqlite-header', 'Not a SQLite file')
    );

    await component.processFiles([new File(['bad'], 'KoboReader.sqlite')]);
    fixture.detectChanges();

    const banner = fixture.nativeElement.querySelector(
      '[data-testid="ereader-import-error-banner"]'
    ) as HTMLElement | null;
    expect(banner).not.toBeNull();
    expect(banner?.getAttribute('role')).toBe('alert');
    expect(banner?.textContent).toContain(i18n.t().settings.ereaderImport.errorInvalidSqlite);
  });
});
