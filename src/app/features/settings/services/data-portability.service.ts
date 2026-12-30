import { DOCUMENT, Injectable, Injector, inject } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
import { formatTaskBytes, formatTaskTemplate } from '@core/utils/background-task-format.utils';
import { CoverBlobService } from '@core/services/cover-blob.service';
import { CoverColorService } from '@core/services/cover-color.service';
import { DockPositionService } from '@core/services/dock-position.service';
import { MetadataCacheService } from '@core/services/metadata-cache.service';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { TabSyncService } from '@core/services/tab-sync.service';
import { ThemeService } from '@core/services/theme.service';
import { UiStateService } from '@core/services/ui-state.service';
import { Book } from '@domain/books/models/book.model';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { RatingReminderService } from '@domain/books/services/rating-reminder.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { ReadingStatsService } from '@domain/books/services/reading-stats.service';
import { SeriesService } from '@domain/series/services/series.service';
import { BookMetadataService } from '../../books/services/book-metadata.service';
import { CatalogFilterService } from '../../books/services/catalog-filter.service';
import { ExploreDiscoveryService } from '../../explore/services/explore-discovery.service';
import { ExploreSagaService } from '../../explore/services/explore-saga.service';
import { LocalHeuristicRecommendationsProvider } from '../../explore/services/local-recommendations.provider';
import {
  BookstackBackupEnvelope,
  ExportZipOptions,
  ExternalCsvPresetId,
  ImportConflictMode,
  ImportExecutionResult,
  ImportPreviewSummary,
  PersistentStorageRequestResult,
  StorageBreakdownSummary,
} from '../models/data-portability.model';
import { isEncryptedBackupPayload } from '../schemas/backup.schema';
import {
  analyzeImportFileContent,
  buildBookstackBackupEnvelope,
  decryptEncryptedBackupContent,
} from '../utils/backup-merge.utils';
import { parseCsvCatalog, serializeBooksToCsv } from '../utils/csv-catalog.utils';
import { exportBooksToGoodreadsCsv } from '../utils/csv-external-presets.utils';
import { hydrateIdbCoversForJson } from '../utils/data-portability-covers.utils';
import {
  downloadPortabilityFile,
  exportStructuredEbooksArchive,
  exportZipBundleArchive,
  formatJsonPayload,
} from '../utils/data-portability-export.utils';
import {
  buildLibraryStoreAdapters,
  captureLibrarySnapshot,
  runLibraryImport,
} from '../utils/data-portability-import-runner.utils';
import { assertBackupSizeWithinLimit } from '../utils/data-portability-import.utils';
import {
  captureBackupPreferences,
  executeFactoryReset,
  PreferenceStoreRefs,
} from '../utils/data-portability-reset.utils';
import { computeLibraryStorageBreakdown } from '../utils/data-portability-storage.utils';
import { PortabilityTaskOptions, runPortabilityTask } from '../utils/data-portability-task.utils';
import { requestNavigatorPersistentStorage } from '../utils/storage-breakdown.utils';
import { analyzeZipBackupArchive } from '../utils/zip-backup.utils';
import { PortabilityWorkerService } from './portability-worker.service';

export const MAX_BACKUP_FILE_BYTES = 100 * 1024 * 1024;
const JSON_MIME = 'application/json;charset=utf-8';
const CSV_MIME = 'text/csv;charset=utf-8';
const ZIP_MIME = 'application/zip';

