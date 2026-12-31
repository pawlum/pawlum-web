import type { BooksService } from '@domain/books/services/books.service';
import type { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import type { I18nService } from '@core/i18n/i18n.service';
import type { ReaderContextLoadResult } from '../services/reader-persistence.service';

export async function loadReaderBookAndFile(
  bookId: string,
  booksService: BooksService,
  ebookStorage: EbookStorageService,
  i18n: I18nService
): Promise<ReaderContextLoadResult> {
  if (!bookId) {
    return {
      ok: false,
      book: null,
      error: {
        code: 'BOOK_NOT_FOUND',
        message: i18n.t().reader.errorBookNotFoundDesc,
      },
    };
  }

  try {
    const foundBook = await booksService.getById(bookId);
    if (!foundBook) {
      return {
        ok: false,
        book: null,
        error: {
          code: 'BOOK_NOT_FOUND',
          message: i18n.t().reader.errorBookNotFoundDesc,
        },
      };
    }

    const record = await ebookStorage.getFile(bookId);
    if (!record?.blob) {
      return {
        ok: false,
        book: foundBook,
        error: {
          code: 'FILE_MISSING',
          message: i18n.t().reader.errorFileMissingDesc,
        },
      };
    }

    return {
      ok: true,
      book: foundBook,
      blob: record.blob,
      fileName: record.fileName || foundBook.ebook?.fileName || 'book.epub',
    };
  } catch (error: unknown) {
    return {
      ok: false,
      book: null,
      error: {
        code: 'RENDER_FAILED',
        message: error instanceof Error ? error.message : i18n.t().reader.errorLoadFailedDesc,
      },
    };
  }
}
