import { Book, BookCreateDto } from '@domain/books/models/book.model';
import {
  EBOOK_MIME_TYPES,
  EbookExtractedMetadata,
  EbookExtractorError,
  EbookFileRecord,
  EbookFormat,
  EbookMetadataDiffField,
  EbookMetadataFieldKey,
  EbookMetadataMergePlan,
  EbookMetadataMergePreferences,
  EbookSummary,
} from '@domain/books/models/ebook.model';
import { normalizeGenreKey } from '@domain/books/utils/tag-normalization.utils';

export interface FoliateSectionLike {
  size?: number;
}

export interface FoliateBookLike {
  pageList?: readonly unknown[] | null;
  sections?: readonly (FoliateSectionLike | null | undefined)[] | null;
}

const DEFAULT_MERGE_PREFERENCES: EbookMetadataMergePreferences = {
  ebookMetadataMergePolicy: 'ask',
  ebookPreservePhysicalPages: true,
};

const EXTENSION_FORMAT_MAP: ReadonlyArray<readonly [string, EbookFormat]> = [
  ['.fb2.zip', 'fb2'],
  ['.epub', 'epub'],
  ['.mobi', 'mobi'],
  ['.prc', 'mobi'],
  ['.azw3', 'azw3'],
  ['.kf8', 'kf8'],
  ['.azw', 'azw'],
  ['.fb2', 'fb2'],
  ['.fbz', 'fb2'],
  ['.cbz', 'cbz'],
  ['.pdf', 'pdf'],
  ['.txt', 'txt'],
  ['.markdown', 'md'],
  ['.md', 'md'],
  ['.html', 'html'],
  ['.htm', 'html'],
];

const MIME_FORMAT_MAP: Readonly<Record<string, EbookFormat>> = {
  'application/epub+zip': 'epub',
  'application/x-mobipocket-ebook': 'mobi',
  'application/vnd.amazon.ebook': 'azw3',
  'application/x-fictionbook+xml': 'fb2',
  'application/x-zip-compressed-fb2': 'fb2',
  'application/vnd.comicbook+zip': 'cbz',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/x-markdown': 'md',
  'text/html': 'html',
  'application/xhtml+xml': 'html',
};

const VIRTUAL_PAGE_BYTE_DIVISOR = 1200;

/**
 * Detects the canonical eBook format from a `File` or filename.
 * Throws `EbookExtractorError('UNSUPPORTED_FORMAT', ...)` for unsupported extensions such as `.cbr`, `.acsm`, or `.kfx`.
 */
export function detectEbookFormat(file: Pick<File, 'name' | 'type'> | string): EbookFormat {
  const fileName = (typeof file === 'string' ? file : file.name).trim().toLowerCase();
  const mimeType = typeof file === 'string' ? '' : (file.type ?? '').trim().toLowerCase();

  for (const [ext, format] of EXTENSION_FORMAT_MAP) {
    if (fileName.endsWith(ext)) {
      return format;
    }
  }

  if (mimeType && MIME_FORMAT_MAP[mimeType]) {
    return MIME_FORMAT_MAP[mimeType];
  }

  throw new EbookExtractorError(
    'UNSUPPORTED_FORMAT',
    `Unsupported eBook format for "${typeof file === 'string' ? file : file.name}". Supported formats: EPUB, MOBI, AZW3, KF8, AZW, FB2, CBZ, PDF, TXT, MD, HTML.`
  );
}

/**
 * Estimates a deterministic virtual page count from a `foliate-js` book object.
 * Prefers embedded EPUB `pageList`, comic image counts for `.cbz`, or ~1,200 bytes/chars per page.
 */
export function estimateVirtualPages(book: FoliateBookLike, format: EbookFormat): number {
  if (Array.isArray(book.pageList) && book.pageList.length > 0) {
    return book.pageList.length;
  }

  const validSections = (book.sections ?? []).filter((section): section is FoliateSectionLike =>
    Boolean(section)
  );

  if (format === 'cbz' && validSections.length > 0) {
    return validSections.length;
  }

  const totalBytes = validSections.reduce((sum, section) => {
    const size = typeof section.size === 'number' && section.size > 0 ? section.size : 0;
    return sum + size;
  }, 0);

  if (totalBytes > 0) {
    return Math.max(1, Math.round(totalBytes / VIRTUAL_PAGE_BYTE_DIVISOR));
  }

  if (validSections.length > 0) {
    return Math.max(1, validSections.length);
  }

  return 1;
}

