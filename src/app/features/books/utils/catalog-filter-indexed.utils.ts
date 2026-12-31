import { Book } from '@domain/books/models/book.model';
import { CatalogFilterCriteria } from '../models/catalog-filter.model';
import { canonicalizeBookFormat } from '@domain/books/utils/book-format.utils';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import { normalizeShelfKey } from '@domain/books/utils/tag-normalization.utils';
import { resolveGenreFilterIndexKey } from '@domain/books/utils/genre-taxonomy.utils';
import { IndexedBookEntry } from './catalog-sort.utils';
import {
  matchesRating,
  matchesSagaScope,
  matchesPublicationYearRange,
  matchesReadingYear,
  matchesPageRange,
  matchesCoverFilter,
  matchesMetadataFilter,
  matchesLentOnly,
} from './catalog-filter-matchers.utils';
export function filterSecondaryIndexedBooks(
  indexedBooks: readonly IndexedBookEntry[],
  criteria: Omit<CatalogFilterCriteria, 'status'>,
  readingYearsByBook?: ReadonlyMap<string, ReadonlySet<number>>
): Book[] {
  const normalizedQuery = normalizeSearchText(criteria.searchQuery);
  const normalizedFormat =
    criteria.format && criteria.format !== 'all'
      ? canonicalizeBookFormat(criteria.format).toLowerCase()
      : '';
  const normalizedPublisher = normalizeSearchText(criteria.publisher);
  const targetGenreKeys = new Set<string>();
  for (const rawGenre of criteria.genres) {
    const key = resolveGenreFilterIndexKey(rawGenre);
    if (key) {
      targetGenreKeys.add(key);
    }
  }
  const targetShelfKeys = new Set<string>();
  for (const rawShelf of criteria.shelves ?? []) {
    const key = normalizeShelfKey(rawShelf);
    if (key) {
      targetShelfKeys.add(key);
    }
  }

  const result: Book[] = [];
  for (const entry of indexedBooks) {
    const { book } = entry;
    if (
      normalizedQuery &&
      !entry.titleNorm.includes(normalizedQuery) &&
      !entry.authorNorm.includes(normalizedQuery) &&
      !entry.seriesNorm.includes(normalizedQuery)
    ) {
      continue;
    }
    if (normalizedFormat && !entry.formatsNorm.has(normalizedFormat)) {
      continue;
    }
    if (normalizedPublisher && entry.publisherNorm !== normalizedPublisher) {
      continue;
    }
    if (targetGenreKeys.size > 0) {
      let hasGenre = false;
      for (const targetKey of targetGenreKeys) {
        if (entry.genreKeys.has(targetKey)) {
          hasGenre = true;
          break;
        }
      }
      if (!hasGenre) {
        continue;
      }
    }
    if (!matchesRating(book.rating, criteria.minRating)) {
      continue;
    }
    if (!matchesSagaScope(book, criteria.sagaScope, criteria.seriesId)) {
      continue;
    }
    if (
      !matchesPublicationYearRange(book, criteria.publicationYearMin, criteria.publicationYearMax)
    ) {
      continue;
    }
    if (!matchesReadingYear(book, criteria.readingYear, readingYearsByBook?.get(book.id))) {
      continue;
    }
    if (!matchesPageRange(book, criteria.pagesMin, criteria.pagesMax)) {
      continue;
    }
    if (!matchesCoverFilter(book, criteria.coverFilter)) {
      continue;
    }
    if (!matchesMetadataFilter(book, criteria.metadataFilter)) {
      continue;
    }
    if (targetShelfKeys.size > 0) {
      let hasShelf = false;
      for (const targetKey of targetShelfKeys) {
        if (entry.shelfKeys.has(targetKey)) {
          hasShelf = true;
          break;
        }
      }
      if (!hasShelf) {
        continue;
      }
    }
    if (!matchesLentOnly(book, criteria.lentOnly)) {
      continue;
    }
    result.push(book);
  }
  return result;
}
