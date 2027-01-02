import { CoverBlobService } from '@core/services/cover-blob.service';
import { CoverColorService } from '@core/services/cover-color.service';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { UiStateService } from '@core/services/ui-state.service';
import { UndoHistoryService } from '@core/services/undo-history.service';
import { isIdbCoverUrl } from '@core/utils/cover-blob.utils';
import {
  AudiobookMetadataRecord,
  AudiobookTrackRecord,
} from '@domain/books/models/audiobook.model';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { EbookFileRecord } from '@domain/books/models/ebook.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import type { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';

export interface BooksCascadeDeps {
  readonly storeName: string;
  readonly storage: StorageAdapterService;
  readonly coverBlob: CoverBlobService;
  readonly coverColor: CoverColorService;
  readonly getEbookStorage: () => EbookStorageService;
  readonly getAudiobookStorage?: () => Promise<AudiobookStorageService>;
  readonly getReadingLogService: () => ReadingLogService;
  readonly getAnnotationsService: () => ReadingAnnotationsService;
}

export interface AudiobookCascadeSnapshot {
  readonly tracks: AudiobookTrackRecord[];
  readonly metadata: AudiobookMetadataRecord;
}

export interface SingleBookCascadeSnapshot {
  readonly logs: ReadingLog[];
  readonly annotations: ReadingAnnotation[];
  readonly coverBlob: Blob | null;
  readonly ebookRecord: EbookFileRecord | null;
  readonly audiobookSnapshot?: AudiobookCascadeSnapshot | null;
}

export interface ManyBooksCascadeSnapshot {
  readonly books: Book[];
  readonly logs: ReadingLog[];
  readonly annotations: ReadingAnnotation[];
  readonly coverBlobs: Map<string, Blob>;
  readonly audiobookSnapshots?: Map<string, AudiobookCascadeSnapshot>;
}

export async function offloadBookCoverIfNeeded(
  bookId: string,
  coverUrl: string | undefined,
  book: Book,
  coverBlob: CoverBlobService
): Promise<Book> {
  if (coverUrl?.startsWith('data:image/') && (await coverBlob.canStoreBlobs())) {
    const offloadedUrl = await coverBlob.offloadDataUrl(bookId, coverUrl);
    return { ...book, coverUrl: offloadedUrl };
  }
  return book;
}

export async function cleanupReplacedCoverIfNeeded(
  bookId: string,
  previousBook: Book | undefined,
  nextBook: Book,
  coverColor: CoverColorService,
  coverBlob: CoverBlobService
): Promise<void> {
  if (previousBook && previousBook.coverUrl !== nextBook.coverUrl) {
    coverColor.evictBook(bookId);
    if (!isIdbCoverUrl(nextBook.coverUrl)) {
      await coverBlob.deleteCover(bookId);
    }
  }
}

export async function runBackgroundCoverMigration(
  books: Book[],
  coverBlob: CoverBlobService,
  updateMany: (books: Book[]) => Promise<boolean>
): Promise<void> {
  if (typeof coverBlob.migrateInlineBase64Covers !== 'function') return;
  try {
    const migrated = await coverBlob.migrateInlineBase64Covers(books);
    if (migrated.length > 0) await updateMany(migrated);
  } catch (error: unknown) {
    console.warn('[BooksService] Background cover migration failed:', error);
  }
}

export async function runBackgroundBookmarkMigration(
  books: Book[],
  getAnnotationsService: () => ReadingAnnotationsService | null,
  updateMany: (books: Book[]) => Promise<boolean>
): Promise<void> {
  if (!books.some((book) => (book.ebook?.bookmarks?.length ?? 0) > 0)) return;
  try {
    const annotationsService = getAnnotationsService();
    if (
      !annotationsService ||
      typeof annotationsService.migrateLegacyEbookBookmarks !== 'function'
    ) {
      return;
    }
    const { updatedBooks } = await annotationsService.migrateLegacyEbookBookmarks(books);
    if (updatedBooks.length > 0) await updateMany(updatedBooks);
  } catch (error: unknown) {
    console.warn('[BooksService] Background legacy bookmark migration failed:', error);
  }
}

