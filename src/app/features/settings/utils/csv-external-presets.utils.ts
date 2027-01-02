import { ExternalCsvPresetId } from '../models/data-portability.model';
import { mapGoodreadsRow } from './csv-goodreads.utils';
import { mapStoryGraphRow, mapCalibreRow } from './csv-storygraph-calibre.utils';
export { stripExcelIsbnWrapper } from './csv-external-common.utils';
export { GOODREADS_CSV_COLUMNS, exportBooksToGoodreadsCsv } from './csv-goodreads.utils';

/**
 * Detects whether a CSV header map matches Goodreads, The StoryGraph, or Calibre exports.
 */
export function detectExternalCsvPreset(
  headerIndex: ReadonlyMap<string, number>
): ExternalCsvPresetId | undefined {
  const hasTitle = headerIndex.has('title');
  if (!hasTitle) return undefined;

  const hasSingleOrPluralAuthor = headerIndex.has('author') || headerIndex.has('authors');
  if (!hasSingleOrPluralAuthor) return undefined;

  if (
    headerIndex.has('exclusive shelf') &&
    (headerIndex.has('my rating') || headerIndex.has('book id') || headerIndex.has('isbn13'))
  ) {
    return 'goodreads';
  }

  if (
    headerIndex.has('read status') &&
    (headerIndex.has('star rating') || headerIndex.has('isbn/uid') || headerIndex.has('moods'))
  ) {
    return 'storygraph';
  }

  if (headerIndex.has('author_sort') || headerIndex.has('uuid') || headerIndex.has('title_sort')) {
    return 'calibre';
  }

  return undefined;
}

/**
 * Maps a CSV row using the detected external platform preset.
 */
export function mapExternalCsvRowToBookCandidate(
  preset: ExternalCsvPresetId,
  row: readonly string[],
  headerIndex: ReadonlyMap<string, number>
): Record<string, unknown> {
  switch (preset) {
    case 'goodreads':
      return mapGoodreadsRow(row, headerIndex);
    case 'storygraph':
      return mapStoryGraphRow(row, headerIndex);
    case 'calibre':
      return mapCalibreRow(row, headerIndex);
  }
}
