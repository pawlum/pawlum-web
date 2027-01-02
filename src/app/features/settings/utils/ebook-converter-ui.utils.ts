import { Book } from '@domain/books/models/book.model';
import { EbookFileRecord, EbookSummary } from '@domain/books/models/ebook.model';
import { formatEbookFileSize } from '@features/books/utils/ebook-metadata-merge.utils';
import {
  EbookConversionError,
  EbookConversionResult,
  isReaderSupportedTargetFormat,
} from '../models/ebook-converter.model';
import type { EbookConverterCopy } from './ebook-converter.i18n';

export const CONVERTER_ACCEPTED_EXTENSIONS =
  '.epub,.mobi,.prc,.azw3,.kf8,.azw,.fb2,.fbz,.fb2.zip,.cbz,.pdf,.txt,.md,.markdown,.html,.htm';

export interface BlobDownloadHandle {
  url: string;
  revoke: () => void;
}

export interface ReplacedBookPayload {
  record: EbookFileRecord;
  updatedBook: Book;
}

export function mapConverterErrorMessage(err: unknown, copy: EbookConverterCopy): string {
  if (err instanceof EbookConversionError) {
    switch (err.code) {
      case 'DRM_PROTECTED':
        return copy.drmProtectedError;
      case 'FILE_TOO_LARGE':
        return copy.fileTooLargeError;
      case 'UNSUPPORTED_PAIR':
        return copy.unsupportedFormatError;
      case 'CANCELLED':
        return copy.cancelledMessage;
      default:
        return copy.conversionFailedError;
    }
  }
  return copy.conversionFailedError;
}

export function triggerConvertedBlobDownload(blob: Blob, fileName: string): BlobDownloadHandle {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();

  let revoked = false;
  const timerId = setTimeout(() => {
    if (!revoked) {
      revoked = true;
      URL.revokeObjectURL(url);
    }
  }, 1000);

  return {
    url,
    revoke: () => {
      if (!revoked) {
        revoked = true;
        clearTimeout(timerId);
        URL.revokeObjectURL(url);
      }
    },
  };
}

export function formatConversionDuration(durationMs: number): string {
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    return '0 ms';
  }
  if (durationMs < 1000) {
    return `${Math.round(durationMs)} ms`;
  }
  return `${(durationMs / 1000).toFixed(1)} s`;
}

export function formatConverterTemplate(template: string, params: Record<string, string>): string {
  let output = template;
  for (const [key, value] of Object.entries(params)) {
    output = output.replaceAll(`{${key}}`, value);
  }
  return output;
}

export function formatConverterTaskSubtitle(result: EbookConversionResult): string {
  return `${result.fileName} · ${formatEbookFileSize(result.sizeBytes)} · ${formatConversionDuration(result.durationMs)}`;
}

/**
 * Builds the replacement IndexedDB record and updated Book metadata for a converted eBook.
 * Returns null for download-only formats (e.g. `.rtf`).
 * Clears stale format-specific reader anchors while preserving physical pages & reading progress.
 */
export function buildReplacedBookFromConversion(
  book: Book,
  converted: EbookConversionResult,
  now = new Date().toISOString()
): ReplacedBookPayload | null {
  if (!isReaderSupportedTargetFormat(converted.targetFormat)) {
    return null;
  }

  const record: EbookFileRecord = {
    bookId: book.id,
    fileName: converted.fileName,
    mimeType: converted.mimeType,
    format: converted.targetFormat,
    sizeBytes: converted.sizeBytes,
    uploadedAt: now,
    blob: converted.blob,
  };

  const previousFraction = book.ebook?.progressFraction;
  const safeFraction =
    typeof previousFraction === 'number' && Number.isFinite(previousFraction)
      ? Math.max(0, Math.min(1, previousFraction))
      : undefined;

  const nextSummary: EbookSummary = {
    format: converted.targetFormat,
    fileName: converted.fileName,
    sizeBytes: converted.sizeBytes,
    uploadedAt: now,
    ...(book.ebook?.estimatedPages !== undefined
      ? { estimatedPages: book.ebook.estimatedPages }
      : {}),
    ...(safeFraction !== undefined ? { progressFraction: safeFraction } : {}),
  };

  const updatedBook: Book = {
    ...book,
    ebook: nextSummary,
    updatedAt: now,
  };

  return { record, updatedBook };
}