export async function snapshotSingleBookCascade(
  id: string,
  bookSnapshot: Book | undefined,
  deps: BooksCascadeDeps
): Promise<SingleBookCascadeSnapshot> {
  const readingLogService = deps.getReadingLogService();
  const annotationsService = deps.getAnnotationsService();
  await annotationsService.ensureInitialized();

  const logs = bookSnapshot
    ? readingLogService.readingLogs().filter((log) => log.bookId === id)
    : [];
  const annotations = bookSnapshot ? annotationsService.getByBookId(id) : [];
  const coverRecord =
    bookSnapshot && typeof deps.coverBlob.getCoverRecord === 'function'
      ? await deps.coverBlob.getCoverRecord(id)
      : null;
  const ebookStorage = deps.getEbookStorage();
  const ebookRecord =
    bookSnapshot?.ebook && typeof ebookStorage.getFile === 'function'
      ? await ebookStorage.getFile(id)
      : null;

  let audiobookSnapshot: AudiobookCascadeSnapshot | null = null;
  if (bookSnapshot?.audiobook && deps.getAudiobookStorage) {
    audiobookSnapshot = await (await deps.getAudiobookStorage()).snapshotBook(id);
  }

  return {
    logs,
    annotations,
    coverBlob: coverRecord?.blob ?? null,
    ebookRecord: ebookRecord ?? null,
    audiobookSnapshot,
  };
}

export async function removeSingleBookCascade(id: string, deps: BooksCascadeDeps): Promise<void> {
  await deps.storage.remove(deps.storeName, id);
  await deps.coverBlob.deleteCover(id);
  await deps.getEbookStorage().deleteFile(id);
  if (deps.getAudiobookStorage) {
    await (await deps.getAudiobookStorage()).deleteAudiobook(id);
  }
  await deps.getReadingLogService().removeByBookId(id);
  await deps.getAnnotationsService().deleteByBookId(id);
  deps.coverColor.evictBook(id);
}

export async function restoreSingleBookCascade(
  book: Book,
  logs: readonly ReadingLog[],
  annotations: readonly ReadingAnnotation[],
  coverBlob: Blob | null,
  ebookRecord: EbookFileRecord | null,
  deps: BooksCascadeDeps,
  audiobookSnapshot: AudiobookCascadeSnapshot | null = null
): Promise<boolean> {
  if (coverBlob && typeof deps.coverBlob.saveCoverBlob === 'function') {
    await deps.coverBlob.saveCoverBlob(book.id, coverBlob);
  }
  if (ebookRecord) {
    const ebookStorage = deps.getEbookStorage();
    if (typeof ebookStorage.saveFile === 'function') await ebookStorage.saveFile(ebookRecord);
  }
  if (audiobookSnapshot && deps.getAudiobookStorage) {
    const audiobookStorage = await deps.getAudiobookStorage();
    if (typeof audiobookStorage.saveBundle === 'function') {
      await audiobookStorage.saveBundle(audiobookSnapshot.tracks, audiobookSnapshot.metadata, {
        suppressBackgroundTask: true,
      });
    }
  }
  if ((await deps.storage.set(deps.storeName, book)) === false) return false;
  if (logs.length > 0) await deps.getReadingLogService().restoreMany(logs);
  if (annotations.length > 0) await deps.getAnnotationsService().restoreMany(annotations);
  return true;
}

export function restoreSingleBookSnapshot(
  book: Book,
  snap: SingleBookCascadeSnapshot,
  deps: BooksCascadeDeps
): Promise<boolean> {
  return restoreSingleBookCascade(
    book,
    snap.logs,
    snap.annotations,
    snap.coverBlob,
    snap.ebookRecord,
    deps,
    snap.audiobookSnapshot ?? null
  );
}

export async function snapshotManyBooksCascade(
  allBooks: readonly Book[],
  idSet: ReadonlySet<string>,
  deps: BooksCascadeDeps
): Promise<ManyBooksCascadeSnapshot> {
  const readingLogService = deps.getReadingLogService();
  const annotationsService = deps.getAnnotationsService();
  await annotationsService.ensureInitialized();

  const books = allBooks.filter((book) => idSet.has(book.id));
  const logs = readingLogService.readingLogs().filter((log) => idSet.has(log.bookId));
  const annotations = books.flatMap((book) => annotationsService.getByBookId(book.id));
  const coverBlobs = new Map<string, Blob>();

  if (typeof deps.coverBlob.getCoverRecord === 'function') {
    const records = await Promise.all(
      books.map(async (book) => ({
        id: book.id,
        record: await deps.coverBlob.getCoverRecord(book.id),
      }))
    );
    for (const item of records) {
      if (item.record?.blob) coverBlobs.set(item.id, item.record.blob);
    }
  }

  const audioBookIds = books.filter((b) => b.audiobook).map((b) => b.id);
  const audiobookSnapshots =
    audioBookIds.length > 0 && deps.getAudiobookStorage
      ? await (await deps.getAudiobookStorage()).snapshotBooks(audioBookIds)
      : undefined;

  return { books, logs, annotations, coverBlobs, audiobookSnapshots };
}

