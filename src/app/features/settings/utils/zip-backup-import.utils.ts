import {
  AUDIOBOOK_MIME_TYPES,
  AudiobookFormat,
  AudiobookMetadataRecord,
} from '@domain/books/models/audiobook.model';
import { AUDIOBOOK_MAX_SIZE_BYTES } from '@domain/books/schemas/audiobook.schema';
import { Book } from '@domain/books/models/book.model';
import { EBOOK_MIME_TYPES, EbookFormat } from '@domain/books/models/ebook.model';
import {
  BackupAudiobookManifestEntry,
  BackupEbookManifestEntry,
  ImportPreviewSummary,
  StagedZipAudiobookTrack,
  StagedZipEbook,
} from '../models/data-portability.model';
import { parseBackupJson } from '../schemas/backup.schema';
import { countBookConflicts } from './backup-merge.utils';
import { parseCsvCatalog } from './csv-catalog.utils';
import { binaryToDataUrl, readZipArchive } from './zip-archive.utils';
import {
  findZipEntryByRelativePath,
  isSafeRelativeZipPath,
  verifyZipIntegrityManifest,
} from './zip-backup-integrity.utils';

const MAX_REHYDRATED_COVER_BYTES = 10 * 1024 * 1024;
const ALLOWED_EBOOK_MIME_TYPES = new Set<string>(Object.values(EBOOK_MIME_TYPES));
const ALLOWED_AUDIOBOOK_MIME_TYPES = new Set<string>(Object.values(AUDIOBOOK_MIME_TYPES));
const SUPPORTED_AUDIOBOOK_FORMATS = new Set<AudiobookFormat>([
  'mp3',
  'm4b',
  'm4a',
  'ogg',
  'opus',
  'wav',
  'flac',
]);

export function findZipEntry(
  entries: ReadonlyMap<string, Uint8Array>,
  preferredName: string,
  fallbackExtension: string
): Uint8Array | null {
  const exact = entries.get(preferredName);
  if (exact) return exact;

  const lowerPreferred = preferredName.toLowerCase();
  for (const [path, data] of entries.entries()) {
    const lowerPath = path.toLowerCase();
    if (lowerPath === lowerPreferred || lowerPath.endsWith(`/${lowerPreferred}`)) return data;
  }

  for (const [path, data] of entries.entries()) {
    if (path.toLowerCase().endsWith(fallbackExtension)) return data;
  }

  return null;
}

function resolveCoverMimeType(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  return 'image/jpeg';
}

function findCoverEntryByBookId(
  bookId: string,
  entries: ReadonlyMap<string, Uint8Array>
): string | null {
  if (!isSafeRelativeZipPath(bookId)) {
    return null;
  }
  for (const ext of ['webp', 'jpg', 'jpeg', 'png'] as const) {
    const path = `covers/${bookId}.${ext}`;
    const bytes = findZipEntryByRelativePath(entries, path);
    if (bytes && bytes.byteLength <= MAX_REHYDRATED_COVER_BYTES) {
      return binaryToDataUrl(bytes, resolveCoverMimeType(path));
    }
  }
  return null;
}

