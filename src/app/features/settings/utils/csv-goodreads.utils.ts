import { Book, BookStatus } from '@domain/books/models/book.model';
import { getBookFormats } from '@domain/books/utils/book-format.utils';
import {
  normalizeShelfList,
  parseRawGenreInput,
} from '@domain/books/utils/tag-normalization.utils';
import {
  generateFallbackId,
  getCell,
  mapExternalFormat,
  mapExternalStatus,
  normalizeExternalDate,
  parseExternalRating,
  parsePositiveInt,
  stripExcelIsbnWrapper,
} from './csv-external-common.utils';
import { serializeCsvCell, UTF8_BOM } from './csv-primitives.utils';

export const GOODREADS_CSV_COLUMNS = [
  'Book Id',
  'Title',
  'Author',
  'Additional Authors',
  'ISBN',
  'ISBN13',
  'My Rating',
  'Publisher',
  'Binding',
  'Number of Pages',
  'Year Published',
  'Date Read',
  'Date Added',
  'Bookshelves',
  'Exclusive Shelf',
  'My Review',
  'Private Notes',
  'Read Count',
] as const;

type GoodreadsColumnName = (typeof GOODREADS_CSV_COLUMNS)[number];

const GOODREADS_EXCLUSIVE_SHELF_SET = new Set([
  'read',
  'currently-reading',
  'to-read',
  'did-not-finish',
  'dnf',
]);

export function mapGoodreadsRow(
  row: readonly string[],
  headerIndex: ReadonlyMap<string, number>
): Record<string, unknown> {
  const nowIso = new Date().toISOString();
  const title = getCell(row, headerIndex, 'title');
  const primaryAuthor = getCell(row, headerIndex, 'author');
  const additionalAuthors = getCell(row, headerIndex, 'additional authors');
  const author =
    primaryAuthor && additionalAuthors
      ? `${primaryAuthor}, ${additionalAuthors}`
      : primaryAuthor || additionalAuthors;

  const status = mapExternalStatus(getCell(row, headerIndex, 'exclusive shelf'));
  const totalPages = parsePositiveInt(getCell(row, headerIndex, 'number of pages')) ?? 1;
  const currentPage = status === 'completed' ? totalPages : 0;
  const rating = parseExternalRating(getCell(row, headerIndex, 'my rating'), 5);

  const isbn13 = stripExcelIsbnWrapper(getCell(row, headerIndex, 'isbn13'));
  const isbn10 = stripExcelIsbnWrapper(getCell(row, headerIndex, 'isbn'));
  const isbn = isbn13 || isbn10 || undefined;

  const publisher = getCell(row, headerIndex, 'publisher') || undefined;
  const publicationYear =
    parsePositiveInt(getCell(row, headerIndex, 'year published')) ??
    parsePositiveInt(getCell(row, headerIndex, 'original publication year'));

  const endDate = normalizeExternalDate(getCell(row, headerIndex, 'date read'));
  const addedDate = normalizeExternalDate(getCell(row, headerIndex, 'date added'));
  const createdAt = addedDate ? `${addedDate}T00:00:00.000Z` : nowIso;

  const rawShelves = getCell(row, headerIndex, 'bookshelves');
  const genre = rawShelves
    ? parseRawGenreInput(rawShelves).filter(
        (tag) => !GOODREADS_EXCLUSIVE_SHELF_SET.has(tag.toLowerCase())
      )
    : [];

  const formats = mapExternalFormat(getCell(row, headerIndex, 'binding'));
  const review = getCell(row, headerIndex, 'my review');
  const privateNotes = getCell(row, headerIndex, 'private notes');
  const notes = [review, privateNotes].filter((part) => part.length > 0).join('\n\n') || undefined;

  const candidate: Record<string, unknown> = {
    id: generateFallbackId(),
    title,
    author,
    status,
    totalPages,
    currentPage,
    createdAt,
    updatedAt: nowIso,
  };

  if (formats.length > 0) {
    candidate['formats'] = formats;
    candidate['format'] = formats[0];
  }
  if (rating !== undefined) candidate['rating'] = rating;
  if (isbn) candidate['isbn'] = isbn;
  if (publisher) candidate['publisher'] = publisher;
  if (publicationYear !== undefined) candidate['publicationYear'] = publicationYear;
  if (endDate) candidate['endDate'] = endDate;
  if (genre.length > 0) {
    candidate['genre'] = genre;
    const shelves = normalizeShelfList(genre);
    if (shelves.length > 0) candidate['shelves'] = shelves;
  }
  if (notes) candidate['notes'] = notes;

  return candidate;
}

