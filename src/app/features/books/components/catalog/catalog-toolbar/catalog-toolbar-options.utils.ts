import { BookStatus } from '@domain/books/models/book.model';
import { CatalogSortOption } from '../../../models/catalog-filter.model';
import { UiSelectOption } from '@shared/components/ui-select/ui-select';

export function buildSortOptions(
  options: readonly CatalogSortOption[],
  label: (option: CatalogSortOption) => string
): UiSelectOption[] {
  return options.map((option) => ({ value: option, label: label(option) }));
}
export function buildStatusOptions(
  statuses: readonly (BookStatus | 'all')[],
  counts: Record<BookStatus | 'all', number>,
  label: (status: BookStatus | 'all') => string
): UiSelectOption[] {
  return statuses.map((status) => ({
    value: status,
    label: `${label(status)} (${counts[status]})`,
  }));
}
