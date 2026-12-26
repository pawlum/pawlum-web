import { EbookConversionError } from '../models/ebook-converter.model';
import type { EbookConverterCopy } from './ebook-converter.i18n';

export const CONVERTER_ACCEPTED_EXTENSIONS =
  '.epub,.mobi,.prc,.azw3,.kf8,.azw,.fb2,.fbz,.fb2.zip,.cbz,.pdf,.txt,.md,.markdown,.html,.htm';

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

export function triggerConvertedBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
