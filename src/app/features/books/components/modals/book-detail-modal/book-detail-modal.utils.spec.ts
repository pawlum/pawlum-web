import { Book, ReadingLog } from '@domain/books/models/book.model';
import {
  getBookProgressPercentage,
  getEbookSyncSummary,
  sortBookLogs,
} from './book-detail-modal.utils';

describe('book detail calculations', () => {
  const book: Book = {
    id: 'book',
    title: 'Book',
    author: 'Author',
    totalPages: 200,
    currentPage: 50,
    status: 'reading',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };

  it('calculates and caps page progress', () => {
    expect(getBookProgressPercentage(book)).toBe(25);
    expect(getBookProgressPercentage({ ...book, currentPage: 250 })).toBe(100);
    expect(getBookProgressPercentage({ ...book, totalPages: 0 })).toBe(0);
    expect(getBookProgressPercentage()).toBe(0);
  });

  it('sorts only the selected book’s logs without mutating the source', () => {
    const logs: ReadingLog[] = [
      {
        id: 'a',
        bookId: 'book',
        date: '2026-01-01',
        createdAt: '2026-01-01T10:00:00Z',
        pagesRead: 1,
        timeSpentMinutes: 1,
      },
      {
        id: 'b',
        bookId: 'book',
        date: '2026-01-01',
        createdAt: '2026-01-01T11:00:00Z',
        pagesRead: 1,
        timeSpentMinutes: 1,
      },
      {
        id: 'c',
        bookId: 'other',
        date: '2026-01-02',
        createdAt: '2026-01-02T10:00:00Z',
        pagesRead: 1,
        timeSpentMinutes: 1,
      },
    ];
    expect(sortBookLogs(logs, 'book').map((log) => log.id)).toEqual(['b', 'a']);
    expect(logs.map((log) => log.id)).toEqual(['a', 'b', 'c']);
  });

  it('returns no eBook summary when progress is unavailable', () => {
    expect(getEbookSyncSummary(book)).toBeNull();
  });
});
