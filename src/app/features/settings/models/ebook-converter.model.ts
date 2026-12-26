import type { EbookFormat } from '@domain/books/models/ebook.model';

export type ConvertibleSourceFormat = Exclude<EbookFormat, 'pdf'>;
export type ConvertibleTargetFormat =
  'epub' | 'fb2' | 'mobi' | 'html' | 'md' | 'txt' | 'rtf' | 'pdf';
export type PdfPageSize = 'a4' | 'letter';
export type PdfFontSize = 10 | 11 | 12 | 14;

export const MAX_CONVERTER_INPUT_BYTES = 100 * 1024 * 1024;

/**
 * Single Source of Truth for supported client-side conversion pairs.
 * Fixed-layout `pdf -> epub` is intentionally excluded in the web client.
 */
export const CONVERSION_MATRIX: Readonly<Record<EbookFormat, readonly ConvertibleTargetFormat[]>> =
  {
    txt: ['epub', 'fb2', 'mobi', 'html', 'md', 'rtf', 'pdf'],
    md: ['epub', 'fb2', 'mobi', 'html', 'txt', 'rtf', 'pdf'],
    html: ['epub', 'fb2', 'mobi', 'md', 'txt', 'rtf', 'pdf'],
    fb2: ['epub', 'mobi', 'html', 'md', 'txt', 'rtf', 'pdf'],
    epub: ['fb2', 'mobi', 'html', 'md', 'txt', 'rtf', 'pdf'],
    mobi: ['epub', 'fb2', 'html', 'md', 'txt', 'rtf', 'pdf'],
    azw3: ['epub', 'fb2', 'html', 'md', 'txt', 'rtf', 'pdf'],
    kf8: ['epub', 'fb2', 'html', 'md', 'txt', 'rtf', 'pdf'],
    azw: ['epub', 'fb2', 'html', 'md', 'txt', 'rtf', 'pdf'],
    cbz: ['pdf'],
    pdf: [],
  };

export const TARGET_FORMAT_MIME_TYPES: Readonly<Record<ConvertibleTargetFormat, string>> = {
  epub: 'application/epub+zip',
  fb2: 'application/x-fictionbook+xml',
  mobi: 'application/x-mobipocket-ebook',
  html: 'text/html;charset=utf-8',
  md: 'text/markdown;charset=utf-8',
  txt: 'text/plain;charset=utf-8',
  rtf: 'application/rtf',
  pdf: 'application/pdf',
};

export interface ConvertedImage {
  id: string;
  mediaType: string;
  bytes: Uint8Array;
  width?: number;
  height?: number;
  alt?: string;
}

export interface ConvertedSection {
  id: string;
  title: string;
  level: number;
  html: string;
  plainText: string;
  markdown?: string;
}

export interface ConvertedDocument {
  sourceFormat: ConvertibleSourceFormat;
  title: string;
  author?: string;
  language: string;
  description?: string;
  cover?: ConvertedImage;
  sections: ConvertedSection[];
  comicPages?: ConvertedImage[];
}

export interface EbookConversionOptions {
  targetFormat: ConvertibleTargetFormat;
  title?: string;
  author?: string;
  pdfPageSize?: PdfPageSize;
  pdfFontSize?: PdfFontSize;
}

export type EbookConversionStage = 'reading' | 'parsing' | 'generating' | 'finalizing';

export interface EbookConversionProgress {
  stage: EbookConversionStage;
  percent: number;
}

export interface EbookConversionResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  targetFormat: ConvertibleTargetFormat;
  sizeBytes: number;
  durationMs: number;
}

export type EbookConversionErrorCode =
  'UNSUPPORTED_PAIR' | 'DRM_PROTECTED' | 'FILE_TOO_LARGE' | 'CANCELLED' | 'CONVERSION_FAILED';

export class EbookConversionError extends Error {
  readonly code: EbookConversionErrorCode;

  constructor(code: EbookConversionErrorCode, message: string) {
    super(message);
    this.name = 'EbookConversionError';
    this.code = code;
  }
}

export type ConverterWorkerRequest =
  | {
      id: number;
      action: 'convert';
      sourceFormat: 'txt' | 'md' | 'cbz';
      fileName: string;
      bytes: Uint8Array;
      options: EbookConversionOptions;
    }
  | {
      id: number;
      action: 'write';
      doc: ConvertedDocument;
      options: EbookConversionOptions;
    }
  | {
      id: number;
      action: 'cancel';
      targetId: number;
    };

export type ConverterWorkerResponse =
  | {
      id: number;
      type: 'progress';
      progress: EbookConversionProgress;
    }
  | {
      id: number;
      type: 'success';
      bytes: Uint8Array;
      mimeType: string;
      targetFormat: ConvertibleTargetFormat;
    }
  | {
      id: number;
      type: 'error';
      error: {
        name: string;
        message: string;
        code?: EbookConversionErrorCode;
      };
    };

export function getSupportedTargetFormats(format: EbookFormat): readonly ConvertibleTargetFormat[] {
  return CONVERSION_MATRIX[format] ?? [];
}

export function isConversionSupported(from: EbookFormat, to: ConvertibleTargetFormat): boolean {
  return getSupportedTargetFormats(from).includes(to);
}

/**
 * Returns true when the converted output format is natively supported by Pawlum's eBook reader
 * (e.g. `.rtf` is download-only and cannot replace the linked reader file).
 */
export function isReaderSupportedTargetFormat(
  format: ConvertibleTargetFormat
): format is Exclude<ConvertibleTargetFormat, 'rtf'> {
  return format !== 'rtf';
}

export function buildConvertedFileName(
  originalName: string,
  targetFormat: ConvertibleTargetFormat
): string {
  const trimmed = originalName.trim();
  const withoutExt = trimmed.replace(
    /\.(?:fb2\.zip|epub|mobi|prc|azw3|kf8|azw|fb2|fbz|cbz|pdf|txt|markdown|md|html|htm)$/i,
    ''
  );
  const safeBase =
    withoutExt
      .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '-')
      .replace(/\s+/g, ' ')
      .trim() || 'converted-book';
  return `${safeBase}.${targetFormat}`;
}

export function collectConverterTransferables(values: readonly unknown[]): Transferable[] {
  const unique = new Set<ArrayBuffer>();
  for (const value of values) {
    if (
      value instanceof Uint8Array &&
      value.byteLength > 0 &&
      value.byteOffset === 0 &&
      value.byteLength === value.buffer.byteLength &&
      value.buffer instanceof ArrayBuffer
    ) {
      unique.add(value.buffer);
    }
  }
  return Array.from(unique);
}
