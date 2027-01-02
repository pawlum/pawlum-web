import { buildRootGenreTree } from '@domain/books/utils/genre-taxonomy.utils';
import { computeFormatSyncDelta } from '@domain/books/utils/audiobook-sync.utils';
import { buildSagaAggregations } from '@domain/series/utils/series-volume-gaps.utils';
import { compareLexicographic, getLocaleCollator } from '@core/utils/date-formatter';
import { describe, expect, it } from 'vitest';
import { Book, BookStatus, ReadingLog } from '@domain/books/models/book.model';
import { DEFAULT_CATALOG_FILTER_CRITERIA } from '@features/books/models/catalog-filter.model';
import {
  buildBookSearchIndex,
  computeStatusCounts,
  filterSecondaryIndexedBooks,
  sortBooks,
} from '@features/books/utils/catalog-filter.utils';
import { buildHybridReadingEntries } from '@features/analytics/utils/hybrid-distribution.utils';
import { parseCsvCatalog, serializeBooksToCsv } from '@features/settings/utils/csv-catalog.utils';

const BOOK_COUNT = 5_000;
const LOG_COUNT = 15_000;

const STATUSES: readonly BookStatus[] = ['completed', 'reading', 'pending', 'abandoned'];
const FORMATS = ['Físico', 'Ebook', 'Audiolibro'] as const;
const GENRES = [
  'Fantasía',
  'Ciencia ficción',
  'Historia',
  'Ensayo',
  'Novela negra',
  'Clásicos',
  'Biografía',
  'Terror',
] as const;

function buildSyntheticLibrary(
  bookCount: number,
  logCount: number
): {
  books: Book[];
  logs: ReadingLog[];
} {
  const books: Book[] = [];
  const logs: ReadingLog[] = [];

  for (let i = 0; i < bookCount; i += 1) {
    const status = STATUSES[i % STATUSES.length];
    const totalPages = 180 + ((i * 37) % 820);
    const currentPage =
      status === 'completed'
        ? totalPages
        : status === 'pending'
          ? 0
          : Math.min(totalPages - 1, 20 + ((i * 19) % totalPages));
    const year = 1980 + (i % 46);
    const month = String((i % 12) + 1).padStart(2, '0');
    const day = String((i % 28) + 1).padStart(2, '0');
    const createdAt = `2025-${month}-${day}T10:00:00.000Z`;
    const sagaIndex = Math.floor(i / 3) % 150;

    books.push({
      id: `perf-book-${i}`,
      isbn: `9780000${String(i).padStart(6, '0')}`,
      title: `Chronicles of Archive ${i} — Volume ${(i % 10) + 1}`,
      author: `Author ${(i % 250) + 1}`,
      publisher: `Editorial ${(i % 40) + 1}`,
      publicationYear: year,
      totalPages,
      currentPage,
      status,
      format: FORMATS[i % FORMATS.length],
      rating: status === 'completed' ? 6 + (i % 5) : undefined,
      genre: [GENRES[i % GENRES.length], GENRES[(i + 3) % GENRES.length]],
      series:
        i % 3 === 0
          ? {
              id: `saga-${sagaIndex}`,
              name: `Grand Saga ${sagaIndex}`,
              volumeNumber: (i % 12) + 1,
            }
          : undefined,
      startDate: status !== 'pending' ? `2025-${month}-01` : undefined,
      endDate: status === 'completed' ? `2025-${month}-${day}` : undefined,
      createdAt,
      updatedAt: createdAt,
    });
  }

  for (let i = 0; i < logCount; i += 1) {
    const bookIndex = i % bookCount;
    const year = 2023 + (i % 4);
    const month = String((i % 12) + 1).padStart(2, '0');
    const day = String((i % 28) + 1).padStart(2, '0');
    const isoDate = `${year}-${month}-${day}`;

    logs.push({
      id: `perf-log-${i}`,
      bookId: `perf-book-${bookIndex}`,
      date: isoDate,
      pagesRead: 10 + (i % 65),
      timeSpentMinutes: 15 + (i % 90),
      createdAt: `${isoDate}T20:00:00.000Z`,
    });
  }

  return { books, logs };
}

function measureMs<T>(label: string, fn: () => T): { result: T; elapsedMs: number } {
  const start = performance.now();
  const result = fn();
  const elapsedMs = performance.now() - start;
  // eslint-disable-next-line no-console
  console.info(`[perf] ${label}: ${elapsedMs.toFixed(2)} ms`);
  return { result, elapsedMs };
}

