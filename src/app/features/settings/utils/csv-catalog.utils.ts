import { Book, BookStatus } from '@domain/books/models/book.model';
import { BookSchema } from '@domain/books/schemas/book.schema';
import { deduplicateBookFormats, getBookFormats } from '@domain/books/utils/book-format.utils';
import {
  normalizeShelfList,
  parseRawGenreInput,
} from '@domain/books/utils/tag-normalization.utils';
import { ExternalCsvPresetId } from '../models/data-portability.model';
import { normalizeImportedBookCandidate } from '../schemas/backup.schema';
import {
  detectExternalCsvPreset,
  mapExternalCsvRowToBookCandidate,
} from './csv-external-presets.utils';
import {
  parseRfc4180Rows,
  sanitizeCsvFormula,
  serializeCsvCell,
  stripCsvFormulaGuard,
  UTF8_BOM,
} from './csv-primitives.utils';

export { parseRfc4180Rows, sanitizeCsvFormula, serializeCsvCell, stripCsvFormulaGuard, UTF8_BOM };

export const CSV_COLUMNS = [
  'id',
  'title',
  'author',
  'status',
  'totalPages',
  'currentPage',
  'format',
  'rating',
  'startDate',
  'endDate',
  'seriesName',
  'seriesOrder',
  'isbn',
  'publisher',
  'publicationYear',
  'genre',
  'shelves',
  'lentTo',
  'lentDate',
  'lentNotes',
  'synopsis',
  'notes',
  'discardReason',
  'createdAt',
  'updatedAt',
  'language',
  'translators',
  'asin',
  'literaryCategory',
  'ownershipStatus',
  'purchasePrice',
  'purchaseCurrency',
  'purchaseDate',
  'totalChapters',
  'currentChapter',
] as const;

type CsvColumnName = (typeof CSV_COLUMNS)[number];

function generateBookUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `book-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function slugifySeries(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractCsvField(book: Book, column: CsvColumnName): string {
  switch (column) {
    case 'id':
      return book.id;
    case 'title':
      return book.title;
    case 'author':
      return book.author;
    case 'status':
      return book.status;
    case 'totalPages':
      return String(book.totalPages);
    case 'currentPage':
      return String(book.currentPage);
    case 'format':
      return getBookFormats(book).join(' | ');
    case 'rating':
      return book.rating !== undefined ? String(book.rating) : '';
    case 'startDate':
      return book.startDate ?? '';
    case 'endDate':
      return book.endDate ?? '';
    case 'seriesName':
      return book.series?.name ?? book.seriesInfo?.seriesName ?? '';
    case 'seriesOrder': {
      const order = book.series?.volumeNumber ?? book.seriesInfo?.orderInSeries;
      return order !== undefined ? String(order) : '';
    }
    case 'isbn':
      return book.isbn ?? '';
    case 'publisher':
      return book.publisher ?? '';
    case 'publicationYear':
      return book.publicationYear !== undefined ? String(book.publicationYear) : '';
    case 'genre':
      return book.genre && book.genre.length > 0 ? book.genre.join('; ') : '';
    case 'shelves':
      return book.shelves && book.shelves.length > 0 ? book.shelves.join('; ') : '';
    case 'lentTo':
      return book.loan?.borrower ?? '';
    case 'lentDate':
      return book.loan?.lentDate ?? '';
    case 'lentNotes':
      return book.loan?.notes ?? '';
    case 'synopsis':
      return book.synopsis ?? '';
    case 'notes':
      return book.notes ?? '';
    case 'discardReason':
      return book.discardReason ?? '';
    case 'createdAt':
      return book.createdAt;
    case 'updatedAt':
      return book.updatedAt;
    case 'language':
      return book.language ?? '';
    case 'translators':
      return book.translators && book.translators.length > 0 ? book.translators.join(' | ') : '';
    case 'asin':
      return book.asin ?? '';
    case 'literaryCategory':
      return book.literaryCategory ?? '';
    case 'ownershipStatus':
      return book.ownershipStatus ?? '';
    case 'purchasePrice':
      return book.purchasePrice !== undefined ? String(book.purchasePrice) : '';
    case 'purchaseCurrency':
      return book.purchaseCurrency ?? '';
    case 'purchaseDate':
      return book.purchaseDate ?? '';
    case 'totalChapters':
      return book.totalChapters !== undefined ? String(book.totalChapters) : '';
    case 'currentChapter':
      return book.currentChapter !== undefined ? String(book.currentChapter) : '';
  }
}

function mapCsvRowToBookCandidate(
  row: readonly string[],
  headerIndex: ReadonlyMap<string, number>
): Record<string, unknown> {
  const getCell = (column: CsvColumnName): string => {
    const idx = headerIndex.get(column.toLowerCase());
    return idx !== undefined ? (row[idx] ?? '').trim() : '';
  };
  const getAliasCell = (column: string): string => {
    const idx = headerIndex.get(column.toLowerCase());
    return idx !== undefined ? (row[idx] ?? '').trim() : '';
  };

  const nowIso = new Date().toISOString();
  const id = getCell('id') || generateBookUuid();
  const title = getCell('title');
  const author = getCell('author');
  const status = (getCell('status') || 'pending') as BookStatus;
  const currentPageRaw = getCell('currentPage');
  const parsedCurrentPage = currentPageRaw ? Number.parseInt(currentPageRaw, 10) : 0;
  const currentPage =
    Number.isFinite(parsedCurrentPage) && parsedCurrentPage >= 0 ? parsedCurrentPage : 0;
  const totalPagesRaw = getCell('totalPages');
  const parsedTotalPages = totalPagesRaw ? Number.parseInt(totalPagesRaw, 10) : Number.NaN;
  const totalPages =
    Number.isFinite(parsedTotalPages) && parsedTotalPages >= 1
      ? parsedTotalPages
      : Math.max(1, currentPage);

  const ratingRaw = getCell('rating');
  const rating = ratingRaw ? Number.parseFloat(ratingRaw) : undefined;
  const seriesName = getCell('seriesName');
  const seriesOrderRaw = getCell('seriesOrder');
  const seriesOrder = seriesOrderRaw ? Number.parseInt(seriesOrderRaw, 10) : undefined;
  const formatRaw = getCell('format') || getAliasCell('formats') || undefined;
  const parsedFormats = formatRaw ? deduplicateBookFormats(formatRaw.split(/[|;,]/)) : [];
  const startDate = getCell('startDate') || undefined;
  const endDate = getCell('endDate') || undefined;
  const isbn = getCell('isbn') || undefined;
  const publisher = getCell('publisher') || undefined;
  const publicationYearRaw = getCell('publicationYear');
  const publicationYear = publicationYearRaw ? Number.parseInt(publicationYearRaw, 10) : undefined;
  const genreRaw = getCell('genre') || getAliasCell('genres') || getAliasCell('tags');
  const genre = genreRaw ? parseRawGenreInput(genreRaw) : undefined;
  const shelvesRaw = getCell('shelves');
  const shelves = shelvesRaw ? normalizeShelfList(shelvesRaw.split(/[,;|]/)) : undefined;
  const lentTo = getCell('lentTo');
  const lentDate = getCell('lentDate');
  const lentNotes = getCell('lentNotes');
  const synopsis = getCell('synopsis') || getAliasCell('description') || undefined;
  const notes = getCell('notes') || undefined;
  const discardReason = getCell('discardReason') || undefined;
  const createdAt = getCell('createdAt') || nowIso;
  const updatedAt = getCell('updatedAt') || nowIso;
  const language = getCell('language') || undefined;
  const translatorsRaw = getCell('translators');
  const translators = translatorsRaw
    ? translatorsRaw
        .split('|')
        .map((t) => t.trim())
        .filter((t) => t.length > 0)
    : undefined;
  const asin = getCell('asin') || undefined;
  const literaryCategory = getCell('literaryCategory') || undefined;
  const ownershipStatus = getCell('ownershipStatus') || undefined;
  const purchasePriceRaw = getCell('purchasePrice');
  const purchasePrice = purchasePriceRaw ? Number.parseFloat(purchasePriceRaw) : undefined;
  const purchaseCurrency = getCell('purchaseCurrency') || undefined;
  const purchaseDate = getCell('purchaseDate') || undefined;
  const totalChaptersRaw = getCell('totalChapters');
  const totalChapters = totalChaptersRaw ? Number.parseInt(totalChaptersRaw, 10) : undefined;
  const currentChapterRaw = getCell('currentChapter');
  const currentChapter = currentChapterRaw ? Number.parseInt(currentChapterRaw, 10) : undefined;

  const candidate: Record<string, unknown> = {
    id,
    title,
    author,
    status,
    totalPages,
    currentPage,
    createdAt,
    updatedAt,
  };

  if (parsedFormats.length > 0) {
    candidate['formats'] = parsedFormats;
    candidate['format'] = parsedFormats[0];
  }
  if (rating !== undefined && !Number.isNaN(rating)) candidate['rating'] = rating;
  if (startDate) candidate['startDate'] = startDate;
  if (endDate) candidate['endDate'] = endDate;
  if (isbn) candidate['isbn'] = isbn;
  if (publisher) candidate['publisher'] = publisher;
  if (publicationYear !== undefined && !Number.isNaN(publicationYear)) {
    candidate['publicationYear'] = publicationYear;
  }
  if (genre && genre.length > 0) candidate['genre'] = genre;
  if (shelves && shelves.length > 0) candidate['shelves'] = shelves;
  if (lentTo) {
    candidate['loan'] = {
      borrower: lentTo,
      lentDate: lentDate || nowIso.slice(0, 10),
      ...(lentNotes ? { notes: lentNotes } : {}),
    };
  }
  if (synopsis) candidate['synopsis'] = synopsis;
  if (notes) candidate['notes'] = notes;
  if (discardReason) candidate['discardReason'] = discardReason;
  if (language) candidate['language'] = language;
  if (translators && translators.length > 0) candidate['translators'] = translators;
  if (asin) candidate['asin'] = asin;
  if (literaryCategory) candidate['literaryCategory'] = literaryCategory;
  if (ownershipStatus) candidate['ownershipStatus'] = ownershipStatus;
  if (purchasePrice !== undefined && Number.isFinite(purchasePrice)) {
    candidate['purchasePrice'] = purchasePrice;
  }
  if (purchaseCurrency) candidate['purchaseCurrency'] = purchaseCurrency;
  if (purchaseDate) candidate['purchaseDate'] = purchaseDate;
  if (totalChapters !== undefined && Number.isFinite(totalChapters)) {
    candidate['totalChapters'] = totalChapters;
  }
  if (currentChapter !== undefined && Number.isFinite(currentChapter)) {
    candidate['currentChapter'] = currentChapter;
  }
  if (seriesName) {
    candidate['series'] = {
      id: slugifySeries(seriesName) || generateBookUuid(),
      name: seriesName,
      ...(seriesOrder !== undefined && !Number.isNaN(seriesOrder)
        ? { volumeNumber: seriesOrder }
        : {}),
    };
  }

  return candidate;
}

export function serializeBooksToCsv(books: readonly Book[]): string {
  const headerRow = CSV_COLUMNS.join(',');
  const dataRows = books.map((book) =>
    CSV_COLUMNS.map((column) => serializeCsvCell(extractCsvField(book, column))).join(',')
  );
  return `${UTF8_BOM}${[headerRow, ...dataRows].join('\r\n')}`;
}

export function parseCsvCatalog(rawCsv: string): {
  validBooks: Book[];
  invalidBooksCount: number;
  detectedSourcePreset?: ExternalCsvPresetId;
} {
  const cleaned = rawCsv.startsWith(UTF8_BOM) ? rawCsv.slice(1) : rawCsv;
  const rows = parseRfc4180Rows(cleaned);
  if (rows.length < 2) return { validBooks: [], invalidBooksCount: 0 };

  const headers = rows[0].map((header) => header.trim().toLowerCase());
  const headerIndex = new Map<string, number>();
  headers.forEach((header, idx) => {
    if (header.length > 0) headerIndex.set(header, idx);
  });

  const detectedSourcePreset = detectExternalCsvPreset(headerIndex);
  if (!detectedSourcePreset && (!headerIndex.has('title') || !headerIndex.has('author'))) {
    return { validBooks: [], invalidBooksCount: 0 };
  }

  const validBooks: Book[] = [];
  let invalidBooksCount = 0;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.every((cell) => cell.trim() === '')) continue;

    const candidate = detectedSourcePreset
      ? mapExternalCsvRowToBookCandidate(detectedSourcePreset, row, headerIndex)
      : mapCsvRowToBookCandidate(row, headerIndex);
    const parsed = BookSchema.safeParse(normalizeImportedBookCandidate(candidate));
    if (parsed.success) validBooks.push(parsed.data);
    else invalidBooksCount++;
  }

  return {
    validBooks,
    invalidBooksCount,
    ...(detectedSourcePreset ? { detectedSourcePreset } : {}),
  };
}

export function detectImportFormat(fileName: string, rawContent: string): 'json' | 'csv' {
  const lowerName = fileName.trim().toLowerCase();
  if (lowerName.endsWith('.json')) return 'json';
  if (lowerName.endsWith('.csv')) return 'csv';
  if (lowerName.includes('.')) {
    throw new Error('Unsupported backup file extension. Use .json or .csv.');
  }
  return rawContent.trimStart().startsWith('{') ? 'json' : 'csv';
}
