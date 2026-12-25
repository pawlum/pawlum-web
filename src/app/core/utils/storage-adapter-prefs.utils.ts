import {
  CatalogSortOption,
  CatalogViewMode,
  DEFAULT_CATALOG_SORT,
  DEFAULT_CATALOG_VIEW_MODE,
  isCatalogSortOption,
  isCatalogViewMode,
} from '../models/catalog-preferences.model';
import { ConfirmSuppressionKey, isConfirmSuppressionKey } from '../models/confirm-dialog.model';
import {
  DEFAULT_SAGA_SORT,
  DEFAULT_SAGA_VIEW_MODE,
  SagaSortOption,
  SagaViewMode,
  isSagaSortOption,
  isSagaViewMode,
} from '../models/series-preferences.model';

export function resolveCatalogViewMode(raw: unknown): CatalogViewMode {
  return isCatalogViewMode(raw) ? raw : DEFAULT_CATALOG_VIEW_MODE;
}

export function resolveCatalogSort(raw: unknown): CatalogSortOption {
  return isCatalogSortOption(raw) ? raw : DEFAULT_CATALOG_SORT;
}

export function resolveSagaSort(raw: unknown): SagaSortOption {
  return isSagaSortOption(raw) ? raw : DEFAULT_SAGA_SORT;
}

export function resolveSagaViewMode(raw: unknown): SagaViewMode {
  return isSagaViewMode(raw) ? raw : DEFAULT_SAGA_VIEW_MODE;
}

export function normalizeSuppressedConfirmKeys(raw: unknown): ConfirmSuppressionKey[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const validKeys = raw.filter(isConfirmSuppressionKey);
  return Array.from(new Set(validKeys));
}

export function toggleSuppressedConfirmKey(
  current: readonly ConfirmSuppressionKey[],
  key: ConfirmSuppressionKey,
  suppressed: boolean
): ConfirmSuppressionKey[] {
  return suppressed
    ? Array.from(new Set([...current, key]))
    : current.filter((item) => item !== key);
}
