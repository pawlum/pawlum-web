import { vi } from 'vitest';
import {
  BookSchema,
  ReadingLogSchema,
  parseStoredBooks,
  parseStoredReadingLogs,
} from '@domain/books/schemas/book.schema';

describe('book.schema', () => {
  const validBook = {
    id: 'b-1',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 688,
    currentPage: 120,
    status: 'reading',
    format: 'Físico',
    series: {
      id: 's-1',
      name: 'Dune Chronicles',
      volumeNumber: 1,
    },
    rating: 9.5,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-02T10:00:00.000Z',
  };

  const validLog = {
    id: 'l-1',
    bookId: 'b-1',
    date: '2026-01-02',
    pagesRead: 45,
    timeSpentMinutes: 60,
    notes: 'Great opening chapters',
    createdAt: '2026-01-02T11:00:00.000Z',
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects oversized purchase currencies', () => {
    expect(BookSchema.safeParse({ ...validBook, purchaseCurrency: 'EURO' }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, purchaseCurrency: 'EUR' }).success).toBe(true);
  });

  it('should accept valid Book and ReadingLog payloads', () => {
    expect(BookSchema.safeParse(validBook).success).toBe(true);
    expect(ReadingLogSchema.safeParse(validLog).success).toBe(true);
  });

  it('should reject invalid Book payloads (empty title, 0 or negative pages, currentPage exceeding totalPages, invalid status, out-of-range rating, unsafe coverUrl)', () => {
    expect(BookSchema.safeParse({ ...validBook, title: '' }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, totalPages: 0 }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, totalPages: -1 }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, totalPages: 100, currentPage: 105 }).success).toBe(
      false
    );
    expect(BookSchema.safeParse({ ...validBook, status: 'archived' }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, rating: 11 }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, coverUrl: 'javascript:alert(1)' }).success).toBe(
      false
    );
    expect(
      BookSchema.safeParse({ ...validBook, coverUrl: 'data:text/html,<script>1</script>' }).success
    ).toBe(false);
    expect(
      BookSchema.safeParse({
        ...validBook,
        coverUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      }).success
    ).toBe(false);
    expect(
      BookSchema.safeParse({ ...validBook, coverUrl: 'http://example.com/cover.jpg' }).success
    ).toBe(false);
    expect(
      BookSchema.safeParse({
        ...validBook,
        coverUrl: 'https://covers.openlibrary.org/b/id/1-M.jpg',
      }).success
    ).toBe(true);
    expect(
      BookSchema.safeParse({ ...validBook, coverUrl: 'data:image/webp;base64,abc' }).success
    ).toBe(true);
    expect(BookSchema.safeParse({ ...validBook, coverUrl: 'idb-cover://book-1' }).success).toBe(
      true
    );
    expect(BookSchema.safeParse({ ...validBook, coverUrl: 'idb-cover://' }).success).toBe(false);
    expect(
      BookSchema.safeParse({ ...validBook, coverUrl: 'idb-cover://bad<script>' }).success
    ).toBe(false);
  });

  it('should reject invalid ReadingLog payloads', () => {
    expect(ReadingLogSchema.safeParse({ ...validLog, bookId: '' }).success).toBe(false);
    expect(ReadingLogSchema.safeParse({ ...validLog, pagesRead: -5 }).success).toBe(false);
    expect(ReadingLogSchema.safeParse({ ...validLog, source: 'podcast' }).success).toBe(false);
    expect(ReadingLogSchema.safeParse({ ...validLog, progressPercentDelta: -0.1 }).success).toBe(
      false
    );
    expect(ReadingLogSchema.safeParse({ ...validLog, progressPercentDelta: 100.1 }).success).toBe(
      false
    );
    expect(ReadingLogSchema.safeParse({ ...validLog, startFraction: 1.5 }).success).toBe(false);
    expect(ReadingLogSchema.safeParse({ ...validLog, endFraction: -0.01 }).success).toBe(false);
  });

  it('should accept optional hybrid sync ReadingLog fields within bounds', () => {
    expect(
      ReadingLogSchema.safeParse({
        ...validLog,
        pagesRead: 0,
        source: 'audiobook',
        progressPercentDelta: 4.25,
        startFraction: 0.1234,
        endFraction: 0.1659,
      }).success
    ).toBe(true);
  });

  it('should filter out corrupted records safely in parseStoredBooks and parseStoredReadingLogs', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const parsedBooks = parseStoredBooks([validBook, { id: 'broken', totalPages: -10 }, null]);
    expect(parsedBooks).toHaveLength(1);
    expect(parsedBooks[0].id).toBe('b-1');

    const parsedLogs = parseStoredReadingLogs([validLog, { id: 'bad-log', pagesRead: -1 }]);
    expect(parsedLogs).toHaveLength(1);
    expect(parsedLogs[0].id).toBe('l-1');

    expect(warnSpy).toHaveBeenCalledTimes(3);
  });

  it('normalizes legacy stored books with totalPages === 0 to totalPages: 1 (regression)', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const parsedBooks = parseStoredBooks([
      { ...validBook, id: 'legacy-zero', totalPages: 0, currentPage: 0 },
      { ...validBook, id: 'invalid-progress', totalPages: 0, currentPage: 5 },
    ]);

    expect(parsedBooks).toHaveLength(1);
    expect(parsedBooks[0].id).toBe('legacy-zero');
    expect(parsedBooks[0].totalPages).toBe(1);
    expect(parsedBooks[0].currentPage).toBe(0);
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('should accept historical publicationYear values while rejecting impossible future years', () => {
    expect(BookSchema.safeParse({ ...validBook, publicationYear: 1605 }).success).toBe(true);
    expect(BookSchema.safeParse({ ...validBook, publicationYear: 1 }).success).toBe(true);
    expect(BookSchema.safeParse({ ...validBook, publicationYear: 0 }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, publicationYear: 2925 }).success).toBe(false);
  });

  it('should validate multi-format formats[] with max(10) bound and preserve legacy format', () => {
    expect(
      BookSchema.safeParse({ ...validBook, format: 'Físico', formats: ['Físico', 'Ebook'] }).success
    ).toBe(true);
    expect(
      BookSchema.safeParse({
        ...validBook,
        formats: Array.from({ length: 11 }, (_, i) => `Format-${i}`),
      }).success
    ).toBe(false);
  });

  it('accepts optional synopsis up to 10,000 characters and rejects longer ones', () => {
    expect(
      BookSchema.safeParse({
        ...validBook,
        synopsis: 'A'.repeat(10_000),
      }).success
    ).toBe(true);

    expect(
      BookSchema.safeParse({
        ...validBook,
        synopsis: 'A'.repeat(10_001),
      }).success
    ).toBe(false);
  });

  it('accepts discarded status and optional discardReason up to 300 chars', () => {
    expect(
      BookSchema.safeParse({
        ...validBook,
        status: 'discarded',
      }).success
    ).toBe(true);

    expect(
      BookSchema.safeParse({
        ...validBook,
        status: 'discarded',
        discardReason: 'R'.repeat(300),
      }).success
    ).toBe(true);

    expect(
      BookSchema.safeParse({
        ...validBook,
        status: 'discarded',
        discardReason: 'R'.repeat(301),
      }).success
    ).toBe(false);
  });

  it('validates readHistory sessions and enforces array/notes bounds', () => {
    expect(
      BookSchema.safeParse({
        ...validBook,
        readHistory: [
          {
            id: 'rh-1',
            startDate: '2024-01-05',
            finishDate: '2024-01-20',
            rating: 9,
            notes: 'First read',
          },
        ],
      }).success
    ).toBe(true);

    expect(
      BookSchema.safeParse({
        ...validBook,
        readHistory: [{ id: 'rh-bad', finishDate: 'not-a-date' }],
      }).success
    ).toBe(false);

    const tooManySessions = Array.from({ length: 51 }, (_, idx) => ({
      id: `rh-${idx}`,
      finishDate: '2024-01-20',
    }));
    expect(
      BookSchema.safeParse({
        ...validBook,
        readHistory: tooManySessions,
      }).success
    ).toBe(false);
  });

  it('validates extended publishing, literary classification, ownership, and purchase fields with backward compatibility', () => {
    // Legacy book without new fields continues to parse cleanly
    expect(BookSchema.safeParse(validBook).success).toBe(true);

    // Valid full extended metadata
    const extended = BookSchema.safeParse({
      ...validBook,
      language: 'es',
      translators: ['Domingo Santos', 'Rafael Marín'],
      asin: 'B08XYZ1234',
      literaryCategory: 'fiction',
      ownershipStatus: 'owned',
      purchasePrice: 18.95,
      purchaseCurrency: 'eur',
      purchaseDate: '2026-03-15',
    });
    expect(extended.success).toBe(true);
    if (extended.success) {
      expect(extended.data.purchaseCurrency).toBe('EUR');
    }

    // Invalid bounds
    expect(BookSchema.safeParse({ ...validBook, language: '' }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, language: 'a'.repeat(33) }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, translators: [''] }).success).toBe(false);
    expect(
      BookSchema.safeParse({
        ...validBook,
        translators: Array.from({ length: 16 }, (_, i) => `Translator ${i}`),
      }).success
    ).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, asin: '' }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, asin: 'X'.repeat(21) }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, literaryCategory: 'poetry' }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, ownershipStatus: 'sold' }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, purchasePrice: -1 }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, purchasePrice: 1_000_001 }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, purchaseCurrency: 'EURO' }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, purchaseCurrency: '12A' }).success).toBe(false);
    expect(BookSchema.safeParse({ ...validBook, purchaseDate: '2026/03/15' }).success).toBe(false);
  });
});
