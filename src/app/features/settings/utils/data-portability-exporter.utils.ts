import { I18nService } from '@core/i18n/i18n.service';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { CoverBlobService } from '@core/services/cover-blob.service';
import { formatTaskBytes } from '@core/utils/background-task-format.utils';
import { Book } from '@domain/books/models/book.model';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { BookstackBackupEnvelope, ExportZipOptions } from '../models/data-portability.model';
import { PortabilityWorkerService } from '../services/portability-worker.service';
import { serializeBooksToCsv } from './csv-catalog.utils';
import { exportBooksToGoodreadsCsv } from './csv-external-presets.utils';
import { hydrateIdbCoversForJson } from './data-portability-covers.utils';
import {
  exportStructuredEbooksArchive,
  exportZipBundleArchive,
  formatJsonPayload,
} from './data-portability-export.utils';
import { PortabilityTaskOptions, runPortabilityTask } from './data-portability-task.utils';

const JSON_MIME = 'application/json;charset=utf-8';
const CSV_MIME = 'text/csv;charset=utf-8';
const ZIP_MIME = 'application/zip';

export abstract class DataPortabilityExporter {
  protected abstract readonly booksService: BooksService;
  protected abstract readonly ebookStorage: EbookStorageService;
  protected abstract readonly audiobookStorage: AudiobookStorageService | null;
  protected abstract readonly portabilityWorker: PortabilityWorkerService;
  protected abstract readonly backgroundTasks: BackgroundTaskService;
  protected abstract readonly coverBlobService: CoverBlobService;
  protected abstract readonly i18n: I18nService;
  protected abstract ensureStoresReady(): Promise<void>;
  protected abstract createEnvelope(books: Book[], includeCovers: boolean): BookstackBackupEnvelope;
  protected abstract download(
    content: string | Uint8Array,
    prefix: string,
    extension: string,
    mimeType: string,
    markBackup?: boolean
  ): void;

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
}