function rehydrateZipBookRecord(
  raw: unknown,
  entries: ReadonlyMap<string, Uint8Array>
): { record: unknown; rehydrated: boolean } {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { record: raw, rehydrated: false };
  }
  const record = raw as Record<string, unknown>;
  const rawCover = typeof record['coverUrl'] === 'string' ? record['coverUrl'].trim() : '';
  const bookId = typeof record['id'] === 'string' ? record['id'].trim() : '';

  if (rawCover && !rawCover.startsWith('data:') && !rawCover.startsWith('https://')) {
    const normalizedPath = rawCover.replace(/\\/g, '/').replace(/^\.?\//, '');
    const coverBytes = isSafeRelativeZipPath(normalizedPath)
      ? findZipEntryByRelativePath(entries, normalizedPath)
      : null;
    if (coverBytes && coverBytes.byteLength <= MAX_REHYDRATED_COVER_BYTES) {
      return {
        record: {
          ...record,
          coverUrl: binaryToDataUrl(coverBytes, resolveCoverMimeType(normalizedPath)),
        },
        rehydrated: true,
      };
    }
    if (bookId) {
      const matched = findCoverEntryByBookId(bookId, entries);
      if (matched) return { record: { ...record, coverUrl: matched }, rehydrated: true };
    }
    const withoutInvalidCover = { ...record };
    delete withoutInvalidCover['coverUrl'];
    return { record: withoutInvalidCover, rehydrated: false };
  }

  if (!rawCover && bookId) {
    const matched = findCoverEntryByBookId(bookId, entries);
    if (matched) return { record: { ...record, coverUrl: matched }, rehydrated: true };
  }
  return { record, rehydrated: false };
}

export function rehydrateZipCovers(
  raw: unknown,
  entries: ReadonlyMap<string, Uint8Array>
): { data: unknown; rehydratedCoversCount: number } {
  let rehydratedCoversCount = 0;
  const rehydrateItem = (item: unknown): unknown => {
    const result = rehydrateZipBookRecord(item, entries);
    if (result.rehydrated) rehydratedCoversCount++;
    return result.record;
  };

  if (Array.isArray(raw)) {
    return { data: raw.map(rehydrateItem), rehydratedCoversCount };
  }

  if (raw !== null && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj['books'])) {
      return {
        data: { ...obj, books: obj['books'].map(rehydrateItem) },
        rehydratedCoversCount,
      };
    }
  }

  return { data: raw, rehydratedCoversCount };
}

export function attachZipCoverToBook(book: Book, entries: ReadonlyMap<string, Uint8Array>): Book {
  if (book.coverUrl?.trim()) return book;
  const matched = findCoverEntryByBookId(book.id, entries);
  return matched ? { ...book, coverUrl: matched } : book;
}

export function extractZipEbooks(
  entries: Map<string, Uint8Array>,
  manifest: readonly BackupEbookManifestEntry[],
  validBooks: readonly Book[]
): StagedZipEbook[] {
  const staged: StagedZipEbook[] = [];
  const seenBookIds = new Set<string>();
  const entryLookup = new Map<string, Uint8Array>();
  for (const [path, bytes] of entries.entries()) entryLookup.set(path.toLowerCase(), bytes);

  for (const item of manifest) {
    if (!isSafeRelativeZipPath(item.path)) {
      throw new Error(`Invalid eBook manifest path "${item.path}": path traversal is forbidden.`);
    }
    const normalizedMime = item.mimeType.trim().toLowerCase();
    if (!ALLOWED_EBOOK_MIME_TYPES.has(normalizedMime)) {
      continue;
    }
    const bytes = entries.get(item.path) ?? entryLookup.get(item.path.toLowerCase());
    if (!bytes || seenBookIds.has(item.bookId)) continue;
    seenBookIds.add(item.bookId);
    staged.push({ ...item, mimeType: normalizedMime, sizeBytes: bytes.byteLength, bytes });
  }

  const booksById = new Map(validBooks.map((book) => [book.id, book]));
  const supportedFormats = new Set<EbookFormat>(Object.keys(EBOOK_MIME_TYPES) as EbookFormat[]);
  const fallbackTimestamp = new Date().toISOString();

  for (const [path, bytes] of entries.entries()) {
    const match = /^ebooks\/([^/]+)\.(epub|mobi|azw3|kf8|azw|fb2|cbz|pdf|txt|md|html)$/i.exec(path);
    if (!match) continue;
    const bookId = match[1];
    const format = match[2].toLowerCase() as EbookFormat;
    if (seenBookIds.has(bookId) || !supportedFormats.has(format)) continue;
    seenBookIds.add(bookId);
    const book = booksById.get(bookId);
    staged.push({
      bookId,
      fileName: book?.ebook?.fileName ?? `${bookId}.${format}`,
      mimeType: EBOOK_MIME_TYPES[format],
      format,
      sizeBytes: bytes.byteLength,
      uploadedAt: book?.ebook?.uploadedAt ?? fallbackTimestamp,
      bytes,
    });
  }
  return staged;
}