export async function removeManyBooksCascade(ids: string[], deps: BooksCascadeDeps): Promise<void> {
  if (typeof deps.storage.removeMany === 'function') {
    await deps.storage.removeMany(deps.storeName, ids);
  } else {
    await Promise.all(ids.map((id) => deps.storage.remove(deps.storeName, id)));
  }
  await deps.coverBlob.deleteManyCovers(ids);
  await deps.getEbookStorage().deleteManyFiles(ids);
  if (deps.getAudiobookStorage) {
    await (await deps.getAudiobookStorage()).deleteManyAudiobooks(ids);
  }
  await deps.getReadingLogService().removeByBookIds(ids);
  await deps.getAnnotationsService().deleteByBookIds(ids);
  for (const id of ids) deps.coverColor.evictBook(id);
}

export async function restoreManyBooksCascade(
  books: readonly Book[],
  logs: readonly ReadingLog[],
  annotations: readonly ReadingAnnotation[],
  coverBlobs: ReadonlyMap<string, Blob>,
  deps: BooksCascadeDeps,
  audiobookSnapshots?: ReadonlyMap<string, AudiobookCascadeSnapshot>
): Promise<boolean> {
  if (coverBlobs.size > 0 && typeof deps.coverBlob.saveCoverBlob === 'function') {
    await Promise.all(
      Array.from(coverBlobs.entries()).map(([bookId, blob]) =>
        deps.coverBlob.saveCoverBlob(bookId, blob)
      )
    );
  }
  if (audiobookSnapshots && audiobookSnapshots.size > 0 && deps.getAudiobookStorage) {
    await (await deps.getAudiobookStorage()).restoreSnapshots(audiobookSnapshots);
  }
  if ((await deps.storage.putMany(deps.storeName, [...books])) === false) return false;
  if (logs.length > 0) await deps.getReadingLogService().restoreMany(logs);
  if (annotations.length > 0) await deps.getAnnotationsService().restoreMany(annotations);
  return true;
}

export function restoreManyBooksSnapshot(
  snap: ManyBooksCascadeSnapshot,
  deps: BooksCascadeDeps
): Promise<boolean> {
  return restoreManyBooksCascade(
    snap.books,
    snap.logs,
    snap.annotations,
    snap.coverBlobs,
    deps,
    snap.audiobookSnapshots
  );
}

export function recordBookUndoToast(
  undoHistory: UndoHistoryService,
  uiState: UiStateService,
  options: {
    label: string;
    toastMessage: string;
    undoActionLabel: string;
    durationMs?: number;
    undo: () => Promise<void>;
    redo: () => Promise<void>;
    fallbackToDirectUndo?: boolean;
  }
): void {
  const opId = undoHistory.record({
    label: options.label,
    undo: options.undo,
    redo: options.redo,
  });
  const action = opId
    ? {
        actionLabel: options.undoActionLabel,
        onAction: () => undoHistory.undoById(opId).then(() => undefined),
        ...(options.durationMs !== undefined ? { durationMs: options.durationMs } : {}),
      }
    : options.fallbackToDirectUndo
      ? {
          actionLabel: options.undoActionLabel,
          onAction: options.undo,
          ...(options.durationMs !== undefined ? { durationMs: options.durationMs } : {}),
        }
      : undefined;
  uiState.showToast(options.toastMessage, action);
}

export async function runShelfBatchWithUndo(
  beforeBooks: Book[],
  afterBooks: Book[],
  label: string,
  toastMessage: string,
  undoActionLabel: string,
  persistenceErrorLabel: string,
  updateMany: (books: Book[]) => Promise<boolean>,
  undoHistory: UndoHistoryService,
  uiState: UiStateService
): Promise<number> {
  if (!(await updateMany(afterBooks))) {
    uiState.showToast(persistenceErrorLabel);
    return 0;
  }
  recordBookUndoToast(undoHistory, uiState, {
    label,
    toastMessage,
    undoActionLabel,
    undo: async () => void (await updateMany(beforeBooks)),
    redo: async () => void (await updateMany(afterBooks)),
  });
  return afterBooks.length;
}
