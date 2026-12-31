import { CatalogFilterCriteria } from '../models/catalog-filter.model';
import { normalizeGenreKey, normalizeShelfKey } from '@domain/books/utils/tag-normalization.utils';
export function countActiveSecondaryFilters(criteria: CatalogFilterCriteria): number {
  let count = 0;
  if (criteria.format && criteria.format !== 'all') count++;
  if (criteria.minRating > 0) count++;
  if (criteria.seriesId && criteria.seriesId.trim().length > 0) count++;
  else if (criteria.sagaScope && criteria.sagaScope !== 'all') count++;

  if (criteria.genres.length > 0) {
    const uniqueGenreKeys = new Set<string>();
    for (const rawGenre of criteria.genres) {
      const key = normalizeGenreKey(rawGenre);
      if (key) uniqueGenreKeys.add(key);
    }
    count += uniqueGenreKeys.size;
  }

  if (criteria.publisher && criteria.publisher.trim().length > 0) count++;
  if (
    (criteria.publicationYearMin !== undefined && Number.isFinite(criteria.publicationYearMin)) ||
    (criteria.publicationYearMax !== undefined && Number.isFinite(criteria.publicationYearMax))
  ) {
    count++;
  }
  if (criteria.readingYear !== undefined && Number.isFinite(criteria.readingYear)) count++;
  if (
    (criteria.pagesMin !== undefined && Number.isFinite(criteria.pagesMin)) ||
    (criteria.pagesMax !== undefined && Number.isFinite(criteria.pagesMax))
  ) {
    count++;
  }
  if (criteria.coverFilter && criteria.coverFilter !== 'all') count++;
  if (criteria.metadataFilter && criteria.metadataFilter !== 'all') count++;
  if (criteria.shelves && criteria.shelves.length > 0) {
    const uniqueShelfKeys = new Set<string>();
    for (const rawShelf of criteria.shelves) {
      const key = normalizeShelfKey(rawShelf);
      if (key) uniqueShelfKeys.add(key);
    }
    count += uniqueShelfKeys.size;
  }
  if (criteria.lentOnly) count++;
  return count;
}

export function countActiveFilters(criteria: CatalogFilterCriteria): number {
  let count = countActiveSecondaryFilters(criteria);
  if (criteria.status && criteria.status !== 'all') count++;
  if (criteria.searchQuery && criteria.searchQuery.trim().length > 0) count++;
  return count;
}
