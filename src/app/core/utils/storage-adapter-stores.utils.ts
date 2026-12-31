import { AppPreferences } from '../models/app-preferences.model';
import { CatalogSortOption, CatalogViewMode } from '../models/catalog-preferences.model';
import { ConfirmSuppressionKey } from '../models/confirm-dialog.model';
import { SagaSortOption, SagaViewMode } from '../models/series-preferences.model';
import { parseAppPreferences } from '../schemas/app-preferences.schema';
import { removeStorageKey } from './local-storage-prefs.utils';
import {
  normalizeSuppressedConfirmKeys,
  resolveCatalogSort,
  resolveCatalogViewMode,
  resolveSagaSort,
  resolveSagaViewMode,
  toggleSuppressedConfirmKey,
} from './storage-adapter-prefs.utils';

export abstract class StorageAdapterPreferencesFacade {
  abstract readonly goalsStorageKey: string;
  abstract readonly catalogViewModeKey: string;
  abstract readonly catalogSortKey: string;
  abstract readonly sagaSortKey: string;
  abstract readonly sagaViewModeKey: string;
  abstract readonly suppressedConfirmsKey: string;
  abstract readonly appPreferencesKey: string;
  abstract getItem<T>(key: string): T | null;
  abstract setItem<T>(key: string, value: T): boolean;

  getReadingGoals(): unknown | null {
    return this.getItem<unknown>(this.goalsStorageKey);
  }

  saveReadingGoals(goals: unknown): boolean {
    return this.setItem(this.goalsStorageKey, goals);
  }

  getCatalogViewMode(): CatalogViewMode {
    return resolveCatalogViewMode(this.getItem<unknown>(this.catalogViewModeKey));
  }

  setCatalogViewMode(viewMode: CatalogViewMode): boolean {
    return this.setItem(this.catalogViewModeKey, viewMode);
  }

  getCatalogSort(): CatalogSortOption {
    return resolveCatalogSort(this.getItem<unknown>(this.catalogSortKey));
  }

  setCatalogSort(sort: CatalogSortOption): boolean {
    return this.setItem(this.catalogSortKey, sort);
  }

  getSagaSort(): SagaSortOption {
    return resolveSagaSort(this.getItem<unknown>(this.sagaSortKey));
  }

  setSagaSort(sort: SagaSortOption): boolean {
    return this.setItem(this.sagaSortKey, sort);
  }

  clearSagaSort(): void {
    removeStorageKey(this.sagaSortKey, 'clear saga sort');
  }

  getSagaViewMode(): SagaViewMode {
    return resolveSagaViewMode(this.getItem<unknown>(this.sagaViewModeKey));
  }

  setSagaViewMode(viewMode: SagaViewMode): boolean {
    return this.setItem(this.sagaViewModeKey, viewMode);
  }

  clearSagaViewMode(): void {
    removeStorageKey(this.sagaViewModeKey, 'clear saga view mode');
  }

  getSuppressedConfirms(): ConfirmSuppressionKey[] {
    return normalizeSuppressedConfirmKeys(this.getItem<unknown>(this.suppressedConfirmsKey));
  }

  isConfirmSuppressed(key: ConfirmSuppressionKey): boolean {
    return this.getSuppressedConfirms().includes(key);
  }

  setConfirmSuppressed(key: ConfirmSuppressionKey, suppressed: boolean): void {
    this.setSuppressedConfirms(
      toggleSuppressedConfirmKey(this.getSuppressedConfirms(), key, suppressed)
    );
  }

  resetSuppressedConfirms(): void {
    removeStorageKey(this.suppressedConfirmsKey, 'reset suppressed confirms');
  }

  setSuppressedConfirms(keys: ConfirmSuppressionKey[]): void {
    const validKeys = normalizeSuppressedConfirmKeys(keys);
    if (validKeys.length === 0) {
      this.resetSuppressedConfirms();
      return;
    }
    this.setItem(this.suppressedConfirmsKey, validKeys);
  }

  loadAppPreferences(): AppPreferences {
    return parseAppPreferences(this.getItem<unknown>(this.appPreferencesKey));
  }

  saveAppPreferences(preferences: AppPreferences): boolean {
    return this.setItem(this.appPreferencesKey, parseAppPreferences(preferences));
  }

  clearAppPreferences(): void {
    removeStorageKey(this.appPreferencesKey, 'clear app preferences');
  }
}
