import { WritableSignal } from '@angular/core';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import {
  canShareFileType,
  copyTextToClipboard,
  downloadBlobFile,
  shareBlobFile,
} from '@shared/utils/web-share.utils';
import { I18nService } from '@core/i18n/i18n.service';
import { CoverBlobService } from '@core/services/cover-blob.service';
import { Book } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { SagaAggregation } from '@domain/series/models/series.model';
import {
  buildBookShareSnapshot,
  buildSagaShareSnapshot,
  buildEntityShareSnapshotFilename,
} from '@shared/schemas/entity-share-snapshot.schema';
import {
  EntityShareCardPayload,
  buildBookShareSummary,
  buildSagaShareSummary,
  loadLocalImageElement,
} from '@shared/utils/entity-share-card.utils';

interface ShareContext {
  mode: 'book' | 'saga';
  book: Book | null;
  saga: SagaAggregation | null;
  i18n: I18nService;
  includeSynopsis: boolean;
  includeQuote: boolean;
  quote: ReadingAnnotation | null;
}

export function buildShareSummary(deps: ShareContext): string {
  const t = deps.i18n.t().entityShare;
  if (deps.mode === 'saga') {
    const currentSaga = deps.saga;
    if (!currentSaga) {
      return '';
    }
    const pubStatus = currentSaga.metadata?.publicationStatus;
    return buildSagaShareSummary(currentSaga, {
      volumesLabel: `${currentSaga.ownedCount} ${t.volumesUnit}`,
      publicationStatusLabel: pubStatus
        ? deps.i18n.t().crossFeature.publicationStatus[pubStatus]
        : undefined,
      includeSynopsis: deps.includeSynopsis,
      synopsisLabel: t.synopsisPrefix,
      averageRatingLabel: t.averageRatingPrefix,
    });
  }

  const currentBook = deps.book;
  if (!currentBook) {
    return '';
  }
  const statusLabel = deps.i18n.t().status[currentBook.status];
  const seriesLabel = currentBook.series
    ? currentBook.series.volumeNumber
      ? `${currentBook.series.name} #${currentBook.series.volumeNumber}`
      : currentBook.series.name
    : undefined;
  return buildBookShareSummary(currentBook, {
    statusLabel,
    includeSynopsis: deps.includeSynopsis,
    includeQuote: deps.includeQuote,
    selectedQuoteText: deps.quote?.content,
    pagesLabel: t.pagesUnit,
    seriesLabel,
    synopsisLabel: t.synopsisPrefix,
    quoteLabel: t.quotePrefix,
  });
}

export function buildSnapshotJson(
  mode: 'book' | 'saga',
  book: Book | null,
  saga: SagaAggregation | null
): { json: string; filename: string } | null {
  if (mode === 'saga') {
    const currentSaga = saga;
    if (!currentSaga) {
      return null;
    }
    const snapshot = buildSagaShareSnapshot(currentSaga);
    return {
      json: JSON.stringify(snapshot, null, 2),
      filename: buildEntityShareSnapshotFilename('saga', currentSaga.name),
    };
  }

  const currentBook = book;
  if (!currentBook) {
    return null;
  }
  const snapshot = buildBookShareSnapshot(currentBook);
  return {
    json: JSON.stringify(snapshot, null, 2),
    filename: buildEntityShareSnapshotFilename('book', currentBook.title),
  };
}

export function buildSnapshotBlob(
  mode: 'book' | 'saga',
  book: Book | null,
  saga: SagaAggregation | null
): { blob: Blob; filename: string } | null {
  const built = buildSnapshotJson(mode, book, saga);
  if (!built) {
    return null;
  }
  return {
    blob: new Blob([built.json], { type: 'application/json' }),
    filename: built.filename,
  };
}

export async function buildCardPayload(
  i18n: I18nService,
  coverBlobService: CoverBlobService,
  mode: 'book' | 'saga',
  book: Book | null,
  saga: SagaAggregation | null,
  accentHex: string | null
): Promise<EntityShareCardPayload | null> {
  const t = i18n.t().entityShare;

  if (mode === 'saga' && saga) {
    const leadBook = saga.books[0];
    const coverImage = leadBook ? await loadLocalCoverImage(coverBlobService, leadBook.id) : null;
    const pubStatus = saga.metadata?.publicationStatus;
    return {
      kind: 'saga',
      title: saga.name,
      subtitle: saga.authors.join(', '),
      badgeText: pubStatus ? i18n.t().crossFeature.publicationStatus[pubStatus] : 'Saga',
      ratingText:
        typeof saga.averageRating === 'number' ? `★ ${saga.averageRating.toFixed(1)}` : undefined,
      metaLine: `${saga.ownedCount} ${t.volumesUnit}`,
      detailLine: saga.metadata?.expectedVolumes
        ? `${saga.completedCount}/${saga.metadata.expectedVolumes} ${t.volumesUnit}`
        : undefined,
      accentHex: accentHex ?? undefined,
      coverImage,
      volumeTitles: saga.books.slice(0, 4).map((b) => b.title),
    };
  }

  if (mode === 'book' && book) {
    const coverImage = await loadLocalCoverImage(coverBlobService, book.id);
    const detailParts: string[] = [];
    if (book.series) {
      detailParts.push(
        book.series.volumeNumber
          ? `${book.series.name} #${book.series.volumeNumber}`
          : book.series.name
      );
    }
    if (book.publicationYear) {
      detailParts.push(String(book.publicationYear));
    }
    return {
      kind: 'book',
      title: book.title,
      subtitle: book.author,
      badgeText: i18n.t().status[book.status],
      ratingText: typeof book.rating === 'number' ? `★ ${book.rating}` : undefined,
      metaLine: book.totalPages > 0 ? `${book.totalPages} ${t.pagesUnit}` : undefined,
      detailLine: detailParts.length > 0 ? detailParts.join(' · ') : undefined,
      accentHex: accentHex ?? undefined,
      coverImage,
    };
  }

  return null;
}

