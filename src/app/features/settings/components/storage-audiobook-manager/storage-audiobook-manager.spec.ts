import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ConfirmDialogService } from '../../../../core/services/confirm-dialog.service';
import { AudiobookMetadataRecord } from '@domain/books/models/audiobook.model';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { BooksService } from '@domain/books/services/books.service';
import { StorageAudiobookManagerComponent } from './storage-audiobook-manager';

describe('StorageAudiobookManagerComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [StorageAudiobookManagerComponent],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('lists stored audiobooks sorted by size descending and deletes audio files only on confirmation', async () => {
    const entries = new Map<string, AudiobookMetadataRecord>([
      [
        'book-small',
        {
          bookId: 'book-small',
          format: 'mp3',
          totalDurationSeconds: 1800,
          totalSizeBytes: 2048,
          trackCount: 1,
          tracks: [],
          chapters: [],
          positionSeconds: 0,
          bookmarks: [],
          uploadedAt: '2026-12-25T10:00:00.000Z',
          updatedAt: '2026-12-25T10:00:00.000Z',
        },
      ],
      [
        'book-large',
        {
          bookId: 'book-large',
          format: 'm4b',
          totalDurationSeconds: 36000,
          totalSizeBytes: 8 * 1024 * 1024,
          trackCount: 12,
          tracks: [],
          chapters: [],
          positionSeconds: 120,
          bookmarks: [],
          uploadedAt: '2026-12-25T10:00:00.000Z',
          updatedAt: '2026-12-25T10:00:00.000Z',
        },
      ],
    ]);

    const audiobookStorage = TestBed.inject(AudiobookStorageService);
    await audiobookStorage.ensureInitialized();
    vi.spyOn(audiobookStorage, 'ensureInitialized').mockResolvedValue(undefined);
    audiobookStorage.audiobookIndex.set(entries);

    const detachSpy = vi
      .spyOn(audiobookStorage, 'detachFromBook')
      .mockImplementation(async (bookId) => {
        const next = new Map(audiobookStorage.audiobookIndex());
        next.delete(bookId);
        audiobookStorage.audiobookIndex.set(next);
      });

    const booksService = TestBed.inject(BooksService);
    vi.spyOn(booksService, 'books').mockReturnValue([
      {
        id: 'book-small',
        title: 'Short Story',
        author: 'Author A',
        status: 'reading',
        currentPage: 10,
        totalPages: 100,
        createdAt: '2026-12-25T10:00:00.000Z',
        updatedAt: '2026-12-25T10:00:00.000Z',
      },
      {
        id: 'book-large',
        title: 'Epic Audiobook',
        author: 'Author B',
        status: 'pending',
        currentPage: 0,
        totalPages: 900,
        createdAt: '2026-12-25T10:00:00.000Z',
        updatedAt: '2026-12-25T10:00:00.000Z',
      },
    ]);

    const confirmService = TestBed.inject(ConfirmDialogService);
    const confirmSpy = vi.spyOn(confirmService, 'confirm').mockResolvedValue(true);

    const fixture = TestBed.createComponent(StorageAudiobookManagerComponent);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="audiobook-manager-count"]')?.textContent?.trim()).toBe(
      '2'
    );

    (
      root.querySelector('[data-testid="toggle-audiobook-manager-btn"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    const rows = Array.from(root.querySelectorAll('[data-testid^="audiobook-storage-row-"]'));
    expect(rows).toHaveLength(2);
    expect(rows[0].getAttribute('data-testid')).toBe('audiobook-storage-row-book-large');
    expect(rows[1].getAttribute('data-testid')).toBe('audiobook-storage-row-book-small');
    expect(rows[0].textContent).toContain('12 pistas');

    let refreshed = 0;
    fixture.componentInstance.refreshRequested.subscribe(() => refreshed++);

    const deleteBtn = root.querySelector(
      '[data-testid="delete-audiobook-file-book-large"]'
    ) as HTMLButtonElement;
    expect(deleteBtn.getAttribute('title')).toBe('Eliminar solo archivos de audio');
    deleteBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(detachSpy).toHaveBeenCalledWith('book-large');
    expect(refreshed).toBe(1);
    expect(root.querySelector('[data-testid="audiobook-delete-feedback"]')).not.toBeNull();
    expect(root.querySelectorAll('[data-testid^="audiobook-storage-row-"]')).toHaveLength(1);
  });
});