function mapStatusToGoodreadsShelf(status: BookStatus): string {
  switch (status) {
    case 'completed':
      return 'read';
    case 'reading':
      return 'currently-reading';
    case 'pending':
    case 'abandoned':
    case 'discarded':
      return 'to-read';
  }
}

function mapFormatToGoodreadsBinding(book: Book): string {
  const firstFormat = getBookFormats(book)[0]?.toLowerCase() ?? '';
  if (!firstFormat) return '';
  if (firstFormat.includes('ebook')) return 'Kindle Edition';
  if (firstFormat.includes('audio')) return 'Audiobook';
  if (firstFormat.includes('físico') || firstFormat.includes('fisico')) return 'Paperback';
  return getBookFormats(book)[0] ?? '';
}

function extractGoodreadsField(book: Book, column: GoodreadsColumnName): string {
  const cleanIsbn = (book.isbn ?? '').replace(/[^0-9Xx]/g, '');

  switch (column) {
    case 'Book Id':
      return '';
    case 'Title':
      return book.title;
    case 'Author':
      return book.author;
    case 'Additional Authors':
      return '';
    case 'ISBN':
      return cleanIsbn.length === 10 ? cleanIsbn : '';
    case 'ISBN13':
      return cleanIsbn.length === 13 ? cleanIsbn : '';
    case 'My Rating':
      return book.rating !== undefined && book.rating > 0
        ? String(Math.min(5, Math.max(1, Math.round(book.rating / 2))))
        : '0';
    case 'Publisher':
      return book.publisher ?? '';
    case 'Binding':
      return mapFormatToGoodreadsBinding(book);
    case 'Number of Pages':
      return String(book.totalPages);
    case 'Year Published':
      return book.publicationYear !== undefined ? String(book.publicationYear) : '';
    case 'Date Read':
      return book.endDate ? book.endDate.slice(0, 10).replace(/-/g, '/') : '';
    case 'Date Added':
      return book.createdAt.slice(0, 10).replace(/-/g, '/');
    case 'Bookshelves': {
      const merged: string[] = [];
      const seen = new Set<string>();
      for (const tag of [...(book.shelves ?? []), ...(book.genre ?? [])]) {
        const key = tag.trim().toLowerCase();
        if (key && !seen.has(key)) {
          seen.add(key);
          merged.push(tag);
        }
      }
      if (
        (book.status === 'abandoned' || book.status === 'discarded') &&
        !seen.has('did-not-finish')
      ) {
        merged.push('did-not-finish');
      }
      return merged.join(', ');
    }
    case 'Exclusive Shelf':
      return mapStatusToGoodreadsShelf(book.status);
    case 'My Review':
      return book.notes ?? '';
    case 'Private Notes':
      return book.discardReason ?? '';
    case 'Read Count':
      return String((book.readHistory?.length ?? 0) + (book.status === 'completed' ? 1 : 0));
  }
}

/**
 * Exports BookStack books into a Goodreads-compatible CSV string with UTF-8 BOM
 * and strict CSV formula-injection neutralization.
 */
export function exportBooksToGoodreadsCsv(books: readonly Book[]): string {
  const headerRow = GOODREADS_CSV_COLUMNS.join(',');
  const dataRows = books.map((book) =>
    GOODREADS_CSV_COLUMNS.map((column) =>
      serializeCsvCell(extractGoodreadsField(book, column))
    ).join(',')
  );
  return `${UTF8_BOM}${[headerRow, ...dataRows].join('\r\n')}`;
}
