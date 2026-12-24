import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { NetworkStatusService } from '@core/services/network-status.service';
import type { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { BookMetadataService } from '@features/books/services/book-metadata.service';
import { ImageOptimizerService } from '@features/books/services/image-optimizer.service';
import type { ExploreBookItem } from '../models/explore.model';
import { ExploreBackgroundEnrichmentService } from './explore-background-enrichment.service';

const BASE_ITEM: ExploreBookItem = {
  id: 'ol:OL123W',
  title: 'Dune',
  author: 'Frank Herbert',
  authors: ['Frank Herbert'],
  workKey: '/works/OL123W',
  coverUrl: 'https://covers.openlibrary.org/b/id/12345-L.jpg',
  source: 'openlibrary',
};

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 0,
    currentPage: 0,
    status: 'pending',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('ExploreBackgroundEnrichmentService', () => {
  let service: ExploreBackgroundEnrichmentService;
  let booksSig: ReturnType<typeof signal<Book[]>>;
  let offlineModeSig: ReturnType<typeof signal<boolean>>;
  let networkOfflineSig: ReturnType<typeof signal<boolean>>;
  let updateSpy: ReturnType<typeof vi.fn>;
  let enrichSpy: ReturnType<typeof vi.fn>;
  let optimizeCoverSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    booksSig = signal<Book[]>([makeBook()]);
    offlineModeSig = signal<boolean>(false);
    networkOfflineSig = signal<boolean>(false);
    updateSpy = vi.fn().mockResolvedValue(undefined);
    enrichSpy = vi.fn().mockResolvedValue({
      id: 'ol:OL123W',
      title: 'Dune',
      author: 'Frank Herbert',
      synopsis: 'Enriched synopsis.',
      totalPages: 412,
      publisher: 'Chilton Books',
      isbn: '9780441172719',
      source: 'openlibrary',
    });
    optimizeCoverSpy = vi.fn().mockResolvedValue('data:image/webp;base64,hydrated');

    TestBed.configureTestingModule({
      providers: [
        ExploreBackgroundEnrichmentService,
        {
          provide: BooksService,
          useValue: {
            books: booksSig,
            update: updateSpy,
          },
        },
        {
          provide: BookMetadataService,
          useValue: {
            enrichCandidateOnApply: enrichSpy,
          },
        },
        {
          provide: ImageOptimizerService,
          useValue: {
            optimizeRemoteUrl: optimizeCoverSpy,
          },
        },
        {
          provide: AppPreferencesService,
          useValue: {
            offlineMode: offlineModeSig,
          },
        },
        {
          provide: NetworkStatusService,
          useValue: {
            isOffline: networkOfflineSig,
          },
        },
      ],
    });

    service = TestBed.inject(ExploreBackgroundEnrichmentService);
  });

  it('hydrates cover and missing metadata silently with skipUndo: true', async () => {
    service.enqueueBookHydration('book-1', BASE_ITEM);
    await flushMicrotasks();

    expect(optimizeCoverSpy).toHaveBeenCalledWith(BASE_ITEM.coverUrl);
    expect(enrichSpy).toHaveBeenCalledTimes(1);
    expect(updateSpy).toHaveBeenCalledWith(
      'book-1',
      expect.objectContaining({
        coverUrl: 'data:image/webp;base64,hydrated',
        synopsis: 'Enriched synopsis.',
        totalPages: 412,
        publisher: 'Chilton Books',
        isbn: '9780441172719',
      }),
      { skipUndo: true }
    );
  });

  it('makes zero network calls when offlineMode or network offline is active', async () => {
    offlineModeSig.set(true);
    service.enqueueBookHydration('book-1', BASE_ITEM);
    await flushMicrotasks();

    expect(optimizeCoverSpy).not.toHaveBeenCalled();
    expect(enrichSpy).not.toHaveBeenCalled();
    expect(updateSpy).not.toHaveBeenCalled();

    offlineModeSig.set(false);
    networkOfflineSig.set(true);
    service.enqueueBookHydration('book-1', BASE_ITEM);
    await flushMicrotasks();

    expect(optimizeCoverSpy).not.toHaveBeenCalled();
    expect(enrichSpy).not.toHaveBeenCalled();
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('aborts silently if book was deleted/undone before hydration finishes', async () => {
    let resolveCover!: (val: string) => void;
    optimizeCoverSpy.mockReturnValue(
      new Promise<string>((resolve) => {
        resolveCover = resolve;
      })
    );

    service.enqueueBookHydration('book-1', BASE_ITEM);
    // Simulate Undo removing the book while network fetch is in flight.
    booksSig.set([]);
    resolveCover('data:image/webp;base64,hydrated');
    await flushMicrotasks();

    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('never overwrites fields that the user already edited while hydration ran', async () => {
    booksSig.set([
      makeBook({
        coverUrl: 'data:image/webp;base64,user-custom-cover',
        synopsis: 'User custom synopsis',
        totalPages: 500,
      }),
    ]);

    service.enqueueBookHydration('book-1', BASE_ITEM);
    await flushMicrotasks();

    expect(updateSpy).toHaveBeenCalledTimes(1);
    const patchedBook = updateSpy.mock.calls[0][1] as Book;
    expect(patchedBook.coverUrl).toBe('data:image/webp;base64,user-custom-cover');
    expect(patchedBook.synopsis).toBe('User custom synopsis');
    expect(patchedBook.totalPages).toBe(500);
    // Still fills truly missing fields.
    expect(patchedBook.publisher).toBe('Chilton Books');
    expect(patchedBook.isbn).toBe('9780441172719');
  });

  it('swallows cover/metadata errors gracefully without throwing', async () => {
    booksSig.set([makeBook({ coverUrl: BASE_ITEM.coverUrl })]);
    optimizeCoverSpy.mockRejectedValue(new Error('Network error'));
    enrichSpy.mockRejectedValue(new Error('Timeout'));

    expect(() => service.enqueueBookHydration('book-1', BASE_ITEM)).not.toThrow();
    await flushMicrotasks();

    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('hydrates real totalPages when book was added with placeholder totalPages: 1 (regression)', async () => {
    booksSig.set([makeBook({ totalPages: 1, currentPage: 0 })]);
    service.enqueueBookHydration('book-1', { ...BASE_ITEM, totalPages: 1 });
    await flushMicrotasks();

    expect(enrichSpy).toHaveBeenCalledTimes(1);
    expect(updateSpy).toHaveBeenCalledWith('book-1', expect.objectContaining({ totalPages: 412 }), {
      skipUndo: true,
    });
  });

  it('preserves safe remote cover URL when CORS blocks mzstatic/books.google optimization', async () => {
    const corsItem: ExploreBookItem = {
      ...BASE_ITEM,
      coverUrl: 'https://is1-ssl.mzstatic.com/image/thumb/cover.jpg',
    };
    booksSig.set([makeBook({ coverUrl: undefined })]);
    optimizeCoverSpy.mockResolvedValue('');
    enrichSpy.mockResolvedValue({
      id: 'ol:OL123W',
      title: 'Dune',
      author: 'Frank Herbert',
      coverUrl: 'https://books.google.com/books/content?id=123',
      source: 'google_books',
    });

    service.enqueueBookHydration('book-1', corsItem);
    await flushMicrotasks();

    expect(updateSpy).toHaveBeenCalledWith(
      'book-1',
      expect.objectContaining({ coverUrl: corsItem.coverUrl }),
      { skipUndo: true }
    );
  });

  it('replaces CORS-blocked remote cover with locally optimized Open Library alternative', async () => {
    const corsCover = 'https://is1-ssl.mzstatic.com/image/thumb/cover.jpg';
    const olCover = 'https://covers.openlibrary.org/b/id/999-L.jpg';
    booksSig.set([makeBook({ coverUrl: corsCover })]);
    optimizeCoverSpy.mockImplementation(async (url: string) =>
      url === olCover ? 'data:image/webp;base64,ol-local' : ''
    );
    enrichSpy.mockResolvedValue({
      id: 'ol:OL123W',
      title: 'Dune',
      author: 'Frank Herbert',
      coverUrl: olCover,
      source: 'openlibrary',
    });

    service.enqueueBookHydration('book-1', { ...BASE_ITEM, coverUrl: corsCover });
    await flushMicrotasks();

    expect(optimizeCoverSpy).toHaveBeenCalledWith(corsCover);
    expect(optimizeCoverSpy).toHaveBeenCalledWith(olCover);
    expect(updateSpy).toHaveBeenCalledWith(
      'book-1',
      expect.objectContaining({ coverUrl: 'data:image/webp;base64,ol-local' }),
      { skipUndo: true }
    );
  });
});