@Injectable({ providedIn: 'root' })
export class DataPortabilityService {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly booksService = inject(BooksService);
  private readonly ebookStorage = inject(EbookStorageService);
  private readonly audiobookStorage = inject(AudiobookStorageService, { optional: true });
  private readonly readingAnnotationsService = inject(ReadingAnnotationsService);
  private readonly readingLogService = inject(ReadingLogService);
  private readonly readingStatsService = inject(ReadingStatsService);
  private readonly seriesService = inject(SeriesService);
  private readonly catalogFilterService = inject(CatalogFilterService);
  private readonly storageAdapter = inject(StorageAdapterService);
  private readonly themeService = inject(ThemeService);
  private readonly portabilityWorker = inject(PortabilityWorkerService);
  private readonly dockPositionService = inject(DockPositionService);
  private readonly appPreferencesService = inject(AppPreferencesService);
  private readonly backgroundTasks = inject(BackgroundTaskService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly coverBlobService = inject(CoverBlobService);
  private readonly coverColorService = inject(CoverColorService);
  private readonly bookMetadataService = inject(BookMetadataService);
  private readonly metadataCacheService = inject(MetadataCacheService);
  private readonly exploreDiscoveryService = inject(ExploreDiscoveryService);
  private readonly exploreSagaService = inject(ExploreSagaService);
  private readonly localRecommendationsProvider = inject(LocalHeuristicRecommendationsProvider);
  private readonly uiStateService = inject(UiStateService);
  private readonly i18n = inject(I18nService);
  private readonly tabSync = inject(TabSyncService);

  async buildJsonBackupEnvelope(
    options: { includeCovers?: boolean } = {}
  ): Promise<BookstackBackupEnvelope> {
    await this.ensureStoresReady();
    const includeCovers = options.includeCovers ?? true;
    const rawBooks = this.booksService.books();
    const books = includeCovers
      ? await hydrateIdbCoversForJson(rawBooks, (id) =>
          this.coverBlobService.exportCoverAsDataUrl(id)
        )
      : rawBooks;
    return this.createEnvelope(books, includeCovers);
  }

  async exportJsonBackup(
    options: { includeCovers?: boolean } = {},
    taskOptions?: PortabilityTaskOptions
  ): Promise<string> {
    const includeCovers = options.includeCovers ?? true;
    const p = this.i18n.t().backgroundTasks.pipelines;
    return runPortabilityTask({
      backgroundTasks: this.backgroundTasks,
      category: 'backup',
      title: p.backupJsonTitle,
      doneTitle: p.backupJsonDoneTitle,
      fallbackError: p.backupFailedFallback,
      suppress: !includeCovers || taskOptions?.suppressBackgroundTask,
      formatSummary: (json) => formatTaskBytes(json.length),
      work: async () => formatJsonPayload(await this.buildJsonBackupEnvelope(options)),
    });
  }

  async downloadJsonBackup(): Promise<void> {
    const p = this.i18n.t().backgroundTasks.pipelines;
    await runPortabilityTask({
      backgroundTasks: this.backgroundTasks,
      category: 'backup',
      title: p.backupJsonTitle,
      doneTitle: p.backupJsonDoneTitle,
      fallbackError: p.backupFailedFallback,
      onRetry: () => this.downloadJsonBackup(),
      formatSummary: (size) => `pawlum-backup-full.json · ${formatTaskBytes(size)}`,
      work: async () => {
        const payload = await this.exportJsonBackup(
          { includeCovers: true },
          { suppressBackgroundTask: true }
        );
        this.download(payload, 'pawlum-backup-full', 'json', JSON_MIME);
        return payload.length;
      },
    });
  }

  async downloadLightweightJsonBackup(): Promise<void> {
    this.download(
      await this.exportJsonBackup({ includeCovers: false }, { suppressBackgroundTask: true }),
      'pawlum-backup-light',
      'json',
      JSON_MIME
    );
  }

  async exportZipBundle(
    options: ExportZipOptions = {},
    taskOptions?: PortabilityTaskOptions
  ): Promise<Uint8Array> {
    const p = this.i18n.t().backgroundTasks.pipelines;
    return runPortabilityTask({
      backgroundTasks: this.backgroundTasks,
      category: 'backup',
      title: p.backupZipTitle,
      doneTitle: p.backupZipDoneTitle,
      fallbackError: p.backupFailedFallback,
      suppress: taskOptions?.suppressBackgroundTask,
      formatSummary: (bytes) => formatTaskBytes(bytes.byteLength),
      work: async () => {
        await this.ensureStoresReady();
        const envelope = this.createEnvelope(this.booksService.books(), true);
        return exportZipBundleArchive(
          envelope,
          this.exportCsvCatalog(),
          options,
          this.ebookStorage,
          this.coverBlobService,
          (entries) => this.portabilityWorker.createZip(entries),
          this.audiobookStorage
        );
      },
    });
  }

  async downloadZipBundle(options: ExportZipOptions = {}): Promise<void> {
    const p = this.i18n.t().backgroundTasks.pipelines;
    await runPortabilityTask({
      backgroundTasks: this.backgroundTasks,
      category: 'backup',
      title: p.backupZipTitle,
      doneTitle: p.backupZipDoneTitle,
      fallbackError: p.backupFailedFallback,
      onRetry: () => this.downloadZipBundle(options),
      formatSummary: (size) => `pawlum-bundle.zip · ${formatTaskBytes(size)}`,
      work: async () => {
        const bytes = await this.exportZipBundle(options, { suppressBackgroundTask: true });
        this.download(bytes, 'pawlum-bundle', 'zip', ZIP_MIME);
        return bytes.byteLength;
      },
    });
  }

  async exportStructuredEbooksZip(taskOptions?: PortabilityTaskOptions): Promise<Uint8Array> {
    const p = this.i18n.t().backgroundTasks.pipelines;
    return runPortabilityTask({
      backgroundTasks: this.backgroundTasks,
      category: 'backup',
      title: p.backupEbooksZipTitle,
      doneTitle: p.backupEbooksZipDoneTitle,
      fallbackError: p.backupFailedFallback,
      suppress: taskOptions?.suppressBackgroundTask,
      formatSummary: (bytes) => formatTaskBytes(bytes.byteLength),
      work: () =>
        exportStructuredEbooksArchive(
          this.booksService.books(),
          {
            unknownAuthorLabel: this.i18n.t().settings.portability.unknownAuthorFallback,
            untitledBookLabel: this.i18n.t().settings.portability.untitledBookFallback,
          },
          this.ebookStorage,
          (entries) => this.portabilityWorker.createZip(entries)
        ),
    });
  }

  async downloadStructuredEbooksZip(): Promise<void> {
    const p = this.i18n.t().backgroundTasks.pipelines;
    await runPortabilityTask({
      backgroundTasks: this.backgroundTasks,
      category: 'backup',
      title: p.backupEbooksZipTitle,
      doneTitle: p.backupEbooksZipDoneTitle,
      fallbackError: p.backupFailedFallback,
      onRetry: () => this.downloadStructuredEbooksZip(),
      formatSummary: (size) => `pawlum-ebooks-library.zip · ${formatTaskBytes(size)}`,
      work: async () => {
        const bytes = await this.exportStructuredEbooksZip({ suppressBackgroundTask: true });
        this.download(bytes, 'pawlum-ebooks-library', 'zip', ZIP_MIME, false);
        return bytes.byteLength;
      },
    });
  }

  async exportEncryptedJsonBackup(
    password: string,
    options: { includeCovers?: boolean } = {},
    taskOptions?: PortabilityTaskOptions
  ): Promise<string> {
    const p = this.i18n.t().backgroundTasks.pipelines;
    return runPortabilityTask({
      backgroundTasks: this.backgroundTasks,
      category: 'backup',
      title: p.backupEncryptedTitle,
      doneTitle: p.backupEncryptedDoneTitle,
      fallbackError: p.backupFailedFallback,
      suppress: taskOptions?.suppressBackgroundTask,
      formatSummary: (payload) => formatTaskBytes(payload.length),
      work: async () => {
        const json = await this.exportJsonBackup(options, { suppressBackgroundTask: true });
        return formatJsonPayload(
          await this.portabilityWorker.encryptBackup(json, password, 'json')
        );
      },
    });
  }

  async downloadEncryptedJsonBackup(
    password: string,
    options: { includeCovers?: boolean } = {}
  ): Promise<void> {
    const p = this.i18n.t().backgroundTasks.pipelines;
    await runPortabilityTask({
      backgroundTasks: this.backgroundTasks,
      category: 'backup',
      title: p.backupEncryptedTitle,
      doneTitle: p.backupEncryptedDoneTitle,
      fallbackError: p.backupFailedFallback,
      onRetry: () => this.downloadEncryptedJsonBackup(password, options),
      formatSummary: (size) => `pawlum-backup-encrypted.enc.json · ${formatTaskBytes(size)}`,
      work: async () => {
        const payload = await this.exportEncryptedJsonBackup(password, options, {
          suppressBackgroundTask: true,
        });
        this.download(payload, 'pawlum-backup-encrypted', 'enc.json', JSON_MIME);
        return payload.length;
      },
    });
  }

  async exportEncryptedZipBackup(
    password: string,
    options: ExportZipOptions = {},
    taskOptions?: PortabilityTaskOptions
  ): Promise<string> {
    const p = this.i18n.t().backgroundTasks.pipelines;
    return runPortabilityTask({
      backgroundTasks: this.backgroundTasks,
      category: 'backup',
      title: p.backupEncryptedTitle,
      doneTitle: p.backupEncryptedDoneTitle,
      fallbackError: p.backupFailedFallback,
      suppress: taskOptions?.suppressBackgroundTask,
      formatSummary: (payload) => formatTaskBytes(payload.length),
      work: async () => {
        const zipBytes = await this.exportZipBundle(options, { suppressBackgroundTask: true });
        return formatJsonPayload(
          await this.portabilityWorker.encryptBackup(zipBytes, password, 'zip')
        );
      },
    });
  }

  async downloadEncryptedZipBackup(
    password: string,
    options: ExportZipOptions = {}
  ): Promise<void> {
    const p = this.i18n.t().backgroundTasks.pipelines;
    await runPortabilityTask({
      backgroundTasks: this.backgroundTasks,
      category: 'backup',
      title: p.backupEncryptedTitle,
      doneTitle: p.backupEncryptedDoneTitle,
      fallbackError: p.backupFailedFallback,
      onRetry: () => this.downloadEncryptedZipBackup(password, options),
      formatSummary: (size) => `pawlum-bundle-encrypted.enc.json · ${formatTaskBytes(size)}`,
      work: async () => {
        const payload = await this.exportEncryptedZipBackup(password, options, {
          suppressBackgroundTask: true,
        });
        this.download(payload, 'pawlum-bundle-encrypted', 'enc.json', JSON_MIME);
        return payload.length;
      },
    });
  }

  exportCsvCatalog(): string {
    return serializeBooksToCsv(this.booksService.books());
  }

  downloadCsvCatalog(): void {
    this.download(this.exportCsvCatalog(), 'pawlum-catalog', 'csv', CSV_MIME);
  }

  exportGoodreadsCsvCatalog(): string {
    return exportBooksToGoodreadsCsv(this.booksService.books());
  }

  downloadGoodreadsCsvCatalog(): void {
    this.download(this.exportGoodreadsCsvCatalog(), 'pawlum-goodreads-export', 'csv', CSV_MIME);
  }

  parseCsvCatalog(rawCsv: string): {
    validBooks: Book[];
    invalidBooksCount: number;
    detectedSourcePreset?: ExternalCsvPresetId;
  } {
    return parseCsvCatalog(rawCsv);
  }

  detectEncryptedBackup(rawContent: string): boolean {
    try {
      return isEncryptedBackupPayload(JSON.parse(rawContent));
    } catch {
      return false;
    }
  }

  async decryptBackupFile(
    fileName: string,
    rawContent: string,
    password: string
  ): Promise<ImportPreviewSummary> {
    assertBackupSizeWithinLimit(rawContent.length, MAX_BACKUP_FILE_BYTES, 'Backup file');
    const p = this.i18n.t().backgroundTasks.pipelines;
    return runPortabilityTask({
      backgroundTasks: this.backgroundTasks,
      category: 'import',
      title: p.backupDecryptTitle,
      doneTitle: p.backupDecryptDoneTitle,
      fallbackError: p.backupFailedFallback,
      subtitle: fileName,
      formatSummary: (summary) =>
        formatTaskTemplate(p.importSummaryTemplate, {
          books: summary.validBooks.length,
          logs: summary.validReadingLogs.length,
          annotations: summary.validAnnotations?.length ?? 0,
        }),
      work: async () => {
        const decrypted = await decryptEncryptedBackupContent(
          rawContent,
          password,
          (envelope, pwd) => this.portabilityWorker.decryptBackup(envelope, pwd)
        );
        return decrypted.payloadType === 'zip'
          ? this.analyzeImportZipFile(fileName, decrypted.bytes, { suppressBackgroundTask: true })
          : this.analyzeImportFile(fileName, decrypted.text ?? '');
      },
    });
  }

  analyzeImportFile(fileName: string, rawContent: string): ImportPreviewSummary {
    assertBackupSizeWithinLimit(rawContent.length, MAX_BACKUP_FILE_BYTES, 'Backup file');
    return analyzeImportFileContent(fileName, rawContent, this.booksService.books());
  }

  async analyzeImportZipFile(
    fileName: string,
    zipBytes: Uint8Array,
    taskOptions?: PortabilityTaskOptions
  ): Promise<ImportPreviewSummary> {
    assertBackupSizeWithinLimit(zipBytes.byteLength, MAX_BACKUP_FILE_BYTES, 'ZIP backup file');
    const p = this.i18n.t().backgroundTasks.pipelines;
    return runPortabilityTask({
      backgroundTasks: this.backgroundTasks,
      category: 'import',
      title: p.importAnalyzeZipTitle,
      doneTitle: p.importAnalyzeZipDoneTitle,
      fallbackError: p.backupFailedFallback,
      subtitle: fileName,
      suppress: taskOptions?.suppressBackgroundTask,
      formatSummary: (summary) =>
        formatTaskTemplate(p.importSummaryTemplate, {
          books: summary.validBooks.length,
          logs: summary.validReadingLogs.length,
          annotations: summary.validAnnotations?.length ?? 0,
        }),
      work: () =>
        analyzeZipBackupArchive(fileName, zipBytes, this.booksService.books(), (bytes) =>
          this.portabilityWorker.readZip(bytes)
        ),
    });
  }

  async executeImport(
    preview: ImportPreviewSummary,
    mode: ImportConflictMode,
    options: { applyPreferences?: boolean } = {}
  ): Promise<ImportExecutionResult> {
    const p = this.i18n.t().backgroundTasks.pipelines;
    const prefRefs = this.prefRefs();
    return runPortabilityTask({
      backgroundTasks: this.backgroundTasks,
      category: 'import',
      title: p.importExecuteTitle,
      doneTitle: p.importExecuteDoneTitle,
      fallbackError: p.backupFailedFallback,
      subtitle: preview.fileName,
      formatSummary: (result) =>
        formatTaskTemplate(p.importSummaryTemplate, {
          books: result.booksImported,
          logs: result.logsImported,
          annotations: result.annotationsImported ?? 0,
        }),
      work: () =>
        runLibraryImport(preview, mode, options.applyPreferences ?? true, {
          coverBlobService: this.coverBlobService,
          coverColorService: this.coverColorService,
          ebookStorage: this.ebookStorage,
          audiobookStorage: this.audiobookStorage,
          readingStatsService: this.readingStatsService,
          tabSync: this.tabSync,
          prefRefs,
          storeAdapters: buildLibraryStoreAdapters({
            storageAdapter: this.storageAdapter,
            booksService: this.booksService,
            readingLogService: this.readingLogService,
            readingAnnotationsService: this.readingAnnotationsService,
            seriesService: this.seriesService,
          }),
          getCurrentBooks: () => this.booksService.books(),
          captureSnapshot: (includeCoverBlobs) =>
            captureLibrarySnapshot(includeCoverBlobs, {
              ensureStoresReady: () => this.ensureStoresReady(),
              coverBlobService: this.coverBlobService,
              booksService: this.booksService,
              readingLogService: this.readingLogService,
              readingAnnotationsService: this.readingAnnotationsService,
              seriesService: this.seriesService,
              readingStatsService: this.readingStatsService,
              prefRefs,
            }),
        }),
    });
  }

  async clearReadingSessionsOnly(): Promise<void> {
    await this.readingLogService.clearAll();
  }

  async factoryResetAllData(): Promise<void> {
    const { LocalFolderSyncService } = await import('./local-folder-sync.service');
    await executeFactoryReset({
      ...this.prefRefs(),
      document: this.document,
      backgroundTaskService: this.backgroundTasks,
      booksService: this.booksService,
      audiobookStorageService: this.audiobookStorage ?? undefined,
      readingLogService: this.readingLogService,
      readingAnnotationsService: this.readingAnnotationsService,
      seriesService: this.seriesService,
      readingStatsService: this.readingStatsService,
      coverColorService: this.coverColorService,
      bookMetadataService: this.bookMetadataService,
      metadataCacheService: this.metadataCacheService,
      exploreDiscoveryService: this.exploreDiscoveryService,
      exploreSagaService: this.exploreSagaService,
      localRecommendationsProvider: this.localRecommendationsProvider,
      localFolderSyncService: this.injector.get(LocalFolderSyncService, null) ?? undefined,
      ratingReminderService: this.injector.get(RatingReminderService, null) ?? undefined,
      uiStateService: this.uiStateService,
      storageAdapter: this.storageAdapter,
      tabSync: this.tabSync,
    });
  }

  async requestPersistentStorage(): Promise<PersistentStorageRequestResult> {
    return requestNavigatorPersistentStorage();
  }

  async computeStorageBreakdown(): Promise<StorageBreakdownSummary> {
    return computeLibraryStorageBreakdown(this.document, this.prefRefs(), {
      ensureStoresReady: () => this.ensureStoresReady(),
      ebookStorage: this.ebookStorage,
      audiobookStorage: this.audiobookStorage ?? undefined,
      storageAdapter: this.storageAdapter,
      coverBlobService: this.coverBlobService,
      booksService: this.booksService,
      readingLogService: this.readingLogService,
      readingAnnotationsService: this.readingAnnotationsService,
      seriesService: this.seriesService,
      readingStatsService: this.readingStatsService,
    });
  }

  private async ensureStoresReady(): Promise<void> {
    await Promise.all([
      this.seriesService.ensureInitialized(),
      this.readingAnnotationsService.ensureInitialized(),
      this.audiobookStorage?.ensureInitialized() ?? Promise.resolve(),
    ]);
  }

  private createEnvelope(books: Book[], includeCovers: boolean): BookstackBackupEnvelope {
    return buildBookstackBackupEnvelope({
      books,
      readingLogs: this.readingLogService.readingLogs(),
      annotations: this.readingAnnotationsService.annotations(),
      seriesMetadata: this.seriesService.metadata(),
      audiobookMetadata: this.audiobookStorage
        ? Array.from(this.audiobookStorage.audiobookIndex().values())
        : undefined,
      readingGoals: this.readingStatsService.goals(),
      includeCovers,
      preferences: this.appPreferencesService.includePreferencesInBackup()
        ? captureBackupPreferences(this.prefRefs())
        : undefined,
    });
  }

  private prefRefs(): PreferenceStoreRefs {
    return {
      i18n: this.i18n,
      themeService: this.themeService,
      dockPositionService: this.dockPositionService,
      catalogFilterService: this.catalogFilterService,
      appPreferencesService: this.appPreferencesService,
      confirmDialogService: this.confirmDialogService,
    };
  }

  private download(
    content: string | Uint8Array,
    prefix: string,
    extension: string,
    mimeType: string,
    markBackup = true
  ): void {
    downloadPortabilityFile(
      this.document,
      content,
      prefix,
      extension,
      mimeType,
      markBackup ? () => this.appPreferencesService.markBackupExported() : undefined
    );
  }
}