export function extractZipAudiobooks(
  entries: Map<string, Uint8Array>,
  manifest: readonly BackupAudiobookManifestEntry[],
  validAudiobookMetadata: readonly AudiobookMetadataRecord[]
): StagedZipAudiobookTrack[] {
  const staged: StagedZipAudiobookTrack[] = [];
  const seenKeys = new Set<string>();
  const entryLookup = new Map<string, Uint8Array>();
  for (const [path, bytes] of entries.entries()) entryLookup.set(path.toLowerCase(), bytes);

  for (const item of manifest) {
    if (!isSafeRelativeZipPath(item.path)) {
      throw new Error(
        `Invalid audiobook manifest path "${item.path}": path traversal is forbidden.`
      );
    }
    const normalizedMime = item.mimeType.trim().toLowerCase();
    if (!ALLOWED_AUDIOBOOK_MIME_TYPES.has(normalizedMime)) {
      continue;
    }
    const bytes = entries.get(item.path) ?? entryLookup.get(item.path.toLowerCase());
    if (!bytes || bytes.byteLength > AUDIOBOOK_MAX_SIZE_BYTES) continue;
    const key = `${item.bookId}:${item.trackIndex}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    staged.push({
      bookId: item.bookId,
      trackId: item.trackId,
      trackIndex: item.trackIndex,
      title: item.title,
      fileName: item.fileName,
      mimeType: normalizedMime,
      format: item.format,
      durationSeconds: item.durationSeconds,
      sizeBytes: bytes.byteLength,
      uploadedAt: item.uploadedAt,
      bytes,
    });
  }

  const metaByBookId = new Map(validAudiobookMetadata.map((meta) => [meta.bookId, meta]));
  const fallbackTimestamp = new Date().toISOString();

  for (const [path, bytes] of entries.entries()) {
    const match = /^audiobooks\/([^/]+)\/(\d+)\.(mp3|m4b|m4a|ogg|opus|wav|flac)$/i.exec(path);
    if (!match) continue;
    const bookId = match[1];
    const trackIndex = Number.parseInt(match[2], 10);
    const format = match[3].toLowerCase() as AudiobookFormat;
    if (
      !Number.isInteger(trackIndex) ||
      trackIndex < 0 ||
      !SUPPORTED_AUDIOBOOK_FORMATS.has(format) ||
      bytes.byteLength > AUDIOBOOK_MAX_SIZE_BYTES
    ) {
      continue;
    }
    const key = `${bookId}:${trackIndex}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const trackMeta = metaByBookId.get(bookId)?.tracks.find((t) => t.trackIndex === trackIndex);
    staged.push({
      bookId,
      trackId: trackMeta?.id ?? `${bookId}-track-${trackIndex}`,
      trackIndex,
      title: trackMeta?.title ?? `Track ${trackIndex + 1}`,
      fileName: trackMeta?.fileName ?? `${trackIndex}.${format}`,
      mimeType: AUDIOBOOK_MIME_TYPES[format],
      format,
      durationSeconds: trackMeta?.durationSeconds ?? 0,
      sizeBytes: bytes.byteLength,
      uploadedAt: trackMeta?.uploadedAt ?? fallbackTimestamp,
      bytes,
    });
  }

  return staged;
}