describe('Large-Scale Performance Benchmarks (Opt-In)', () => {
  const { books, logs } = buildSyntheticLibrary(BOOK_COUNT, LOG_COUNT);

  it(`indexes, filters, counts, and sorts ${BOOK_COUNT} books within budget`, () => {
    const { result: index, elapsedMs: indexMs } = measureMs(
      `buildBookSearchIndex (${BOOK_COUNT} books)`,
      () => buildBookSearchIndex(books)
    );
    expect(index).toHaveLength(BOOK_COUNT);
    expect(indexMs).toBeLessThan(1_500);

    const { result: filtered, elapsedMs: filterMs } = measureMs(
      `filterSecondaryIndexedBooks (search + genre + minRating on ${BOOK_COUNT} books)`,
      () =>
        filterSecondaryIndexedBooks(index, {
          ...DEFAULT_CATALOG_FILTER_CRITERIA,
          searchQuery: 'archive 42',
          genres: ['Fantasía'],
          minRating: 3.5,
        })
    );
    expect(filtered.length).toBeGreaterThan(0);
    expect(filterMs).toBeLessThan(250);

    const { result: counts, elapsedMs: countsMs } = measureMs(
      `computeStatusCounts (${BOOK_COUNT} books)`,
      () => computeStatusCounts(books)
    );
    expect(counts.all).toBe(BOOK_COUNT);
    expect(countsMs).toBeLessThan(150);

    const { result: sortedByTitle, elapsedMs: sortTitleMs } = measureMs(
      `sortBooks title-asc (${BOOK_COUNT} books)`,
      () => sortBooks(books, 'title-asc')
    );
    expect(sortedByTitle).toHaveLength(BOOK_COUNT);
    expect(sortTitleMs).toBeLessThan(500);

    const { result: sortedByRating, elapsedMs: sortRatingMs } = measureMs(
      `sortBooks rating-desc (${BOOK_COUNT} books)`,
      () => sortBooks(books, 'rating-desc')
    );
    expect(sortedByRating).toHaveLength(BOOK_COUNT);
    expect(sortRatingMs).toBeLessThan(400);
  });

  it('benchmarks taxonomy, saga aggregation, hybrid sync and collator sorting', () => {
    const taxonomy = measureMs('buildRootGenreTree', () => buildRootGenreTree(books));
    expect(taxonomy.result.length).toBeGreaterThan(0);
    expect(taxonomy.elapsedMs).toBeLessThan(1500);
    const sagas = measureMs('buildSagaAggregations', () => buildSagaAggregations(books, [], []));
    expect(sagas.result).toHaveLength(150);
    expect(sagas.elapsedMs).toBeLessThan(1500);
    const sync = measureMs('computeFormatSyncDelta batch', () =>
      books.map((book) => computeFormatSyncDelta(book.currentPage / book.totalPages, 0.5))
    );
    expect(sync.result).toHaveLength(BOOK_COUNT);
    expect(sync.elapsedMs).toBeLessThan(250);
    const authors = measureMs('sortBooks author-asc', () => sortBooks(books, 'author-asc'));
    expect(authors.result).toHaveLength(BOOK_COUNT);
    expect(authors.elapsedMs).toBeLessThan(500);
    const collator = getLocaleCollator();
    const lexical = measureMs('compareLexicographic sort', () =>
      books.map((book) => book.title).sort(compareLexicographic)
    );
    const locale = measureMs('getLocaleCollator sort', () =>
      books.map((book) => book.author).sort(collator.compare)
    );
    expect(lexical.result).toHaveLength(BOOK_COUNT);
    expect(locale.result).toHaveLength(BOOK_COUNT);
    expect(lexical.elapsedMs).toBeLessThan(500);
    expect(locale.elapsedMs).toBeLessThan(500);
  });

  it(`computes hybrid analytics distribution for ${BOOK_COUNT} books & ${LOG_COUNT} logs within budget`, () => {
    const { result, elapsedMs } = measureMs(
      `buildHybridReadingEntries (${BOOK_COUNT} books + ${LOG_COUNT} logs)`,
      () => buildHybridReadingEntries(books, logs)
    );
    expect(result.entries.length).toBeGreaterThan(0);
    expect(elapsedMs).toBeLessThan(1_500);
  });

  it(`serializes and parses ${BOOK_COUNT} books via RFC 4180 CSV within budget`, () => {
    const { result: csv, elapsedMs: serializeMs } = measureMs(
      `serializeBooksToCsv (${BOOK_COUNT} books)`,
      () => serializeBooksToCsv(books)
    );
    expect(csv.length).toBeGreaterThan(0);
    expect(serializeMs).toBeLessThan(1_500);

    const { result: parsed, elapsedMs: parseMs } = measureMs(
      `parseCsvCatalog (${BOOK_COUNT} books)`,
      () => parseCsvCatalog(csv)
    );
    expect(parsed.validBooks).toHaveLength(BOOK_COUNT);
    expect(parsed.invalidBooksCount).toBe(0);
    expect(parseMs).toBeLessThan(2_500);
  });
});
