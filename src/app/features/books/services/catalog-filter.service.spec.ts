import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { StorageAdapterService } from '../../../core/services/storage-adapter.service';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import {
  CatalogFilterCriteria,
  CatalogSortOption,
  DEFAULT_CATALOG_FILTER_CRITERIA,
} from '../models/catalog-filter.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import {
  CatalogFilterService,
  computeStatusCounts,
  countActiveFilters,
  countActiveSecondaryFilters,
  filterBooks,
  matchesCoverFilter,
  matchesFormat,
  matchesGenres,
  matchesMetadataFilter,
  matchesPageRange,
  matchesPublicationYearRange,
  matchesPublisher,
  matchesRating,
  matchesReadingYear,
  matchesSagaScope,
  matchesSearch,
  matchesSeries,
  normalizeSearchText,
  sortBooks,
} from './catalog-filter.service';

describe('CatalogFilter Engine & Utility Functions', () => {
  const sampleBooks: Book[] = [
    {
      id: 'book-1',
      title: 'El Quijote',
      author: 'Miguel de Cervantes',
      totalPages: 800,
      currentPage: 200, // 25%
      status: 'reading',
      format: 'Físico',
      rating: 9,
      series: { id: 'classics', name: 'Clásicos Universales' },
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-03-01T10:00:00.000Z',
    },
    {
      id: 'book-2',
      title: 'Cien Años de Soledad',
      author: 'Gabriel García Márquez',
      totalPages: 450,
      currentPage: 450, // 100%
      status: 'completed',
      format: 'Ebook',
      rating: 10,
      createdAt: '2026-01-10T10:00:00.000Z',
      updatedAt: '2026-03-05T10:00:00.000Z',
    },
    {
      id: 'book-3',
      title: 'Dune: Frank Herbert',
      author: 'Frank Herbert',
      totalPages: 600,
      currentPage: 0, // 0%
      status: 'pending',
      format: 'Audiolibro',
      rating: undefined,
      series: { id: 'dune-series', name: 'Dune Chronicles' },
      createdAt: '2026-02-01T10:00:00.000Z',
      updatedAt: '2026-02-01T10:00:00.000Z',
    },
    {
      id: 'book-4',
      title: 'La Metamorfosis',
      author: 'Franz Kafka',
      totalPages: 120,
      currentPage: 60, // 50%
      status: 'abandoned',
      format: 'Físico',
      rating: 6,
      createdAt: '2025-12-01T10:00:00.000Z',
      updatedAt: '2025-12-15T10:00:00.000Z',
    },
    {
      id: 'book-5',
      title: 'Ángeles y Demonios',
      author: 'Dan Brown',
      totalPages: 550,
      currentPage: 0,
      status: 'pending',
      format: 'Ebook',
      rating: 0, // 0 treated as unrated
      createdAt: '2026-03-10T10:00:00.000Z',
      updatedAt: '2026-03-10T10:00:00.000Z',
    },
  ];

  describe('normalizeSearchText', () => {
    it('should return empty string for null, undefined, or empty input', () => {
      expect(normalizeSearchText(null)).toBe('');
      expect(normalizeSearchText(undefined)).toBe('');
      expect(normalizeSearchText('   ')).toBe('');
    });

    it('should fold accents, convert to lowercase, and trim whitespace', () => {
      expect(normalizeSearchText('  Ángeles y Demonios  ')).toBe('angeles y demonios');
      expect(normalizeSearchText('Cien AÑOS de Soledad')).toBe('cien anos de soledad');
      expect(normalizeSearchText('García Márquez')).toBe('garcia marquez');
    });
  });

  describe('matchesSearch', () => {
    const testBook = sampleBooks[0]; // El Quijote by Miguel de Cervantes, series 'Clásicos Universales'

    it('should return true when query is empty', () => {
      expect(matchesSearch(testBook, '')).toBe(true);
      expect(matchesSearch(testBook, '   ')).toBe(true);
    });

    it('should match title with accent-insensitive search', () => {
      expect(matchesSearch(testBook, 'quijote')).toBe(true);
      expect(matchesSearch(testBook, 'QUIJOTE')).toBe(true);
      expect(matchesSearch(testBook, 'quíjote')).toBe(true);
    });

    it('should match author with accent-insensitive search', () => {
      expect(matchesSearch(testBook, 'cervantes')).toBe(true);
      expect(matchesSearch(testBook, 'miguel')).toBe(true);
    });

    it('should match series name', () => {
      expect(matchesSearch(testBook, 'clasicos')).toBe(true);
      expect(matchesSearch(testBook, 'universales')).toBe(true);
    });

    it('should return false when query is not contained anywhere', () => {
      expect(matchesSearch(testBook, 'harry potter')).toBe(false);
    });
  });

  describe('matchesFormat', () => {
    it('should return true when filter is "all"', () => {
      expect(matchesFormat('Físico', 'all')).toBe(true);
      expect(matchesFormat(undefined, 'all')).toBe(true);
    });

    it('should match standard formats and their cross-language aliases', () => {
      expect(matchesFormat('Físico', 'Físico')).toBe(true);
      expect(matchesFormat('Físico', 'physical')).toBe(true);
      expect(matchesFormat('Ebook', 'ebook')).toBe(true);
      expect(matchesFormat('Audiolibro', 'audiobook')).toBe(true);
      expect(matchesFormat('Tapa blanda', 'physical')).toBe(true);
    });

    it('should return false for mismatched formats', () => {
      expect(matchesFormat('Ebook', 'Audiolibro')).toBe(false);
      expect(matchesFormat('Físico', 'Ebook')).toBe(false);
    });
  });

  describe('matchesRating', () => {
    it('should return true for minRating <= 0 regardless of book rating', () => {
      expect(matchesRating(undefined, 0)).toBe(true);
      expect(matchesRating(0, 0)).toBe(true);
      expect(matchesRating(8, 0)).toBe(true);
    });

    it('should reject unrated or 0-rating books when minRating > 0', () => {
      expect(matchesRating(undefined, 1)).toBe(false);
      expect(matchesRating(null, 1)).toBe(false);
      expect(matchesRating(0, 1)).toBe(false);
      expect(matchesRating(NaN, 1)).toBe(false);
    });

    it('should match star scale (1-5 stars mapped to 2-10 score threshold)', () => {
      // 1★+ -> rating >= 2
      expect(matchesRating(2, 1)).toBe(true);
      expect(matchesRating(1.5, 1)).toBe(false);

      // 3★+ -> rating >= 6
      expect(matchesRating(6, 3)).toBe(true);
      expect(matchesRating(5.5, 3)).toBe(false);

      // 4★+ -> rating >= 8
      expect(matchesRating(8, 4)).toBe(true);
      expect(matchesRating(9, 4)).toBe(true);
      expect(matchesRating(7.5, 4)).toBe(false);

      // 5★ -> rating >= 10
      expect(matchesRating(10, 5)).toBe(true);
      expect(matchesRating(9.5, 5)).toBe(false);
    });

    it('should handle direct score thresholds if minRating > 5', () => {
      expect(matchesRating(8.5, 8)).toBe(true);
      expect(matchesRating(7, 8)).toBe(false);
    });
  });

  describe('matchesSeries', () => {
    const bookWithSeries = sampleBooks[0];
    const bookWithoutSeries = sampleBooks[1];

    it('should return true if seriesId filter is empty or undefined', () => {
      expect(matchesSeries(bookWithSeries, undefined)).toBe(true);
      expect(matchesSeries(bookWithSeries, '')).toBe(true);
    });

    it('should match by series ID or series name', () => {
      expect(matchesSeries(bookWithSeries, 'classics')).toBe(true);
      expect(matchesSeries(bookWithSeries, 'Clásicos Universales')).toBe(true);
    });

    it('should return false if series does not match or book has no series', () => {
      expect(matchesSeries(bookWithSeries, 'other-series')).toBe(false);
      expect(matchesSeries(bookWithoutSeries, 'classics')).toBe(false);
    });
  });

  describe('filterBooks', () => {
    it('should return all books when default criteria is applied', () => {
      const result = filterBooks(sampleBooks, DEFAULT_CATALOG_FILTER_CRITERIA);
      expect(result.length).toBe(sampleBooks.length);
    });

    it('should filter strictly by status', () => {
      const result = filterBooks(sampleBooks, {
        ...DEFAULT_CATALOG_FILTER_CRITERIA,
        status: 'reading',
      });
      expect(result.map((b) => b.id)).toEqual(['book-1']);
    });

    it('should combine multiple criteria: format, search query, and minRating', () => {
      const criteria: CatalogFilterCriteria = {
        ...DEFAULT_CATALOG_FILTER_CRITERIA,
        searchQuery: 'soledad',
        status: 'all',
        format: 'Ebook',
        minRating: 4, // 4★+ (>=8/10)
      };
      const result = filterBooks(sampleBooks, criteria);
      expect(result.map((b) => b.id)).toEqual(['book-2']);
    });

    it('should return empty array if criteria matches no books', () => {
      const result = filterBooks(sampleBooks, {
        ...DEFAULT_CATALOG_FILTER_CRITERIA,
        searchQuery: 'LibroInexistenteXYZ',
      });
      expect(result).toEqual([]);
    });
  });

  describe('sortBooks (7 deterministic sorting options)', () => {
    it('should sort by "recent" descending (updatedAt ?? createdAt)', () => {
      const sorted = sortBooks(sampleBooks, 'recent');
      expect(sorted[0].id).toBe('book-5'); // 2026-03-10
      expect(sorted[1].id).toBe('book-2'); // 2026-03-05
      expect(sorted[2].id).toBe('book-1'); // 2026-03-01
      expect(sorted[3].id).toBe('book-3'); // 2026-02-01
      expect(sorted[4].id).toBe('book-4'); // 2025-12-15
    });

    it('should sort by "title-asc" alphabetically', () => {
      const sorted = sortBooks(sampleBooks, 'title-asc');
      expect(sorted[0].title).toBe('Ángeles y Demonios');
      expect(sorted[1].title).toBe('Cien Años de Soledad');
      expect(sorted[2].title).toBe('Dune: Frank Herbert');
      expect(sorted[3].title).toBe('El Quijote');
      expect(sorted[4].title).toBe('La Metamorfosis');
    });

    it('should sort by "title-desc" reverse alphabetically', () => {
      const sorted = sortBooks(sampleBooks, 'title-desc');
      expect(sorted[0].title).toBe('La Metamorfosis');
      expect(sorted[sorted.length - 1].title).toBe('Ángeles y Demonios');
    });

    it('should sort by "author-asc" alphabetically', () => {
      const sorted = sortBooks(sampleBooks, 'author-asc');
      expect(sorted[0].author).toBe('Dan Brown');
      expect(sorted[1].author).toBe('Frank Herbert');
      expect(sorted[2].author).toBe('Franz Kafka');
      expect(sorted[3].author).toBe('Gabriel García Márquez');
      expect(sorted[4].author).toBe('Miguel de Cervantes');
    });

    it('should sort by "rating-desc" with unrated books placed last', () => {
      const sorted = sortBooks(sampleBooks, 'rating-desc');
      expect(sorted[0].id).toBe('book-2'); // rating: 10
      expect(sorted[1].id).toBe('book-1'); // rating: 9
      expect(sorted[2].id).toBe('book-4'); // rating: 6
      // unrated books (undefined and 0) at the end:
      const lastTwoIds = [sorted[3].id, sorted[4].id];
      expect(lastTwoIds).toContain('book-3');
      expect(lastTwoIds).toContain('book-5');
    });

    it('should sort by "progress-desc" based on percentage', () => {
      const sorted = sortBooks(sampleBooks, 'progress-desc');
      expect(sorted[0].id).toBe('book-2'); // 100% (450/450)
      expect(sorted[1].id).toBe('book-4'); // 50% (60/120)
      expect(sorted[2].id).toBe('book-1'); // 25% (200/800)
      // 0% books at the end
      expect(sorted[3].currentPage / sorted[3].totalPages).toBe(0);
      expect(sorted[4].currentPage / sorted[4].totalPages).toBe(0);
    });

    it('should sort by "pages-desc" based on totalPages', () => {
      const sorted = sortBooks(sampleBooks, 'pages-desc');
      expect(sorted.map((b) => b.totalPages)).toEqual([800, 600, 550, 450, 120]);
    });
  });

  describe('computeStatusCounts', () => {
    it('should count all statuses across the whole collection without criteria', () => {
      const counts = computeStatusCounts(sampleBooks);
      expect(counts.all).toBe(5);
      expect(counts.reading).toBe(1);
      expect(counts.completed).toBe(1);
      expect(counts.pending).toBe(2);
      expect(counts.abandoned).toBe(1);
    });

    it('should dynamically reflect search and format filters across status counts', () => {
      const counts = computeStatusCounts(sampleBooks, {
        ...DEFAULT_CATALOG_FILTER_CRITERIA,
        searchQuery: '',
        format: 'Ebook',
        minRating: 0,
      });
      // book-2 (completed, Ebook) and book-5 (pending, Ebook)
      expect(counts.all).toBe(2);
      expect(counts.completed).toBe(1);
      expect(counts.pending).toBe(1);
      expect(counts.reading).toBe(0);
      expect(counts.abandoned).toBe(0);
    });

    it('matches multi-format books across any owned format', () => {
      const multiBook: Book = {
        ...sampleBooks[0],
        id: 'multi-1',
        format: 'Físico',
        formats: ['Físico', 'Ebook'],
      };
      const filteredByEbook = filterBooks([multiBook], {
        ...DEFAULT_CATALOG_FILTER_CRITERIA,
        format: 'Ebook',
      });
      const filteredByPhysical = filterBooks([multiBook], {
        ...DEFAULT_CATALOG_FILTER_CRITERIA,
        format: 'Físico',
      });
      const filteredByAudio = filterBooks([multiBook], {
        ...DEFAULT_CATALOG_FILTER_CRITERIA,
        format: 'Audiolibro',
      });

      expect(filteredByEbook.map((b) => b.id)).toEqual(['multi-1']);
      expect(filteredByPhysical.map((b) => b.id)).toEqual(['multi-1']);
      expect(filteredByAudio).toHaveLength(0);
    });
  });

  describe('countActiveSecondaryFilters & countActiveFilters', () => {
    it('should return 0 for default criteria', () => {
      expect(countActiveSecondaryFilters(DEFAULT_CATALOG_FILTER_CRITERIA)).toBe(0);
      expect(countActiveFilters(DEFAULT_CATALOG_FILTER_CRITERIA)).toBe(0);
    });

    it('should count secondary filters (format, minRating, seriesId)', () => {
      const criteria: CatalogFilterCriteria = {
        ...DEFAULT_CATALOG_FILTER_CRITERIA,
        searchQuery: '',
        status: 'all',
        format: 'Ebook',
        minRating: 3,
        seriesId: 'some-id',
      };
      expect(countActiveSecondaryFilters(criteria)).toBe(3);
      expect(countActiveFilters(criteria)).toBe(3);
    });

    it('should include status and search in countActiveFilters', () => {
      const criteria: CatalogFilterCriteria = {
        ...DEFAULT_CATALOG_FILTER_CRITERIA,
        searchQuery: 'Dune',
        status: 'reading',
        format: 'all',
        minRating: 0,
      };
      expect(countActiveSecondaryFilters(criteria)).toBe(0);
      expect(countActiveFilters(criteria)).toBe(2);
    });

    it('should count all new secondary filters including deduplicated multi-genres', () => {
      const criteria: CatalogFilterCriteria = {
        ...DEFAULT_CATALOG_FILTER_CRITERIA,
        genres: ['Fantasía', 'fantasia', 'Ciencia ficción'],
        publisher: 'Minotauro',
        publicationYearMin: 1965,
        readingYear: 2026,
        pagesMin: 200,
        pagesMax: 400,
        sagaScope: 'in-saga',
        coverFilter: 'missing-cover',
        metadataFilter: 'missing-isbn',
      };
      // 2 unique genres + publisher + pubYearRange + readingYear + pageRange + sagaScope + cover + metadata = 9
      expect(countActiveSecondaryFilters(criteria)).toBe(9);
    });
  });

  describe('Advanced Pure Filter Predicates', () => {
    const richBook: Book = {
      ...sampleBooks[0],
      id: 'rich-1',
      isbn: '978-0-306-40615-7',
      publisher: 'Ediciones Cátedra',
      publicationYear: 1605,
      totalPages: 800,
      genre: ['Clásico', 'Aventura'],
      coverUrl: 'https://example.com/quijote.jpg',
      startDate: '2025-04-10',
      endDate: '2026-01-15',
      notes: 'Great classic.',
    };

    const sparseBook: Book = {
      ...sampleBooks[2],
      id: 'sparse-1',
      isbn: 'not-an-isbn',
      publisher: '   ',
      publicationYear: undefined,
      totalPages: 1,
      rating: 0,
      series: undefined,
      seriesInfo: undefined,
      genre: undefined,
      coverUrl: '',
      notes: '   ',
    };

    it('matchesGenres should apply OR semantics case- and diacritic-insensitively', () => {
      expect(matchesGenres(richBook, [])).toBe(true);
      expect(matchesGenres(richBook, ['clasico'])).toBe(true);
      expect(matchesGenres(richBook, ['Ciencia ficción', 'aventura'])).toBe(true);
      expect(matchesGenres(richBook, ['Terror'])).toBe(false);
      expect(matchesGenres(sparseBook, ['Clásico'])).toBe(false);
    });

    it('matchesPublisher should match trimmed publisher case- and diacritic-insensitively', () => {
      expect(matchesPublisher(richBook, undefined)).toBe(true);
      expect(matchesPublisher(richBook, 'ediciones catedra')).toBe(true);
      expect(matchesPublisher(richBook, 'Minotauro')).toBe(false);
      expect(matchesPublisher(sparseBook, 'Ediciones Cátedra')).toBe(false);
    });

    it('matchesPublicationYearRange should enforce inclusive bounds and exclude missing years', () => {
      expect(matchesPublicationYearRange(richBook, undefined, undefined)).toBe(true);
      expect(matchesPublicationYearRange(richBook, 1605, 1605)).toBe(true);
      expect(matchesPublicationYearRange(richBook, 1600, 1700)).toBe(true);
      expect(matchesPublicationYearRange(richBook, 1606, undefined)).toBe(false);
      expect(matchesPublicationYearRange(richBook, undefined, 1604)).toBe(false);
      expect(matchesPublicationYearRange(sparseBook, 1900, undefined)).toBe(false);
    });

    it('matchesReadingYear should match startDate, endDate, or ReadingLog years', () => {
      expect(matchesReadingYear(richBook, undefined)).toBe(true);
      expect(matchesReadingYear(richBook, 2025)).toBe(true);
      expect(matchesReadingYear(richBook, 2026)).toBe(true);
      expect(matchesReadingYear(richBook, 2024)).toBe(false);
      expect(matchesReadingYear(sparseBook, 2024, new Set([2024]))).toBe(true);
    });

    it('matchesPageRange should enforce inclusive totalPages bounds', () => {
      expect(matchesPageRange(richBook, undefined, undefined)).toBe(true);
      expect(matchesPageRange(richBook, 800, 800)).toBe(true);
      expect(matchesPageRange(richBook, 600, undefined)).toBe(true);
      expect(matchesPageRange(richBook, undefined, 799)).toBe(false);
      expect(matchesPageRange(sparseBook, undefined, 199)).toBe(true);
    });

    it('matchesSagaScope should distinguish in-saga, standalone, and specific seriesId', () => {
      expect(matchesSagaScope(richBook, 'all')).toBe(true);
      expect(matchesSagaScope(richBook, 'in-saga')).toBe(true);
      expect(matchesSagaScope(richBook, 'standalone')).toBe(false);
      expect(matchesSagaScope(sparseBook, 'standalone')).toBe(true);
      expect(matchesSagaScope(sparseBook, 'in-saga')).toBe(false);
      expect(matchesSagaScope(richBook, 'standalone', 'classics')).toBe(true);
    });

    it('matchesCoverFilter should distinguish has-cover and missing-cover', () => {
      expect(matchesCoverFilter(richBook, 'all')).toBe(true);
      expect(matchesCoverFilter(richBook, 'has-cover')).toBe(true);
      expect(matchesCoverFilter(richBook, 'missing-cover')).toBe(false);
      expect(matchesCoverFilter(sparseBook, 'missing-cover')).toBe(true);
      expect(matchesCoverFilter(sparseBook, 'has-cover')).toBe(false);
    });

    it('matchesMetadataFilter should detect every metadata completeness condition', () => {
      expect(matchesMetadataFilter(richBook, 'all')).toBe(true);
      expect(matchesMetadataFilter(richBook, 'missing-isbn')).toBe(false);
      expect(matchesMetadataFilter(sparseBook, 'missing-isbn')).toBe(true);
      expect(matchesMetadataFilter(sparseBook, 'missing-publisher')).toBe(true);
      expect(matchesMetadataFilter(sparseBook, 'missing-year')).toBe(true);
      expect(matchesMetadataFilter(sparseBook, 'missing-pages')).toBe(true);
      expect(matchesMetadataFilter(sparseBook, 'unrated')).toBe(true);
      expect(matchesMetadataFilter(richBook, 'unrated')).toBe(false);
      expect(matchesMetadataFilter(richBook, 'has-notes')).toBe(true);
      expect(matchesMetadataFilter(sparseBook, 'has-notes')).toBe(false);
    });
  });

  describe('CatalogFilterService Angular Service', () => {
    let service: CatalogFilterService;
    let mockStorageAdapter: {
      getCatalogViewMode: () => string;
      setCatalogViewMode: (val: string) => boolean;
      getCatalogSort: () => string;
      setCatalogSort: (val: string) => boolean;
    };
    const mockBooksSignal = signal<Book[]>(sampleBooks);
    const mockReadingLogsSignal = signal<ReadingLog[]>([]);

    beforeEach(() => {
      mockBooksSignal.set(sampleBooks);
      mockReadingLogsSignal.set([]);
      mockStorageAdapter = {
        getCatalogViewMode: vi.fn().mockReturnValue('detailed'),
        setCatalogViewMode: vi.fn().mockReturnValue(true),
        getCatalogSort: vi.fn().mockReturnValue('recent'),
        setCatalogSort: vi.fn().mockReturnValue(true),
      };

      TestBed.configureTestingModule({
        providers: [
          CatalogFilterService,
          { provide: StorageAdapterService, useValue: mockStorageAdapter },
          { provide: BooksService, useValue: { books: mockBooksSignal } },
          { provide: ReadingLogService, useValue: { readingLogs: mockReadingLogsSignal } },
        ],
      });

      service = TestBed.inject(CatalogFilterService);
    });

    it('should initialize signals with defaults and storage preferences', () => {
      expect(service.viewMode()).toBe('detailed');
      expect(service.sortOption()).toBe('recent');
      expect(service.criteria()).toEqual(DEFAULT_CATALOG_FILTER_CRITERIA);
      expect(service.totalBooksCount()).toBe(5);
      expect(service.filteredBooksCount()).toBe(5);
      expect(service.hasActiveFilters()).toBe(false);
    });

    it('should reactively filter and sort books when criteria signals update', () => {
      service.setSearchQuery('Quijote');
      expect(service.filteredBooks().length).toBe(1);
      expect(service.filteredBooks()[0].title).toBe('El Quijote');
      expect(service.filteredBooksCount()).toBe(1);
      expect(service.hasActiveFilters()).toBe(true);

      service.resetFilters();
      expect(service.filteredBooks().length).toBe(5);
      expect(service.hasActiveFilters()).toBe(false);
    });

    it('should update status and format filters cleanly', () => {
      service.setStatus('pending');
      expect(service.filteredBooks().every((b) => b.status === 'pending')).toBe(true);
      expect(service.filteredBooks().length).toBe(2);

      service.setFormat('Audiolibro');
      expect(service.filteredBooks().length).toBe(1);
      expect(service.filteredBooks()[0].id).toBe('book-3');
    });

    it('should update minRating and seriesId', () => {
      service.setMinRating(4); // 4★+
      expect(service.filteredBooks().every((b) => (b.rating ?? 0) >= 8)).toBe(true);

      service.setSeriesId('dune-series');
      // No book has Dune series AND rating >= 8
      expect(service.filteredBooks().length).toBe(0);
    });

    it('should update viewMode and persist it in StorageAdapter', () => {
      service.setViewMode('grid');
      expect(service.viewMode()).toBe('grid');
      expect(mockStorageAdapter.setCatalogViewMode).toHaveBeenCalledWith('grid');

      service.setViewMode('compact');
      expect(service.viewMode()).toBe('compact');
      expect(mockStorageAdapter.setCatalogViewMode).toHaveBeenCalledWith('compact');
    });

    it('should update sortOption and persist it in StorageAdapter', () => {
      const newSort: CatalogSortOption = 'rating-desc';
      service.setSortOption(newSort);
      expect(service.sortOption()).toBe(newSort);
      expect(mockStorageAdapter.setCatalogSort).toHaveBeenCalledWith(newSort);
    });

    it('should allow partial criteria update with setCriteria', () => {
      service.setCriteria({ searchQuery: 'Kafka', status: 'abandoned' });
      expect(service.criteria().searchQuery).toBe('Kafka');
      expect(service.criteria().status).toBe('abandoned');
      expect(service.filteredBooks().length).toBe(1);
      expect(service.filteredBooks()[0].id).toBe('book-4');
    });

    it('should preserve statusCounts object reference when counts are structurally unchanged', () => {
      const initialCounts = service.statusCounts();
      service.setCriteria({ status: 'reading' });
      expect(service.statusCounts()).toBe(initialCounts);
    });

    it('should filter by genre case- and diacritic-insensitively and compute availableGenres', () => {
      mockBooksSignal.update((books) => [
        { ...books[0], genre: ['Ficción', 'Clásico'] },
        { ...books[1], genre: ['Ciencia ficción', 'Ficción'] },
        ...books.slice(2),
      ]);

      expect(service.availableGenres()).toEqual(['Ficción', 'Ciencia ficción', 'Clásico']);

      service.setGenre('ficcion');
      expect(service.selectedGenre()).toBe('ficcion');
      expect(service.activeSecondaryFilterCount()).toBe(1);
      expect(service.filteredBooks().map((b) => b.id)).toEqual(['book-2', 'book-1']);

      service.setGenre(undefined);
      expect(service.activeSecondaryFilterCount()).toBe(0);
      mockBooksSignal.set(sampleBooks);
    });

    it('should support multi-genre toggleGenre/setGenres with OR semantics and genreFrequencyList', () => {
      mockBooksSignal.update((books) => [
        { ...books[0], genre: ['Ficción', 'Clásico'] },
        { ...books[1], genre: ['Ciencia ficción', 'Ficción'] },
        { ...books[2], genre: ['Ciencia ficción'] },
        ...books.slice(3),
      ]);

      expect(service.genreFrequencyList()).toEqual([
        { tag: 'Ciencia ficción', count: 2 },
        { tag: 'Ficción', count: 2 },
        { tag: 'Clásico', count: 1 },
      ]);

      service.toggleGenre('Clásico');
      service.toggleGenre('Ciencia ficción');
      expect(service.selectedGenres()).toEqual(['Clásico', 'Ciencia ficción']);
      expect(service.activeSecondaryFilterCount()).toBe(2);
      expect(service.filteredBooks().map((b) => b.id)).toEqual(['book-2', 'book-1', 'book-3']);

      service.toggleGenre('clasico');
      expect(service.selectedGenres()).toEqual(['Ciencia ficción']);
      expect(service.filteredBooks().map((b) => b.id)).toEqual(['book-2', 'book-3']);

      service.setGenres(['Ficción', 'ficcion']);
      expect(service.selectedGenres()).toEqual(['Ficción']);
    });

    it('should compute availablePublishers, availableReadingYears, and availableSeriesOptions and filter by ReadingLog year', () => {
      mockBooksSignal.update((books) => [
        {
          ...books[0],
          publisher: 'Cátedra',
          startDate: '2025-01-10',
        },
        {
          ...books[1],
          publisher: 'catedra',
          endDate: '2024-08-20',
        },
        {
          ...books[2],
          publisher: 'Minotauro',
        },
        ...books.slice(3),
      ]);
      mockReadingLogsSignal.set([
        {
          id: 'log-1',
          bookId: 'book-3',
          date: '2026-02-14',
          pagesRead: 42,
          createdAt: '2026-02-14T12:00:00.000Z',
        },
        {
          id: 'log-zero',
          bookId: 'book-4',
          date: '2023-05-01',
          pagesRead: 0,
          createdAt: '2023-05-01T12:00:00.000Z',
        },
      ]);

      expect(service.availablePublishers()).toEqual([
        { name: 'Cátedra', count: 2 },
        { name: 'Minotauro', count: 1 },
      ]);
      expect(service.availableReadingYears()).toEqual([2026, 2025, 2024]);
      expect(service.availableSeriesOptions()).toEqual([
        { id: 'classics', name: 'Clásicos Universales', count: 1 },
        { id: 'dune-series', name: 'Dune Chronicles', count: 1 },
      ]);

      service.setCriteria({ readingYear: 2026 });
      expect(service.filteredBooks().map((b) => b.id)).toEqual(['book-3']);

      service.setCriteria({ readingYear: 2023 });
      expect(service.filteredBooks()).toEqual([]);

      service.setCriteria({ readingYear: undefined, publisher: 'Cátedra' });
      expect(service.filteredBooks().map((b) => b.id)).toEqual(['book-2', 'book-1']);
    });

    it('uses the O(1) fast path when no search or secondary filters are active and activates indexing on demand', () => {
      expect(service.filteredBooks().length).toBe(sampleBooks.length);
      expect(service.statusCounts().all).toBe(sampleBooks.length);

      service.setStatus('reading');
      expect(service.filteredBooks().every((b) => b.status === 'reading')).toBe(true);

      service.setStatus('all');
      service.setSearchQuery('dune');
      expect(service.filteredBooks().map((b) => b.id)).toEqual(['book-3']);

      service.resetFilters();
      expect(service.filteredBooks().length).toBe(sampleBooks.length);
    });

    it('matches multi-format books across all owned formats in the indexed fast path', () => {
      const multiFormatBook: Book = {
        ...sampleBooks[0],
        id: 'book-multi',
        title: 'Multi-Format Odyssey',
        format: 'Físico',
        formats: ['Físico', 'Ebook'],
      };
      mockBooksSignal.set([multiFormatBook, sampleBooks[2]]);

      service.setCriteria({ format: 'Ebook' });
      expect(service.filteredBooks().map((b) => b.id)).toContain('book-multi');

      service.setCriteria({ format: 'Físico' });
      expect(service.filteredBooks().map((b) => b.id)).toContain('book-multi');
    });

    it('includes discarded books in "all" view and counts while exposing them exclusively under "discarded"', () => {
      const discardedBook: Book = {
        ...sampleBooks[0],
        id: 'book-discarded',
        title: 'Saga Drop Volume 4',
        status: 'discarded',
        discardReason: 'Saga abandonada por el lector',
      };
      mockBooksSignal.set([...sampleBooks, discardedBook]);

      expect(service.filteredBooks().map((b) => b.id)).toContain('book-discarded');
      expect(service.filteredBooks().length).toBe(sampleBooks.length + 1);
      expect(service.statusCounts().all).toBe(sampleBooks.length + 1);
      expect(service.statusCounts().discarded).toBe(1);

      const allHelperFiltered = filterBooks([...sampleBooks, discardedBook], {
        ...DEFAULT_CATALOG_FILTER_CRITERIA,
        status: 'all',
      });
      expect(allHelperFiltered.map((b) => b.id)).toContain('book-discarded');
      expect(computeStatusCounts([...sampleBooks, discardedBook]).all).toBe(sampleBooks.length + 1);

      service.setStatus('discarded');
      expect(service.filteredBooks().map((b) => b.id)).toEqual(['book-discarded']);

      const discardedHelperFiltered = filterBooks([...sampleBooks, discardedBook], {
        ...DEFAULT_CATALOG_FILTER_CRITERIA,
        status: 'discarded',
      });
      expect(discardedHelperFiltered.map((b) => b.id)).toEqual(['book-discarded']);
    });

    it('filters by custom shelves and active physical loan status', () => {
      const shelfBook: Book = {
        ...sampleBooks[0],
        id: 'book-shelf-lent',
        title: 'Signed Lent Book',
        shelves: ['Favorites', 'Signed Editions'],
        loan: {
          borrower: 'Alex',
          lentDate: '2026-11-10',
          notes: 'Hardcover',
        },
      };
      mockBooksSignal.set([shelfBook, sampleBooks[1], sampleBooks[2]]);

      expect(service.shelfFrequencyList().map((item) => item.tag)).toEqual([
        'Favorites',
        'Signed Editions',
      ]);

      service.toggleShelf('favorites');
      expect(service.filteredBooks().map((b) => b.id)).toEqual(['book-shelf-lent']);

      service.setShelves([]);
      service.setLentOnly(true);
      expect(service.filteredBooks().map((b) => b.id)).toEqual(['book-shelf-lent']);

      service.resetFilters();
      expect(service.filteredBooks().length).toBe(3);
    });

    it('groups multilingual genres into rootGenreGroups and filters by root:<id> token', () => {
      mockBooksSignal.set([
        { ...sampleBooks[0], id: 'b-scifi-1', genre: ['Sci-Fi'] },
        { ...sampleBooks[1], id: 'b-scifi-2', genre: ['Science Fiction', 'Space Opera'] },
        { ...sampleBooks[2], id: 'b-fantasy-1', genre: ['Fantasía'] },
      ]);

      const scifiGroup = service.rootGenreGroups().find((g) => g.rootId === 'science-fiction');
      expect(scifiGroup).toBeDefined();
      expect(scifiGroup?.bookCount).toBe(2);
      expect(scifiGroup?.label).toBe('Ciencia ficción');
      expect(scifiGroup?.subgenres.map((s) => s.tag)).toEqual(
        expect.arrayContaining(['Sci-Fi', 'Science Fiction', 'Space Opera'])
      );

      service.setGenres(['root:science-fiction']);
      expect(service.filteredBooks().map((b) => b.id)).toEqual(
        expect.arrayContaining(['b-scifi-1', 'b-scifi-2'])
      );
      expect(service.filteredBooks()).toHaveLength(2);

      // Narrowing to a raw subgenre matches only that book
      service.setGenres(['Space Opera']);
      expect(service.filteredBooks().map((b) => b.id)).toEqual(['b-scifi-2']);
    });
  });
});
