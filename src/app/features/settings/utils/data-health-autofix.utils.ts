import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { TabSyncService } from '@core/services/tab-sync.service';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import {
  extractYearFromIsoPrefix,
  suggestCorrectedYear,
} from '../../books/utils/temporal-bounds.utils';
import { DataHealthIssue } from '../models/data-health.model';
import { replaceIsoYearPrefix } from './data-health-analyzers.utils';

export function stageIssueFix(
  issue: DataHealthIssue,
  now: string,
  repairedBooks: Map<string, Book>,
  repairedLogs: Map<string, ReadingLog>,
  dirtyBookIds: Set<string>,
  dirtyLogIds: Set<string>
): boolean {
  const colonIndex = issue.id.indexOf(':');
  if (colonIndex < 0) {
    return false;
  }

  const prefix = issue.id.slice(0, colonIndex);
  const targetKey = issue.id.slice(colonIndex + 1);

  switch (prefix) {
    case 'temporal-book-pubyear': {
      const book = repairedBooks.get(targetKey);
      if (!book || typeof book.publicationYear !== 'number') {
        return false;
      }
      const correctedYear = suggestCorrectedYear(book.publicationYear);
      repairedBooks.set(book.id, {
        ...book,
        publicationYear: correctedYear,
        updatedAt: now,
      });
      dirtyBookIds.add(book.id);
      return true;
    }

    case 'temporal-book-startdate': {
      const book = repairedBooks.get(targetKey);
      const year = extractYearFromIsoPrefix(book?.startDate);
      if (!book || !book.startDate || year === null) {
        return false;
      }
      const correctedYear = suggestCorrectedYear(year);
      repairedBooks.set(book.id, {
        ...book,
        startDate: replaceIsoYearPrefix(book.startDate, correctedYear),
        updatedAt: now,
      });
      dirtyBookIds.add(book.id);
      return true;
    }

    case 'temporal-book-enddate': {
      const book = repairedBooks.get(targetKey);
      const year = extractYearFromIsoPrefix(book?.endDate);
      if (!book || !book.endDate || year === null) {
        return false;
      }
      const correctedYear = suggestCorrectedYear(year);
      repairedBooks.set(book.id, {
        ...book,
        endDate: replaceIsoYearPrefix(book.endDate, correctedYear),
        updatedAt: now,
      });
      dirtyBookIds.add(book.id);
      return true;
    }

    case 'temporal-book-inverted': {
      const book = repairedBooks.get(targetKey);
      if (!book || !book.startDate || !book.endDate) {
        return false;
      }
      repairedBooks.set(book.id, {
        ...book,
        startDate: book.endDate,
        endDate: book.startDate,
        updatedAt: now,
      });
      dirtyBookIds.add(book.id);
      return true;
    }

    case 'temporal-log-date': {
      const log = repairedLogs.get(targetKey);
      const year = extractYearFromIsoPrefix(log?.date);
      if (!log || year === null) {
        return false;
      }
      const correctedYear = suggestCorrectedYear(year);
      repairedLogs.set(log.id, {
        ...log,
        date: replaceIsoYearPrefix(log.date, correctedYear),
      });
      dirtyLogIds.add(log.id);
      return true;
    }

    case 'progress-completed-pages': {
      const book = repairedBooks.get(targetKey);
      if (!book) {
        return false;
      }
      repairedBooks.set(book.id, {
        ...book,
        currentPage: book.totalPages,
        updatedAt: now,
      });
      dirtyBookIds.add(book.id);
      return true;
    }

    case 'progress-pending-progress': {
      const book = repairedBooks.get(targetKey);
      if (!book) {
        return false;
      }
      repairedBooks.set(book.id, {
        ...book,
        status: 'reading',
        updatedAt: now,
      });
      dirtyBookIds.add(book.id);
      return true;
    }

    case 'saga-fragmented-name': {
      const canonicalName = issue.suggestedValueLabel?.trim();
      if (!canonicalName) {
        return false;
      }
      let changed = false;
      for (const [id, book] of repairedBooks.entries()) {
        if (
          book.series?.name &&
          normalizeSeriesKey(book.series.name) === targetKey &&
          book.series.name !== canonicalName
        ) {
          repairedBooks.set(id, {
            ...book,
            series: {
              ...book.series,
              name: canonicalName,
            },
            updatedAt: now,
          });
          dirtyBookIds.add(id);
          changed = true;
        }
      }
      return changed;
    }

    default:
      return false;
  }
}

export async function persistRepairBatch(
  books: Book[],
  logs: ReadingLog[],
  storage: StorageAdapterService,
  bookService: BooksService,
  logService: ReadingLogService,
  tabSync: TabSyncService
): Promise<boolean> {
  if (!books.length) return !logs.length || logService.updateMany(logs);
  if (!logs.length) return bookService.updateMany(books);
  if (!(await storage.persistHealthRepairs(books, logs))) return false;
  await publishRepairBatch(books, logs, bookService, logService, tabSync);
  return true;
}

export async function publishRepairBatch(
  books: Book[],
  logs: ReadingLog[],
  bookService: BooksService,
  logService: ReadingLogService,
  tabSync: TabSyncService
): Promise<void> {
  const booksById = new Map(books.map((book) => [book.id, book]));
  const logsById = new Map(logs.map((log) => [log.id, log]));
  await Promise.all([
    books.length
      ? bookService.replaceAll(
          bookService.books().map((book) => booksById.get(book.id) ?? book),
          { skipStorageWrite: true }
        )
      : Promise.resolve(),
    logs.length
      ? logService.replaceAll(
          logService.readingLogs().map((log) => logsById.get(log.id) ?? log),
          { skipStorageWrite: true }
        )
      : Promise.resolve(),
  ]);
  if (books.length) tabSync.notify('books');
  if (logs.length) tabSync.notify('readingLogs');
}
