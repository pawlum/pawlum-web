import { BookStatus } from '@domain/books/models/book.model';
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
  slugifySeries,
  stripBasicHtml,
  extractCalibreIsbn,
} from './csv-external-common.utils';

export function mapStoryGraphRow(
  row: readonly string[],
  headerIndex: ReadonlyMap<string, number>
): Record<string, unknown> {
  const nowIso = new Date().toISOString();
  const title = getCell(row, headerIndex, 'title');
  const author = getCell(row, headerIndex, 'authors') || getCell(row, headerIndex, 'author');
  const status = mapExternalStatus(getCell(row, headerIndex, 'read status'));
  const totalPages = parsePositiveInt(getCell(row, headerIndex, 'number of pages')) ?? 1;
  const currentPage = status === 'completed' ? totalPages : 0;
  const rating = parseExternalRating(getCell(row, headerIndex, 'star rating'), 5);

  const isbn = stripExcelIsbnWrapper(getCell(row, headerIndex, 'isbn/uid')) || undefined;
  const formats = mapExternalFormat(getCell(row, headerIndex, 'format'));

  const lastDateRaw =
    getCell(row, headerIndex, 'last date read') ||
    getCell(row, headerIndex, 'dates read').split('-').pop() ||
    '';
  const endDate = normalizeExternalDate(lastDateRaw);
  const addedDate = normalizeExternalDate(getCell(row, headerIndex, 'date added'));
  const createdAt = addedDate ? `${addedDate}T00:00:00.000Z` : nowIso;

  const tagsRaw = [getCell(row, headerIndex, 'tags'), getCell(row, headerIndex, 'moods')]
    .filter((part) => part.length > 0)
    .join(', ');
  const genre = tagsRaw ? parseRawGenreInput(tagsRaw) : [];
  const notes = getCell(row, headerIndex, 'review') || undefined;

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
  if (endDate) candidate['endDate'] = endDate;
  if (genre.length > 0) {
    candidate['genre'] = genre;
    const shelves = normalizeShelfList(genre);
    if (shelves.length > 0) candidate['shelves'] = shelves;
  }
  if (notes) candidate['notes'] = notes;

  return candidate;
}

export function mapCalibreRow(
  row: readonly string[],
  headerIndex: ReadonlyMap<string, number>
): Record<string, unknown> {
  const nowIso = new Date().toISOString();
  const title = getCell(row, headerIndex, 'title');
  const rawAuthors = getCell(row, headerIndex, 'authors') || getCell(row, headerIndex, 'author');
  const author = rawAuthors.replace(/\s*&\s*/g, ', ');

  const totalPages =
    parsePositiveInt(getCell(row, headerIndex, '#pages')) ??
    parsePositiveInt(getCell(row, headerIndex, 'pages')) ??
    1;
  const rating = parseExternalRating(getCell(row, headerIndex, 'rating'), 10);
  const isbn = extractCalibreIsbn(
    getCell(row, headerIndex, 'isbn'),
    getCell(row, headerIndex, 'identifiers')
  );
  const publisher = getCell(row, headerIndex, 'publisher') || undefined;

  const pubDate = normalizeExternalDate(getCell(row, headerIndex, 'pubdate'));
  const publicationYear = pubDate ? parsePositiveInt(pubDate.slice(0, 4)) : undefined;

  const timestampDate = normalizeExternalDate(getCell(row, headerIndex, 'timestamp'));
  const createdAt = timestampDate ? `${timestampDate}T00:00:00.000Z` : nowIso;

  const formats = mapExternalFormat(getCell(row, headerIndex, 'formats'));
  const tagsRaw = getCell(row, headerIndex, 'tags');
  const genre = tagsRaw ? parseRawGenreInput(tagsRaw) : [];

  const rawComments = getCell(row, headerIndex, 'comments');
  const synopsis = rawComments ? stripBasicHtml(rawComments) || undefined : undefined;

  const seriesName = getCell(row, headerIndex, 'series');
  const seriesIndexRaw = getCell(row, headerIndex, 'series_index');
  const seriesOrder = seriesIndexRaw ? Number.parseFloat(seriesIndexRaw) : undefined;

  const candidate: Record<string, unknown> = {
    id: generateFallbackId(),
    title,
    author,
    status: 'pending' as BookStatus,
    totalPages,
    currentPage: 0,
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
  if (genre.length > 0) {
    candidate['genre'] = genre;
    const shelves = normalizeShelfList(genre);
    if (shelves.length > 0) candidate['shelves'] = shelves;
  }
  if (synopsis) candidate['synopsis'] = synopsis;
  if (seriesName) {
    candidate['series'] = {
      id: slugifySeries(seriesName) || generateFallbackId(),
      name: seriesName,
      ...(seriesOrder !== undefined && Number.isFinite(seriesOrder) && seriesOrder >= 0
        ? { volumeNumber: seriesOrder }
        : {}),
    };
  }

  return candidate;
}
