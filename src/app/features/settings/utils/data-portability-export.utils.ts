import { CoverBlobService } from '@core/services/cover-blob.service';
import { Book } from '@domain/books/models/book.model';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { BookstackBackupEnvelope, ExportZipOptions } from '../models/data-portability.model';
import { triggerBrowserFileDownload } from './storage-breakdown.utils';
import { buildStructuredEbookZipEntries, buildZipBackupArchive } from './zip-backup.utils';
import { ZipEntryInput } from './zip-archive.utils';

export function downloadPortabilityFile(
  doc: Document,
  content: string | Uint8Array,
  prefix: string,
  extension: string,
  mimeType: string,
  onMarkBackup?: () => void
): void {
  const stamp = new Date().toISOString().slice(0, 10);
  triggerBrowserFileDownload(doc, content, `${prefix}-${stamp}.${extension}`, mimeType);
  onMarkBackup?.();
}

export function formatJsonPayload(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

export async function exportZipBundleArchive(
  envelope: BookstackBackupEnvelope,
  csvCatalog: string,
  options: ExportZipOptions,
  ebookStorage: EbookStorageService,
  coverBlobService: CoverBlobService,
  createZip: (entries: readonly ZipEntryInput[]) => Promise<Uint8Array>,
  audiobookStorage?: AudiobookStorageService | null
): Promise<Uint8Array> {
  return buildZipBackupArchive(
    envelope,
    csvCatalog,
    options.includeEbooks
      ? {
          ensureInitialized: () => ebookStorage.ensureInitialized(),
          infos: () => Array.from(ebookStorage.ebookIndex().values()),
          getFile: (bookId) => ebookStorage.getFile(bookId),
        }
      : undefined,
    { getCover: (bookId) => coverBlobService.getCoverRecord(bookId) },
    createZip,
    options.includeAudiobooks && audiobookStorage
      ? {
          ensureInitialized: () => audiobookStorage.ensureInitialized(),
          metadatas: () => Array.from(audiobookStorage.audiobookIndex().values()),
          getTracks: (bookId) => audiobookStorage.getTracks(bookId),
        }
      : undefined
  );
}

export async function exportStructuredEbooksArchive(
  books: readonly Book[],
  labels: { unknownAuthorLabel: string; untitledBookLabel: string },
  ebookStorage: EbookStorageService,
  createZip: (entries: readonly ZipEntryInput[]) => Promise<Uint8Array>
): Promise<Uint8Array> {
  await ebookStorage.ensureInitialized();
  const entries = await buildStructuredEbookZipEntries(
    Array.from(ebookStorage.ebookIndex().values()),
    books,
    labels,
    (bookId) => ebookStorage.getFile(bookId)
  );
  return createZip(entries);
}