function isEmptyFieldValue(value: string | number | string[] | undefined): boolean {
  if (value === undefined || value === null) {
    return true;
  }
  if (typeof value === 'number') {
    return !Number.isFinite(value) || value <= 0;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return value.trim().length === 0;
}

function areFieldValuesEqual(
  key: EbookMetadataFieldKey,
  current: string | number | string[] | undefined,
  extracted: string | number | string[] | undefined
): boolean {
  if (isEmptyFieldValue(current) && isEmptyFieldValue(extracted)) {
    return true;
  }
  if (isEmptyFieldValue(current) || isEmptyFieldValue(extracted)) {
    return false;
  }

  if (key === 'genre' && Array.isArray(current) && Array.isArray(extracted)) {
    if (current.length !== extracted.length) {
      return false;
    }
    const currentSet = new Set(current.map(normalizeGenreKey));
    return extracted.every((tag) => currentSet.has(normalizeGenreKey(tag)));
  }

  if (typeof current === 'number' && typeof extracted === 'number') {
    return current === extracted;
  }

  return String(current).trim() === String(extracted).trim();
}

function formatSeriesDisplay(name?: string, volume?: number): string | undefined {
  const trimmed = name?.trim();
  if (!trimmed) {
    return undefined;
  }
  return volume !== undefined && Number.isFinite(volume) && volume > 0
    ? `${trimmed} #${volume}`
    : trimmed;
}

function parseSeriesDisplay(display: string): { name: string; volumeNumber?: number } {
  const match = display.match(/^(.*)\s+#(\d+(?:\.\d+)?)$/);
  if (!match) {
    return { name: display.trim() };
  }
  const volumeNumber = Number.parseFloat(match[2]);
  return {
    name: match[1].trim(),
    ...(Number.isFinite(volumeNumber) && volumeNumber > 0 ? { volumeNumber } : {}),
  };
}

/**
 * Builds a deterministic merge plan comparing extracted eBook metadata against an optional existing `Book`
 * while honoring the user's `ebookMetadataMergePolicy` and `ebookPreservePhysicalPages` preferences.
 */
export function buildEbookMetadataMergePlan(
  existingBook: Partial<Book> | null,
  extracted: EbookExtractedMetadata,
  preferences: EbookMetadataMergePreferences = DEFAULT_MERGE_PREFERENCES
): EbookMetadataMergePlan {
  const currentSeriesDisplay = formatSeriesDisplay(
    existingBook?.series?.name,
    existingBook?.series?.volumeNumber
  );
  const extractedSeriesDisplay = formatSeriesDisplay(extracted.seriesName, extracted.seriesVolume);

  const candidates: Array<{
    key: EbookMetadataFieldKey;
    currentValue: string | number | string[] | undefined;
    ebookValue: string | number | string[] | undefined;
  }> = [
    { key: 'title', currentValue: existingBook?.title, ebookValue: extracted.title },
    { key: 'author', currentValue: existingBook?.author, ebookValue: extracted.author },
    { key: 'publisher', currentValue: existingBook?.publisher, ebookValue: extracted.publisher },
    {
      key: 'publicationYear',
      currentValue: existingBook?.publicationYear,
      ebookValue: extracted.publicationYear,
    },
    { key: 'isbn', currentValue: existingBook?.isbn, ebookValue: extracted.isbn },
    {
      key: 'totalPages',
      currentValue: existingBook?.totalPages,
      ebookValue: extracted.estimatedPages,
    },
    { key: 'coverUrl', currentValue: existingBook?.coverUrl, ebookValue: extracted.coverDataUrl },
    {
      key: 'genre',
      currentValue: existingBook?.genre,
      ebookValue: extracted.genres?.length ? extracted.genres : undefined,
    },
    { key: 'series', currentValue: currentSeriesDisplay, ebookValue: extractedSeriesDisplay },
    { key: 'synopsis', currentValue: existingBook?.synopsis, ebookValue: extracted.description },
  ];

  const isNewBook = existingBook === null;
  const policy = preferences.ebookMetadataMergePolicy;
  const preservePhysicalPages =
    !isNewBook &&
    preferences.ebookPreservePhysicalPages &&
    typeof existingBook?.totalPages === 'number' &&
    existingBook.totalPages > 0;

  const fields: EbookMetadataDiffField[] = [];

  for (const candidate of candidates) {
    if (isEmptyFieldValue(candidate.ebookValue)) {
      continue;
    }

    if (
      !isNewBook &&
      areFieldValuesEqual(candidate.key, candidate.currentValue, candidate.ebookValue)
    ) {
      continue;
    }

    const isCurrentEmpty = isNewBook || isEmptyFieldValue(candidate.currentValue);
    let selectedByDefault = false;

    if (isNewBook) {
      selectedByDefault = true;
    } else if (policy !== 'never') {
      selectedByDefault = isCurrentEmpty;
      if (candidate.key === 'totalPages' && preservePhysicalPages) {
        selectedByDefault = false;
      }
    }

    const field: EbookMetadataDiffField = {
      key: candidate.key,
      currentValue: candidate.currentValue,
      ebookValue: candidate.ebookValue,
      selectedByDefault,
    };

    if (candidate.key === 'totalPages') {
      field.totalPagesSource = 'ebook-estimate';
      if (preservePhysicalPages) {
        field.preservePhysicalPagesBadge = true;
      }
    }

    fields.push(field);
  }

  const hasDifferences = fields.length > 0;
  if (isNewBook) {
    return {
      fields,
      hasDifferences,
      mode: 'new-book',
      shouldPromptModal: false,
      shouldAutoApply: hasDifferences,
    };
  }

  return {
    fields,
    hasDifferences,
    mode: policy,
    shouldPromptModal: policy === 'ask' && hasDifferences,
    shouldAutoApply: policy === 'fill-empty' && fields.some((field) => field.selectedByDefault),
  };
}

/**
 * Applies selected metadata fields from a merge plan onto a `BookCreateDto` patch without mutating the input.
 */
export function applyEbookMetadataMergePlan(
  bookPatch: Partial<BookCreateDto>,
  plan: EbookMetadataMergePlan,
  selectedFields?: ReadonlySet<EbookMetadataFieldKey> | readonly EbookMetadataFieldKey[],
  extracted?: EbookExtractedMetadata
): Partial<BookCreateDto> {
  const activeSelection = selectedFields
    ? new Set<EbookMetadataFieldKey>(selectedFields)
    : new Set<EbookMetadataFieldKey>(
        plan.fields.filter((field) => field.selectedByDefault).map((field) => field.key)
      );

  const nextPatch: Partial<BookCreateDto> = { ...bookPatch };

  for (const field of plan.fields) {
    if (!activeSelection.has(field.key) || field.ebookValue === undefined) {
      continue;
    }

    switch (field.key) {
      case 'title':
        nextPatch.title = String(field.ebookValue);
        break;
      case 'author':
        nextPatch.author = String(field.ebookValue);
        break;
      case 'publisher':
        nextPatch.publisher = String(field.ebookValue);
        break;
      case 'publicationYear':
        nextPatch.publicationYear = Number(field.ebookValue);
        break;
      case 'isbn':
        nextPatch.isbn = String(field.ebookValue);
        break;
      case 'totalPages':
        nextPatch.totalPages = Number(field.ebookValue);
        break;
      case 'coverUrl':
        nextPatch.coverUrl = String(field.ebookValue);
        break;
      case 'genre':
        nextPatch.genre = Array.isArray(field.ebookValue) ? [...field.ebookValue] : undefined;
        break;
      case 'series': {
        const parsed = extracted?.seriesName
          ? {
              name: extracted.seriesName,
              ...(extracted.seriesVolume !== undefined
                ? { volumeNumber: extracted.seriesVolume }
                : {}),
            }
          : parseSeriesDisplay(String(field.ebookValue));
        nextPatch.series = {
          id: bookPatch.series?.id ?? crypto.randomUUID(),
          name: parsed.name,
          ...(parsed.volumeNumber !== undefined ? { volumeNumber: parsed.volumeNumber } : {}),
        };
        break;
      }
      case 'synopsis':
        nextPatch.synopsis = String(field.ebookValue);
        break;
      case 'notes':
        nextPatch.notes = String(field.ebookValue);
        break;
    }
  }

  return nextPatch;
}

/**
 * Builds both the IndexedDB binary record and the lightweight `Book.ebook` summary
 * for attaching an eBook file to a book.
 */
export function buildEbookAttachment(
  bookId: string,
  file: File,
  extracted: EbookExtractedMetadata,
  uploadedAt: string = new Date().toISOString()
): { record: EbookFileRecord; summary: EbookSummary } {
  const mimeType = file.type.trim() || EBOOK_MIME_TYPES[extracted.format];
  const record: EbookFileRecord = {
    bookId,
    fileName: file.name,
    mimeType,
    format: extracted.format,
    sizeBytes: file.size,
    uploadedAt,
    blob: file,
  };
  const summary: EbookSummary = {
    format: extracted.format,
    fileName: file.name,
    sizeBytes: file.size,
    uploadedAt,
    ...(extracted.estimatedPages !== undefined ? { estimatedPages: extracted.estimatedPages } : {}),
  };
  return { record, summary };
}

/**
 * Formats a byte count as a compact human-readable file size string.
 */
export function formatEbookFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB'] as const;
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  const decimals = unitIndex === 0 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(decimals)} ${units[unitIndex]}`;
}