async function loadLocalCoverImage(
  coverBlobService: CoverBlobService,
  bookId: string
): Promise<HTMLImageElement | null> {
  try {
    const record = await coverBlobService.getCoverRecord(bookId);
    if (!record?.blob) {
      return null;
    }
    return await loadLocalImageElement(record.blob);
  } catch {
    return null;
  }
}

interface EbookShareContext {
  book: Book | null;
  isBusy: WritableSignal<boolean>;
  i18n: I18nService;
  ebookStorage: EbookStorageService;
  showFeedback: (message: string, isError: boolean) => void;
}

export async function shareLocalEbook(deps: EbookShareContext): Promise<void> {
  const currentBook = deps.book;
  if (!currentBook || deps.isBusy()) {
    return;
  }
  deps.isBusy.set(true);
  const t = deps.i18n.t().entityShare;
  try {
    const record = await deps.ebookStorage.getFile(currentBook.id);
    if (!record) {
      deps.showFeedback(t.ebookMissingError, true);
      return;
    }
    const typedBlob = new Blob([record.blob], {
      type: record.mimeType || 'application/octet-stream',
    });
    const status = await shareBlobFile(typedBlob, record.fileName, currentBook.title);
    if (status === 'shared') {
      deps.showFeedback(t.feedbackShared, false);
    } else if (status === 'unsupported') {
      const downloaded = downloadBlobFile(typedBlob, record.fileName);
      deps.showFeedback(
        downloaded ? t.ebookDownloadFallbackNotice : t.feedbackDownloadFailed,
        !downloaded
      );
    } else if (status === 'failed') {
      deps.showFeedback(t.feedbackShareFailed, true);
    }
  } finally {
    deps.isBusy.set(false);
  }
}

export async function downloadLocalEbook(deps: EbookShareContext): Promise<void> {
  const currentBook = deps.book;
  if (!currentBook || deps.isBusy()) {
    return;
  }
  deps.isBusy.set(true);
  const t = deps.i18n.t().entityShare;
  try {
    const record = await deps.ebookStorage.getFile(currentBook.id);
    if (!record) {
      deps.showFeedback(t.ebookMissingError, true);
      return;
    }
    const typedBlob = new Blob([record.blob], {
      type: record.mimeType || 'application/octet-stream',
    });
    const ok = downloadBlobFile(typedBlob, record.fileName);
    deps.showFeedback(ok ? t.feedbackDownloaded : t.feedbackDownloadFailed, !ok);
  } finally {
    deps.isBusy.set(false);
  }
}

interface SnapshotActionContext {
  mode: 'book' | 'saga';
  book: Book | null;
  saga: SagaAggregation | null;
  title: string;
  i18n: I18nService;
  showFeedback: (message: string, isError: boolean) => void;
}

export async function shareSnapshot(deps: SnapshotActionContext): Promise<void> {
  const built = buildSnapshotBlob(deps.mode, deps.book, deps.saga);
  if (!built) {
    return;
  }
  const status = await shareBlobFile(built.blob, built.filename, deps.title);
  const t = deps.i18n.t().entityShare;
  if (status === 'shared') {
    deps.showFeedback(t.feedbackShared, false);
  } else if (status === 'unsupported') {
    const ok = downloadBlobFile(built.blob, built.filename);
    deps.showFeedback(ok ? t.feedbackDownloaded : t.feedbackDownloadFailed, !ok);
  } else if (status === 'failed') {
    deps.showFeedback(t.feedbackShareFailed, true);
  }
}

export async function copySnapshotJson(deps: SnapshotActionContext): Promise<void> {
  const built = buildSnapshotJson(deps.mode, deps.book, deps.saga);
  if (!built) {
    return;
  }
  const ok = await copyTextToClipboard(built.json);
  const t = deps.i18n.t().entityShare;
  deps.showFeedback(ok ? t.feedbackJsonCopied : t.feedbackCopyFailed, !ok);
}

export function downloadSnapshot(deps: SnapshotActionContext): void {
  const built = buildSnapshotBlob(deps.mode, deps.book, deps.saga);
  if (!built) {
    return;
  }
  const ok = downloadBlobFile(built.blob, built.filename);
  const t = deps.i18n.t().entityShare;
  deps.showFeedback(ok ? t.feedbackDownloaded : t.feedbackDownloadFailed, !ok);
}

export function canShareEbook(
  mode: 'book' | 'saga',
  book: Book | null,
  ebookStorage: EbookStorageService
): boolean {
  if (mode !== 'book') {
    return false;
  }
  const currentBook = book;
  if (!currentBook) {
    return false;
  }
  const meta = ebookStorage.ebookIndex().get(currentBook.id);
  if (!meta) {
    return false;
  }
  return canShareFileType(meta.mimeType || 'application/octet-stream', meta.fileName || 'book.bin');
}

export function hasShareSynopsis(
  mode: 'book' | 'saga',
  book: Book | null,
  saga: SagaAggregation | null
): boolean {
  return mode === 'saga'
    ? Boolean(saga?.metadata?.description?.trim())
    : Boolean(book?.synopsis?.trim());
}
