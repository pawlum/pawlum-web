import { SupportedLocale } from '../../../core/i18n/i18n.types';
import { AppPreferences } from '../../../core/models/app-preferences.model';
import { ConfirmSuppressionKey } from '../../../core/models/confirm-dialog.model';
import { AccentPalette, ThemeMode, ThemePackId } from '../../../core/services/theme.service';
import { DockPosition, MobileDockPosition } from '../../../core/utils/dock-snap.utils';
import { AudiobookFormat, AudiobookMetadataRecord } from '@domain/books/models/audiobook.model';
import { Book, ReadingGoals, ReadingLog } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { EbookFormat } from '@domain/books/models/ebook.model';
import { CatalogSortOption, CatalogViewMode } from '../../books/models/catalog-filter.model';
import { SeriesMetadata } from '@domain/series/models/series.model';

import { EncryptedBackupEnvelope, EncryptedBackupPayloadType } from './backup-crypto.model';

export type { EncryptedBackupEnvelope, EncryptedBackupPayloadType };
export type ImportFormat = 'json' | 'csv' | 'zip';
export type ExternalCsvPresetId = 'goodreads' | 'storygraph' | 'calibre';
export type ImportSourcePresetId = ExternalCsvPresetId | 'pawlum-book-share' | 'pawlum-saga-share';
export type ZipIntegrityStatus = 'verified' | 'legacy' | 'corrupted';
export type ImportConflictMode = 'merge' | 'overwrite';
export type StorageHealthStatus = 'healthy' | 'moderate' | 'near-limit';
export type StorageEngineKind = 'indexeddb' | 'localstorage';
export type StoragePersistenceStatus = 'persisted' | 'best-effort' | 'unsupported';
export type PersistentStorageRequestResult = 'persisted' | 'denied' | 'unsupported';

export interface BackupExportEncryptionOptions {
  password?: string;
}

export interface IndexedDbDiagnosticsInfo {
  dbName: string;
  version: number;
  objectStoresCount: number;
}

export interface BackupPreferences {
  locale?: SupportedLocale;
  theme?: ThemeMode;
  themePack?: ThemePackId;
  accent?: AccentPalette;
  desktopDockPosition?: DockPosition;
  mobileDockPosition?: MobileDockPosition;
  catalogViewMode?: CatalogViewMode;
  catalogSort?: CatalogSortOption;
  appPreferences?: Partial<AppPreferences>;
  confirmSuppressions?: ConfirmSuppressionKey[];
}

export interface ExportZipOptions {
  includeEbooks?: boolean;
  includeAudiobooks?: boolean;
}

export interface BackupAudiobookManifestEntry {
  bookId: string;
  trackId: string;
  trackIndex: number;
  path: string;
  title: string;
  fileName: string;
  mimeType: string;
  format: AudiobookFormat;
  durationSeconds: number;
  sizeBytes: number;
  uploadedAt: string;
}

export interface StagedZipAudiobookTrack {
  bookId: string;
  trackId: string;
  trackIndex: number;
  title: string;
  fileName: string;
  mimeType: string;
  format: AudiobookFormat;
  durationSeconds: number;
  sizeBytes: number;
  uploadedAt: string;
  bytes: Uint8Array;
}

export interface BackupEbookManifestEntry {
  bookId: string;
  path: string;
  fileName: string;
  mimeType: string;
  format: EbookFormat;
  sizeBytes: number;
  uploadedAt: string;
}

export interface StagedZipEbook {
  bookId: string;
  fileName: string;
  mimeType: string;
  format: EbookFormat;
  sizeBytes: number;
  uploadedAt: string;
  bytes: Uint8Array;
}

export interface BookstackBackupEnvelope {
  schemaVersion: 1;
  app: 'BookStack';
  exportedAt: string;
  books: Book[];
  readingLogs: ReadingLog[];
  annotations?: ReadingAnnotation[];
  seriesMetadata?: SeriesMetadata[];
  readingGoals?: ReadingGoals | null;
  preferences?: BackupPreferences;
  ebooks?: BackupEbookManifestEntry[];
  audiobookMetadata?: AudiobookMetadataRecord[];
  audiobooks?: BackupAudiobookManifestEntry[];
}

export interface ImportPreviewSummary {
  format: ImportFormat;
  detectedSourcePreset?: ImportSourcePresetId;
  fileName: string;
  validBooks: Book[];
  validReadingLogs: ReadingLog[];
  validAnnotations?: ReadingAnnotation[];
  validSeriesMetadata: SeriesMetadata[];
  validAudiobookMetadata?: AudiobookMetadataRecord[];
  readingGoals: ReadingGoals | null;
  preferences: BackupPreferences | null;
  hasPreferences: boolean;
  invalidBooksCount: number;
  invalidLogsCount: number;
  invalidAnnotationsCount?: number;
  invalidSeriesMetadataCount: number;
  invalidAudiobookMetadataCount?: number;
  duplicateBooksCount: number;
  newBooksCount: number;
  rehydratedCoversCount?: number;
  ebookFilesCount?: number;
  ebookTotalBytes?: number;
  stagedEbooks?: StagedZipEbook[];
  audiobookFilesCount?: number;
  audiobookTotalBytes?: number;
  stagedAudiobooks?: StagedZipAudiobookTrack[];
  integrityStatus?: ZipIntegrityStatus;
  integrityMismatchPaths?: string[];
}

export interface ImportExecutionResult {
  mode: ImportConflictMode;
  format: ImportFormat;
  booksImported: number;
  logsImported: number;
  annotationsImported?: number;
  seriesMetadataImported: number;
  audiobookMetadataImported?: number;
  skippedRecords: number;
  goalsRestored: boolean;
  preferencesRestored: boolean;
  missingCoversCount: number;
  missingCoversWithIsbnCount: number;
  incompleteMetadataCount: number;
  ebooksImported?: number;
  audiobooksImported?: number;
}

export interface StorageBreakdownSummary {
  engine: StorageEngineKind;
  persistenceStatus: StoragePersistenceStatus;
  indexedDbInfo: IndexedDbDiagnosticsInfo;
  totalBookstackBytes: number;
  booksMetadataBytes: number;
  coversBase64Bytes: number;
  ebookFilesBytes?: number;
  audiobookFilesBytes?: number;
  readingLogsBytes: number;
  annotationsBytes?: number;
  preferencesBytes: number;
  booksCount: number;
  coversCount: number;
  ebookFilesCount?: number;
  audiobookFilesCount?: number;
  readingLogsCount: number;
  annotationsCount?: number;
  browserUsageBytes: number | null;
  browserQuotaBytes: number | null;
  healthStatus: StorageHealthStatus;
}
