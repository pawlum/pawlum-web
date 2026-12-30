import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CoverBlobService } from '@core/services/cover-blob.service';
import { UiStateService } from '@core/services/ui-state.service';
import { Book } from '@domain/books/models/book.model';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { parseEntityShareSnapshot } from '@shared/schemas/entity-share-snapshot.schema';
import { EntityShareModalComponent } from './entity-share-modal';

const SAMPLE_BOOK: Book = {
  id: 'book-share-1',
  title: 'Solaris',
  author: 'Stanislaw Lem',
  totalPages: 224,
  currentPage: 120,
  status: 'reading',
  rating: 4.5,
  synopsis: 'A scientist arrives on a station orbiting an oceanic planet.',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function setupTestBed(hasLocalEbook: boolean) {
  const ebookIndex = signal(
    hasLocalEbook
      ? new Map([
          [
            SAMPLE_BOOK.id,
            {
              bookId: SAMPLE_BOOK.id,
              fileName: 'solaris.epub',
              mimeType: 'application/epub+zip',
              format: 'epub' as const,
              sizeBytes: 128,
              uploadedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        ])
      : new Map()
  );

  const mockEbookStorage = {
    ebookIndex,
    hasFile: (id: string) => ebookIndex().has(id),
    getFile: vi.fn(async () =>
      hasLocalEbook
        ? {
            bookId: SAMPLE_BOOK.id,
            fileName: 'solaris.epub',
            mimeType: 'application/epub+zip',
            format: 'epub' as const,
            sizeBytes: 128,
            uploadedAt: '2026-01-01T00:00:00.000Z',
            blob: new Blob(['epub'], { type: 'application/epub+zip' }),
          }
        : null
    ),
  };

  const mockCoverBlobService = {
    getCoverRecord: vi.fn(async () => null),
  };

  const mockUiState = {
    acquireScrollLock: vi.fn(),
    releaseScrollLock: vi.fn(),
  };

  TestBed.configureTestingModule({
    imports: [EntityShareModalComponent],
    providers: [
      { provide: EbookStorageService, useValue: mockEbookStorage },
      { provide: CoverBlobService, useValue: mockCoverBlobService },
      { provide: UiStateService, useValue: mockUiState },
    ],
  });

  const fixture: ComponentFixture<EntityShareModalComponent> =
    TestBed.createComponent(EntityShareModalComponent);
  fixture.componentRef.setInput('mode', 'book');
  fixture.componentRef.setInput('book', SAMPLE_BOOK);
  fixture.detectChanges();
  return { fixture, mockUiState };
}

describe('EntityShareModalComponent', () => {
  const originalShare = navigator.share;
  const originalCanShare = navigator.canShare;
  const originalClipboard = navigator.clipboard;

  afterEach(() => {
    Object.defineProperty(navigator, 'share', {
      value: originalShare,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'canShare', {
      value: originalCanShare,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      configurable: true,
      writable: true,
    });
    vi.restoreAllMocks();
  });

  it('hides the eBook tab when the book has no attached local eBook', () => {
    const { fixture, mockUiState } = setupTestBed(false);
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('[data-testid="entity-share-tab-ebook"]')).toBeNull();
    expect(mockUiState.acquireScrollLock).toHaveBeenCalledTimes(1);

    fixture.destroy();
    expect(mockUiState.releaseScrollLock).toHaveBeenCalledTimes(1);
  });

  it('shows the eBook tab and non-dismissible legal notice when a local eBook exists', () => {
    const { fixture } = setupTestBed(true);
    const el: HTMLElement = fixture.nativeElement;

    const ebookTab = el.querySelector<HTMLButtonElement>('[data-testid="entity-share-tab-ebook"]');
    expect(ebookTab).not.toBeNull();
    ebookTab?.click();
    fixture.detectChanges();

    const legalNotice = el.querySelector('[data-testid="entity-share-ebook-legal-notice"]');
    expect(legalNotice).not.toBeNull();
    expect(legalNotice?.getAttribute('role')).toBe('note');
  });

  it('keeps synopsis off by default on summary tab until toggled', () => {
    const { fixture } = setupTestBed(false);
    const el: HTMLElement = fixture.nativeElement;

    el.querySelector<HTMLButtonElement>('[data-testid="entity-share-tab-summary"]')?.click();
    fixture.detectChanges();

    const preview = el.querySelector('[data-testid="entity-share-summary-preview"]');
    expect(preview?.textContent).toContain('Solaris');
    expect(preview?.textContent).not.toContain('oceanic planet');

    const toggle = el.querySelector<HTMLInputElement>(
      '[data-testid="entity-share-toggle-synopsis"]'
    );
    expect(toggle).not.toBeNull();
    if (toggle) {
      toggle.checked = true;
      toggle.dispatchEvent(new Event('change'));
    }
    fixture.detectChanges();

    expect(preview?.textContent).toContain('oceanic planet');
  });

  it('hides native share and promotes Download on snapshot and eBook tabs when MIME is blocked', () => {
    Object.defineProperty(navigator, 'share', {
      value: vi.fn().mockResolvedValue(undefined),
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'canShare', {
      value: vi.fn((data?: ShareData) => data?.files?.[0]?.type === 'image/png'),
      configurable: true,
      writable: true,
    });

    const { fixture } = setupTestBed(true);
    const el: HTMLElement = fixture.nativeElement;

    el.querySelector<HTMLButtonElement>('[data-testid="entity-share-tab-snapshot"]')?.click();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="entity-share-snapshot-share-btn"]')).toBeNull();
    const snapshotDownload = el.querySelector<HTMLButtonElement>(
      '[data-testid="entity-share-snapshot-download-btn"]'
    );
    expect(snapshotDownload?.className).toContain('bg-accent');
    expect(el.querySelector('[data-testid="entity-share-snapshot-copy-btn"]')).not.toBeNull();

    el.querySelector<HTMLButtonElement>('[data-testid="entity-share-tab-ebook"]')?.click();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="entity-share-ebook-share-btn"]')).toBeNull();
    const ebookDownload = el.querySelector<HTMLButtonElement>(
      '[data-testid="entity-share-ebook-download-btn"]'
    );
    expect(ebookDownload?.className).toContain('bg-accent');
  });

  it('copies valid Zod-parseable snapshot JSON and shows positive feedback', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    });

    const { fixture } = setupTestBed(false);
    const el: HTMLElement = fixture.nativeElement;

    el.querySelector<HTMLButtonElement>('[data-testid="entity-share-tab-snapshot"]')?.click();
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('[data-testid="entity-share-snapshot-copy-btn"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const copiedJson = writeTextMock.mock.calls[0][0] as string;
    const parsed = parseEntityShareSnapshot(JSON.parse(copiedJson));
    expect(parsed.success).toBe(true);

    const feedback = el.querySelector('[data-testid="entity-share-feedback"]');
    expect(feedback?.textContent?.trim()).toContain('JSON');
  });

  it('falls back to download instead of showing an error when snapshot or eBook share returns unsupported', async () => {
    Object.defineProperty(navigator, 'share', {
      value: vi.fn().mockRejectedValue(new DOMException('Not allowed', 'NotAllowedError')),
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'canShare', {
      value: vi.fn().mockReturnValue(true),
      configurable: true,
      writable: true,
    });

    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      // no-op
    });

    const { fixture } = setupTestBed(true);
    const el: HTMLElement = fixture.nativeElement;

    el.querySelector<HTMLButtonElement>('[data-testid="entity-share-tab-snapshot"]')?.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('[data-testid="entity-share-snapshot-share-btn"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(createObjectUrlSpy.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(el.querySelector('[data-testid="entity-share-feedback"]')?.className).not.toContain(
      'rose'
    );

    el.querySelector<HTMLButtonElement>('[data-testid="entity-share-tab-ebook"]')?.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('[data-testid="entity-share-ebook-share-btn"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(createObjectUrlSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(clickSpy).toHaveBeenCalledTimes(2);
    expect(el.querySelector('[data-testid="entity-share-feedback"]')?.className).not.toContain(
      'rose'
    );
  });
});
