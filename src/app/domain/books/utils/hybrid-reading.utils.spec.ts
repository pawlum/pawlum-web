import { describe, expect, it } from 'vitest';
import { Book, ReadingLog } from '../models/book.model';
import { buildHybridReadingEntries, computeAnnualHybridProgress } from './hybrid-reading.utils';

const book: Book = {
  id: 'b',
  title: 'Book',
  author: 'Author',
  totalPages: 100,
  currentPage: 100,
  status: 'completed',
  startDate: '2025-01-01',
  endDate: '2025-01-03',
  createdAt: '2025-01-01',
  updatedAt: '2025-01-03',
};
const log: ReadingLog = {
  id: 'l',
  bookId: 'b',
  date: '2025-01-02',
  pagesRead: 30,
  createdAt: '2025-01-02',
};

describe('hybrid reading progress', () => {
  it('combines logged and inferred pages without double counting', () => {
    const date = new Date(2025, 11, 31);
    const { entries } = buildHybridReadingEntries([book], [log], date);
    expect(entries.filter((entry) => !entry.isInferred).map((entry) => entry.pages)).toEqual([30]);
    expect(
      entries.filter((entry) => entry.isInferred).reduce((sum, entry) => sum + entry.pages, 0)
    ).toBe(70);
    expect(computeAnnualHybridProgress([book], [log], date)).toEqual({
      year: 2025,
      completedBooks: 1,
      pagesRead: 100,
    });
  });
  it('does not infer negative pages when logs exceed book progress', () => {
    const entries = buildHybridReadingEntries(
      [book],
      [{ ...log, pagesRead: 120 }],
      new Date(2025, 11, 31)
    ).entries;
    expect(entries).toHaveLength(1);
    expect(entries[0].pages).toBe(120);
  });
});
