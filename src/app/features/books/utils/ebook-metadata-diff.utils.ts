import type { Book } from '@domain/books/models/book.model';
import type {
  EbookExtractedMetadata,
  EbookMetadataDiffField,
  EbookMetadataFieldKey,
  EbookMetadataMergePlan,
  EbookMetadataMergePreferences,
} from '@domain/books/models/ebook.model';
import { normalizeGenreKey } from '@domain/books/utils/tag-normalization.utils';

const DEFAULT_MERGE_PREFERENCES: EbookMetadataMergePreferences = {
  ebookMetadataMergePolicy: 'ask',
  ebookPreservePhysicalPages: true,
};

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
