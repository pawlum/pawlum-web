import { describe, it, expect } from 'vitest';
import { DEFAULT_APP_PREFERENCES } from '../models/app-preferences.model';
import { AppPreferencesSchema, parseAppPreferences } from './app-preferences.schema';

describe('app-preferences.schema', () => {
  it('returns default preferences when raw input is null, primitive, or array', () => {
    expect(parseAppPreferences(null)).toEqual(DEFAULT_APP_PREFERENCES);
    expect(parseAppPreferences('invalid')).toEqual(DEFAULT_APP_PREFERENCES);
    expect(parseAppPreferences(['a'])).toEqual(DEFAULT_APP_PREFERENCES);
  });

  it('clamps coverQuality and rejects oversized lastBackupExportedAt via catch fallback', () => {
    const parsed = parseAppPreferences({
      coverQuality: 99,
      lastBackupExportedAt: 'x'.repeat(65),
      offlineMode: true,
    });

    expect(parsed.coverQuality).toBe(0.95);
    expect(parsed.lastBackupExportedAt).toBeNull();
    expect(parsed.offlineMode).toBe(true);
  });

  it('caps metadataProviders parsing at 64 entries and backfills missing providers', () => {
    const targetProviderId = DEFAULT_APP_PREFERENCES.metadataProviders[0].id;
    const oversized = Array.from({ length: 120 }, (_, i) => ({
      id: i === 0 ? targetProviderId : `unknown-${i}`,
      enabled: false,
    }));

    const parsed = AppPreferencesSchema.parse({ metadataProviders: oversized });
    expect(parsed.metadataProviders.length).toBe(DEFAULT_APP_PREFERENCES.metadataProviders.length);
    const target = parsed.metadataProviders.find((p) => p.id === targetProviderId);
    expect(target?.enabled).toBe(false);
  });

  it('defaults metadataAutoSyncFrequency to off and falls back on invalid values', () => {
    expect(parseAppPreferences({}).metadataAutoSyncFrequency).toBe('off');
    expect(parseAppPreferences({}).lastMetadataAutoSyncAt).toBeNull();

    const invalid = parseAppPreferences({
      metadataAutoSyncFrequency: 'hourly',
      lastMetadataAutoSyncAt: 'x'.repeat(65),
    });
    expect(invalid.metadataAutoSyncFrequency).toBe('off');
    expect(invalid.lastMetadataAutoSyncAt).toBeNull();

    const valid = parseAppPreferences({
      metadataAutoSyncFrequency: 'weekly',
      lastMetadataAutoSyncAt: '2026-12-01T10:00:00.000Z',
    });
    expect(valid.metadataAutoSyncFrequency).toBe('weekly');
    expect(valid.lastMetadataAutoSyncAt).toBe('2026-12-01T10:00:00.000Z');
  });

  it('defaults contentWidth to standard, accepts valid modes, and falls back on invalid values', () => {
    expect(parseAppPreferences({}).contentWidth).toBe('standard');
    expect(parseAppPreferences({ contentWidth: 'ultrawide' }).contentWidth).toBe('standard');
    expect(parseAppPreferences({ contentWidth: 123 }).contentWidth).toBe('standard');
    expect(parseAppPreferences({ contentWidth: 'wide' }).contentWidth).toBe('wide');
    expect(parseAppPreferences({ contentWidth: 'fluid' }).contentWidth).toBe('fluid');
  });

  it('defaults defaultPurchaseCurrency to EUR, uppercases valid ISO-4217 codes, and falls back on invalid values', () => {
    expect(parseAppPreferences({}).defaultPurchaseCurrency).toBe('EUR');
    expect(parseAppPreferences({ defaultPurchaseCurrency: 'usd' }).defaultPurchaseCurrency).toBe(
      'USD'
    );
    expect(parseAppPreferences({ defaultPurchaseCurrency: ' gbp ' }).defaultPurchaseCurrency).toBe(
      'GBP'
    );
    expect(parseAppPreferences({ defaultPurchaseCurrency: 'EURO' }).defaultPurchaseCurrency).toBe(
      'EUR'
    );
    expect(parseAppPreferences({ defaultPurchaseCurrency: '12$' }).defaultPurchaseCurrency).toBe(
      'EUR'
    );
    expect(parseAppPreferences({ defaultPurchaseCurrency: 42 }).defaultPurchaseCurrency).toBe(
      'EUR'
    );
  });

  it('defaults, clamps, and validates folder sync preferences', () => {
    const defaults = parseAppPreferences({});
    expect(defaults.folderSyncFrequency).toBe('off');
    expect(defaults.folderSyncFileStrategy).toBe('rolling');
    expect(defaults.folderSyncMaxSnapshots).toBe(5);
    expect(defaults.folderSyncIncludeEbooks).toBe(false);
    expect(defaults.folderSyncEncryptBackups).toBe(false);
    expect(defaults.lastFolderSyncAt).toBeNull();

    const clamped = parseAppPreferences({
      folderSyncFrequency: 'hourly',
      folderSyncFileStrategy: 'mirror',
      folderSyncMaxSnapshots: 99,
      folderSyncIncludeEbooks: 'yes',
      folderSyncEncryptBackups: 1,
      lastFolderSyncAt: 'x'.repeat(65),
    });
    expect(clamped.folderSyncFrequency).toBe('off');
    expect(clamped.folderSyncFileStrategy).toBe('rolling');
    expect(clamped.folderSyncMaxSnapshots).toBe(30);
    expect(clamped.folderSyncIncludeEbooks).toBe(false);
    expect(clamped.folderSyncEncryptBackups).toBe(false);
    expect(clamped.lastFolderSyncAt).toBeNull();

    expect(parseAppPreferences({ folderSyncMaxSnapshots: 0 }).folderSyncMaxSnapshots).toBe(2);
    expect(parseAppPreferences({ folderSyncMaxSnapshots: 'bad' }).folderSyncMaxSnapshots).toBe(5);

    const valid = parseAppPreferences({
      folderSyncFrequency: 'weekly',
      folderSyncFileStrategy: 'both',
      folderSyncMaxSnapshots: 12,
      folderSyncIncludeEbooks: true,
      folderSyncEncryptBackups: true,
      lastFolderSyncAt: '2026-12-24T10:00:00.000Z',
    });
    expect(valid.folderSyncFrequency).toBe('weekly');
    expect(valid.folderSyncFileStrategy).toBe('both');
    expect(valid.folderSyncMaxSnapshots).toBe(12);
    expect(valid.folderSyncIncludeEbooks).toBe(true);
    expect(valid.folderSyncEncryptBackups).toBe(true);
    expect(valid.lastFolderSyncAt).toBe('2026-12-24T10:00:00.000Z');
  });
});