export async function analyzeZipBackupArchive(
  fileName: string,
  zipBytes: Uint8Array,
  existingBooks: readonly Book[],
  zipReader: (zipBytes: Uint8Array) => Promise<Map<string, Uint8Array>> = readZipArchive
): Promise<ImportPreviewSummary> {
  const entries = await zipReader(zipBytes);
  const integrity = await verifyZipIntegrityManifest(entries);
  const jsonEntry = findZipEntry(entries, 'backup.json', '.json');

  if (jsonEntry) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(new TextDecoder('utf-8').decode(jsonEntry));
    } catch {
      throw new Error('Invalid JSON syntax in backup.json inside ZIP archive.');
    }

    const { data: hydratedJson, rehydratedCoversCount } = rehydrateZipCovers(parsedJson, entries);
    const validation = parseBackupJson(hydratedJson);
    if (!validation.success) throw new Error(validation.error);

    const { duplicateBooksCount, newBooksCount } = countBookConflicts(
      existingBooks,
      validation.data.validBooks
    );
    const stagedEbooks = extractZipEbooks(
      entries,
      validation.data.ebooksManifest ?? [],
      validation.data.validBooks
    );
    const validAudiobookMetadata = validation.data.validAudiobookMetadata ?? [];
    const stagedAudiobooks = extractZipAudiobooks(
      entries,
      validation.data.audiobooksManifest ?? [],
      validAudiobookMetadata
    );

    return {
      format: 'zip',
      fileName,
      validBooks: validation.data.validBooks,
      validReadingLogs: validation.data.validReadingLogs,
      validAnnotations: validation.data.validAnnotations ?? [],
      validSeriesMetadata: validation.data.validSeriesMetadata,
      validAudiobookMetadata,
      readingGoals: validation.data.readingGoals,
      preferences: validation.data.preferences,
      hasPreferences: validation.data.preferences !== null,
      invalidBooksCount: validation.data.invalidBooksCount,
      invalidLogsCount: validation.data.invalidLogsCount,
      invalidAnnotationsCount: validation.data.invalidAnnotationsCount ?? 0,
      invalidSeriesMetadataCount: validation.data.invalidSeriesMetadataCount,
      invalidAudiobookMetadataCount: validation.data.invalidAudiobookMetadataCount ?? 0,
      duplicateBooksCount,
      newBooksCount,
      rehydratedCoversCount,
      ebookFilesCount: stagedEbooks.length,
      ebookTotalBytes: stagedEbooks.reduce((sum, item) => sum + item.bytes.byteLength, 0),
      stagedEbooks,
      audiobookFilesCount: stagedAudiobooks.length,
      audiobookTotalBytes: stagedAudiobooks.reduce((sum, item) => sum + item.bytes.byteLength, 0),
      stagedAudiobooks,
      integrityStatus: integrity.status,
      integrityMismatchPaths: integrity.mismatchPaths,
    };
  }

  const csvEntry = findZipEntry(entries, 'catalog.csv', '.csv');
  if (csvEntry) {
    const csvResult = parseCsvCatalog(new TextDecoder('utf-8').decode(csvEntry));
    let rehydratedCoversCount = 0;
    const validBooks = csvResult.validBooks.map((book) => {
      const hydrated = attachZipCoverToBook(book, entries);
      if (!book.coverUrl?.trim() && hydrated.coverUrl?.trim()) rehydratedCoversCount++;
      return hydrated;
    });
    const { duplicateBooksCount, newBooksCount } = countBookConflicts(existingBooks, validBooks);

    return {
      format: 'zip',
      fileName,
      validBooks,
      validReadingLogs: [],
      validAnnotations: [],
      validSeriesMetadata: [],
      readingGoals: null,
      preferences: null,
      hasPreferences: false,
      invalidBooksCount: csvResult.invalidBooksCount,
      invalidLogsCount: 0,
      invalidAnnotationsCount: 0,
      invalidSeriesMetadataCount: 0,
      duplicateBooksCount,
      newBooksCount,
      rehydratedCoversCount,
      integrityStatus: integrity.status,
      integrityMismatchPaths: integrity.mismatchPaths,
    };
  }

  throw new Error('ZIP archive does not contain backup.json or catalog.csv.');
}
