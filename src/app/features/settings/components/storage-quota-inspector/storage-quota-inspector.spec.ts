import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ConfirmDialogService } from '../../../../core/services/confirm-dialog.service';
import { EbookFileInfo } from '@domain/books/models/ebook.model';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { StorageBreakdownSummary } from '../../models/data-portability.model';
import { DataPortabilityService } from '../../services/data-portability.service';
import { StorageQuotaInspectorComponent } from './storage-quota-inspector';

function makeSummary(overrides: Partial<StorageBreakdownSummary> = {}): StorageBreakdownSummary {
  return {
    engine: 'indexeddb',
    persistenceStatus: 'best-effort',
    indexedDbInfo: {
      dbName: 'bookstackDB',
      version: 2,
      objectStoresCount: 3,
    },
    totalBookstackBytes: 1000,
    booksMetadataBytes: 400,
    coversBase64Bytes: 300,
    readingLogsBytes: 200,
    preferencesBytes: 100,
    booksCount: 5,
    coversCount: 2,
    readingLogsCount: 12,
    browserUsageBytes: 2048,
    browserQuotaBytes: 10 * 1024 * 1024,
    healthStatus: 'healthy',
    ...overrides,
  };
}

describe('StorageQuotaInspectorComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [StorageQuotaInspectorComponent],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('should format bytes cleanly across B, KB, and MB', () => {
    const fixture = TestBed.createComponent(StorageQuotaInspectorComponent);
    fixture.componentRef.setInput('breakdown', makeSummary());
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.formatBytes(0)).toBe('0 B');
    expect(component.formatBytes(512)).toBe('512 B');
    expect(component.formatBytes(1536)).toBe('1.5 KB');
    expect(component.formatBytes(2.5 * 1024 * 1024)).toBe('2.5 MB');
  });

  it('should render proportional segment widths and handle zero total safely', () => {
    const fixture = TestBed.createComponent(StorageQuotaInspectorComponent);
    fixture.componentRef.setInput('breakdown', makeSummary());
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const segMeta = root.querySelector('[data-testid="storage-segment-metadata"]') as HTMLElement;
    const segCovers = root.querySelector('[data-testid="storage-segment-covers"]') as HTMLElement;
    const segLogs = root.querySelector('[data-testid="storage-segment-logs"]') as HTMLElement;
    const segPrefs = root.querySelector(
      '[data-testid="storage-segment-preferences"]'
    ) as HTMLElement;

    expect(segMeta.style.width).toBe('40%');
    expect(segCovers.style.width).toBe('30%');
    expect(segLogs.style.width).toBe('20%');
    expect(segPrefs.style.width).toBe('10%');

    fixture.componentRef.setInput(
      'breakdown',
      makeSummary({
        totalBookstackBytes: 0,
        booksMetadataBytes: 0,
        coversBase64Bytes: 0,
        readingLogsBytes: 0,
        preferencesBytes: 0,
      })
    );
    fixture.detectChanges();

    expect(segMeta.style.width).toBe('0%');
    expect(segCovers.style.width).toBe('0%');
  });

  it('should render active storage engine badge for indexeddb and localstorage', () => {
    const fixture = TestBed.createComponent(StorageQuotaInspectorComponent);
    fixture.componentRef.setInput('breakdown', makeSummary({ engine: 'indexeddb' }));
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const engineBadge = root.querySelector('[data-testid="storage-engine-badge"]') as HTMLElement;
    expect(engineBadge.textContent).toContain('IndexedDB');

    fixture.componentRef.setInput('breakdown', makeSummary({ engine: 'localstorage' }));
    fixture.detectChanges();
    expect(engineBadge.textContent).toContain('LocalStorage (respaldo)');
  });

  it('should apply health status badge classes for healthy, moderate, and near-limit', () => {
    const fixture = TestBed.createComponent(StorageQuotaInspectorComponent);
    fixture.componentRef.setInput('breakdown', makeSummary({ healthStatus: 'healthy' }));
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const healthBadge = root.querySelector('[data-testid="storage-health-badge"]') as HTMLElement;
    expect(healthBadge.className).toContain('emerald');
    expect(healthBadge.textContent?.trim()).toBe('Saludable');

    fixture.componentRef.setInput('breakdown', makeSummary({ healthStatus: 'moderate' }));
    fixture.detectChanges();
    expect(healthBadge.className).toContain('amber');
    expect(healthBadge.textContent?.trim()).toBe('Moderado');

    fixture.componentRef.setInput('breakdown', makeSummary({ healthStatus: 'near-limit' }));
    fixture.detectChanges();
    expect(healthBadge.className).toContain('rose');
    expect(healthBadge.textContent?.trim()).toBe('Cerca del límite');
  });

  it('should display browser quota or fallback text and emit refreshRequested on click', () => {
    const fixture = TestBed.createComponent(StorageQuotaInspectorComponent);
    fixture.componentRef.setInput('breakdown', makeSummary());
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const quotaEl = root.querySelector('[data-testid="storage-browser-quota"]') as HTMLElement;
    expect(quotaEl.textContent?.trim()).toBe('2.0 KB / 10.0 MB');

    fixture.componentRef.setInput(
      'breakdown',
      makeSummary({ browserUsageBytes: null, browserQuotaBytes: null })
    );
    fixture.detectChanges();
    expect(quotaEl.textContent?.trim()).toBe('No disponible');

    let refreshCount = 0;
    fixture.componentInstance.refreshRequested.subscribe(() => {
      refreshCount++;
    });

    const refreshBtn = root.querySelector(
      '[data-testid="storage-refresh-btn"]'
    ) as HTMLButtonElement;
    refreshBtn.click();
    expect(refreshCount).toBe(1);
  });

  it('should render persistence badge, IndexedDB diagnostics, and handle persistent storage request', async () => {
    const portabilityService = TestBed.inject(DataPortabilityService);
    const persistSpy = vi
      .spyOn(portabilityService, 'requestPersistentStorage')
      .mockResolvedValue('persisted');

    const fixture = TestBed.createComponent(StorageQuotaInspectorComponent);
    fixture.componentRef.setInput('breakdown', makeSummary({ persistenceStatus: 'best-effort' }));
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const badge = root.querySelector('[data-testid="storage-persistence-badge"]') as HTMLElement;
    expect(badge.textContent).toContain('Mejor esfuerzo');

    const diagnostics = root.querySelector(
      '[data-testid="storage-indexeddb-diagnostics"]'
    ) as HTMLElement;
    expect(diagnostics.textContent).toContain('bookstackDB');
    expect(diagnostics.textContent).toContain('v2');
    expect(diagnostics.textContent).toContain('3 almacenes');

    let refreshCount = 0;
    fixture.componentInstance.refreshRequested.subscribe(() => {
      refreshCount++;
    });

    const persistBtn = root.querySelector(
      '[data-testid="request-persistent-storage-btn"]'
    ) as HTMLButtonElement;
    expect(persistBtn).not.toBeNull();
    persistBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(persistSpy).toHaveBeenCalledTimes(1);
    expect(refreshCount).toBe(1);

    const feedback = root.querySelector(
      '[data-testid="storage-persistence-feedback"]'
    ) as HTMLElement;
    expect(feedback.textContent).toContain('Almacenamiento protegido');

    fixture.componentRef.setInput('breakdown', makeSummary({ persistenceStatus: 'persisted' }));
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="request-persistent-storage-btn"]')).toBeNull();
    expect(badge.textContent).toContain('Protegido contra borrado');
  });

  it('should list stored eBooks sorted by size descending and delete file only on confirmation', async () => {
    const ebookEntries = new Map<string, EbookFileInfo>([
      [
        'book-small',
        {
          bookId: 'book-small',
          format: 'epub',
          fileName: 'small.epub',
          mimeType: 'application/epub+zip',
          sizeBytes: 1024,
          uploadedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      [
        'book-large',
        {
          bookId: 'book-large',
          format: 'cbz',
          fileName: 'large.cbz',
          mimeType: 'application/vnd.comicbook+zip',
          sizeBytes: 5 * 1024 * 1024,
          uploadedAt: '2026-01-02T00:00:00.000Z',
        },
      ],
    ]);

    const ebookStorage = TestBed.inject(EbookStorageService);
    vi.spyOn(ebookStorage, 'ensureInitialized').mockResolvedValue(undefined);
    ebookStorage.ebookIndex.set(ebookEntries);

    const detachSpy = vi
      .spyOn(ebookStorage, 'detachFromBook')
      .mockImplementation(async (bookId) => {
        const next = new Map(ebookStorage.ebookIndex());
        next.delete(bookId);
        ebookStorage.ebookIndex.set(next);
      });

    const booksService = TestBed.inject(BooksService);
    vi.spyOn(booksService, 'books').mockReturnValue([
      {
        id: 'book-small',
        title: 'Small Novel',
        author: 'Author A',
        status: 'reading',
        format: 'ebook',
        currentPage: 10,
        totalPages: 100,
        notes: '',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'book-large',
        title: 'Large Monograph',
        author: 'Author B',
        status: 'pending',
        format: 'ebook',
        currentPage: 0,
        totalPages: 500,
        notes: '',
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    ]);

    const confirmService = TestBed.inject(ConfirmDialogService);
    const confirmSpy = vi.spyOn(confirmService, 'confirm').mockResolvedValue(true);

    const fixture = TestBed.createComponent(StorageQuotaInspectorComponent);
    fixture.componentRef.setInput('breakdown', makeSummary());
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="storage-card-ebooks"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="ebook-manager-count"]')?.textContent?.trim()).toBe(
      '2'
    );

    const toggleBtn = root.querySelector(
      '[data-testid="toggle-ebook-manager-btn"]'
    ) as HTMLButtonElement;
    toggleBtn.click();
    fixture.detectChanges();

    const rows = Array.from(root.querySelectorAll('[data-testid^="ebook-storage-row-"]'));
    expect(rows).toHaveLength(2);
    expect(rows[0].getAttribute('data-testid')).toBe('ebook-storage-row-book-large');
    expect(rows[1].getAttribute('data-testid')).toBe('ebook-storage-row-book-small');

    const largeLink = root.querySelector(
      '[data-testid="ebook-storage-book-link-book-large"]'
    ) as HTMLAnchorElement;
    expect(largeLink).not.toBeNull();
    expect(largeLink.textContent).toContain('Large Monograph');
    expect(largeLink.getAttribute('href')).toBe('/books?bookId=book-large');
    expect(largeLink.getAttribute('aria-label')).toContain('Large Monograph');

    const smallLink = root.querySelector(
      '[data-testid="ebook-storage-book-link-book-small"]'
    ) as HTMLAnchorElement;
    expect(smallLink.getAttribute('href')).toBe('/books?bookId=book-small');

    let refreshCount = 0;
    fixture.componentInstance.refreshRequested.subscribe(() => {
      refreshCount++;
    });

    const deleteLargeBtn = root.querySelector(
      '[data-testid="delete-ebook-file-book-large"]'
    ) as HTMLButtonElement;
    expect(deleteLargeBtn.textContent?.trim()).toBe('Eliminar');
    expect(deleteLargeBtn.getAttribute('title')).toBe('Eliminar solo archivo eBook');
    expect(deleteLargeBtn.getAttribute('aria-label')).toContain('Large Monograph');
    deleteLargeBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(detachSpy).toHaveBeenCalledWith('book-large');
    expect(refreshCount).toBe(1);
    expect(root.querySelector('[data-testid="ebook-delete-feedback"]')).not.toBeNull();
    expect(root.querySelectorAll('[data-testid^="ebook-storage-row-"]')).toHaveLength(1);
  });
});
