export interface ZipEntryInput {
  path: string;
  data: Uint8Array | string;
}

export interface BinaryCoverData {
  bytes: Uint8Array;
  extension: 'webp' | 'jpg' | 'png';
  mimeType: string;
}

export type ZipArchiveErrorCode =
  | 'INVALID_ZIP'
  | 'ENTRY_LIMIT_EXCEEDED'
  | 'ENTRY_SIZE_EXCEEDED'
  | 'TOTAL_SIZE_EXCEEDED'
  | 'PATH_TRAVERSAL'
  | 'CRC_MISMATCH'
  | 'UNSUPPORTED_COMPRESSION';

export class ZipArchiveError extends Error {
  readonly code: ZipArchiveErrorCode;

  constructor(code: ZipArchiveErrorCode, message: string) {
    super(message);
    this.name = 'ZipArchiveError';
    this.code = code;
  }
}

export interface ReadZipOptions {
  maxEntries?: number;
  maxEntryBytes?: number;
  maxTotalUncompressedBytes?: number;
}

export const MAX_ZIP_ENTRIES = 10_000;
export const MAX_ZIP_ENTRY_BYTES = 120 * 1024 * 1024;
export const MAX_ZIP_TOTAL_UNCOMPRESSED_BYTES = 250 * 1024 * 1024;

export function normalizeZipPath(rawPath: string): string {
  if (rawPath.includes('\0')) {
    throw new ZipArchiveError('PATH_TRAVERSAL', 'Invalid ZIP entry path: null byte detected.');
  }
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (/^[a-zA-Z]:/.test(normalized)) {
    throw new ZipArchiveError(
      'PATH_TRAVERSAL',
      `Invalid ZIP entry path "${rawPath}": drive letters are forbidden.`
    );
  }
  const segments = normalized.split('/');
  if (segments.some((segment) => segment === '..')) {
    throw new ZipArchiveError(
      'PATH_TRAVERSAL',
      `Invalid ZIP entry path "${rawPath}": path traversal ("..") is forbidden.`
    );
  }
  return normalized;
}
