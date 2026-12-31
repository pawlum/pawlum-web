import {
  BOOK_RATING_MAX,
  BOOK_RATING_MIN,
  Book,
  BookLoanInfo,
  BookOwnershipStatus,
  BookSeries,
  BookStatus,
  LiteraryCategory,
} from '@domain/books/models/book.model';
import { getBookFormats } from '@domain/books/utils/book-format.utils';
import {
  normalizeGenreKey,
  normalizeGenreList,
  normalizeShelfList,
} from '@domain/books/utils/tag-normalization.utils';
import {
  BOOK_OWNERSHIP_STATUS_VALUES,
  MAX_BOOK_TRANSLATORS_COUNT,
  MAX_BOOK_TRANSLATOR_LENGTH,
  BookFormGroup,
} from './book-form-validation.utils';
import { extractFormFormats } from './book-form-format.utils';

const PURCHASE_CURRENCY_INPUT_REGEX = /^[A-Za-z]{3}$/;

export function normalizeTranslatorList(raw?: readonly string[]): string[] {
  if (!raw || raw.length === 0) {
    return [];
  }

  const seen = new Set<string>();
  const result: string[] = [];

  for (const entry of raw) {
    if (typeof entry !== 'string') {
      continue;
    }
    const normalized = entry
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_BOOK_TRANSLATOR_LENGTH)
      .trim();
    if (!normalized) {
      continue;
    }
    const key = normalizeGenreKey(normalized);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(normalized);
    if (result.length >= MAX_BOOK_TRANSLATORS_COUNT) {
      break;
    }
  }

  return result;
}

/**
 * Patches all book fields (including extended metadata) into the shared reactive BookFormGroup.
 */
export function patchBookToForm(
  form: BookFormGroup,
  book: Book,
  completedValues: Partial<{ currentPage: number; currentChapter: number; endDate: string }> = {},
  defaultPurchaseCurrency = 'EUR'
): void {
  const hasSeries = Boolean(book.series);
  const resolvedCurrency =
    book.purchaseCurrency?.trim().toUpperCase() ||
    defaultPurchaseCurrency.trim().toUpperCase() ||
    'EUR';

  form.patchValue({
    title: book.title,
    author: book.author,
    isbn: book.isbn || '',
    asin: book.asin || '',
    language: book.language || '',
    publisher: book.publisher || '',
    publicationYear: book.publicationYear || null,
    literaryCategory: book.literaryCategory ?? '',
    ownershipStatus: book.ownershipStatus ?? '',
    purchasePrice:
      typeof book.purchasePrice === 'number' && Number.isFinite(book.purchasePrice)
        ? book.purchasePrice
        : null,
    purchaseCurrency: resolvedCurrency,
    purchaseDate: book.purchaseDate || '',
    totalPages: book.totalPages,
    currentPage: completedValues.currentPage ?? book.currentPage,
    totalChapters: book.totalChapters ?? 0,
    currentChapter: completedValues.currentChapter ?? book.currentChapter ?? 0,
    totalCharacters: book.totalCharacters ?? 0,
    status: book.status,
    discardReason: book.discardReason || '',
    format: getBookFormats(book)[0],
    formats: getBookFormats(book),
    coverUrl: book.coverUrl || '',
    startDate: book.startDate || '',
    endDate: completedValues.endDate ?? (book.endDate || ''),
    rating: book.rating || 0,
    synopsis: book.synopsis || '',
    notes: book.notes || '',
    seriesEnabled: hasSeries,
    seriesName: book.series?.name || '',
    seriesVolumeNumber: book.series?.volumeNumber || null,
    loanEnabled: Boolean(book.loan),
    loanBorrower: book.loan?.borrower || '',
    loanLentDate: book.loan?.lentDate || '',
    loanNotes: book.loan?.notes || '',
  });
}

export interface BuildBookPayloadOptions {
  genres: readonly string[];
  shelves: readonly string[];
  translators: readonly string[];
  fallbackLentDate: string;
  existingSeriesId?: string;
}

/**
 * Builds the normalized Book payload fields from the reactive BookFormGroup and chip lists.
 */
export function buildBookPayloadFromForm(
  form: BookFormGroup,
  options: BuildBookPayloadOptions
): Omit<Book, 'id' | 'createdAt' | 'updatedAt' | 'ebook' | 'readHistory' | 'seriesInfo'> {
  const val = form.getRawValue();
  const series = buildBookSeriesPayload({
    enabled: val.seriesEnabled,
    name: val.seriesName,
    volumeNumber: val.seriesVolumeNumber,
    existingSeriesId: options.existingSeriesId,
  });
  const normalizedRating = normalizeBookRating(val.rating);
  const normalizedGenres = normalizeGenreList(options.genres);
  const normalizedShelves = normalizeShelfList(options.shelves);
  const normalizedTranslators = normalizeTranslatorList(options.translators);
  const loan = buildBookLoanFromForm(form, options.fallbackLentDate);
  const { format: primaryFormat, formats: normalizedFormats } = extractFormFormats(
    val.formats,
    val.format
  );

  const rawPrice = val.purchasePrice;
  const hasPrice =
    rawPrice !== null &&
    rawPrice !== undefined &&
    String(rawPrice).trim() !== '' &&
    Number.isFinite(Number(rawPrice)) &&
    Number(rawPrice) >= 0;
  const purchasePrice = hasPrice ? Math.round(Number(rawPrice) * 100) / 100 : undefined;
  const rawCurrency = val.purchaseCurrency?.trim().toUpperCase() || '';
  const purchaseCurrency =
    hasPrice && PURCHASE_CURRENCY_INPUT_REGEX.test(rawCurrency) ? rawCurrency : undefined;
  const purchaseDate = val.purchaseDate?.trim() || undefined;

  const literaryCategory: LiteraryCategory | undefined =
    val.literaryCategory === 'fiction' || val.literaryCategory === 'non-fiction'
      ? val.literaryCategory
      : undefined;

  const ownershipStatus: BookOwnershipStatus | undefined = BOOK_OWNERSHIP_STATUS_VALUES.includes(
    val.ownershipStatus as BookOwnershipStatus
  )
    ? (val.ownershipStatus as BookOwnershipStatus)
    : undefined;

  return {
    title: val.title!.trim(),
    author: val.author!.trim(),
    isbn: val.isbn?.trim() || undefined,
    asin: val.asin?.trim() || undefined,
    language: val.language?.trim() || undefined,
    translators: normalizedTranslators.length > 0 ? normalizedTranslators : undefined,
    publisher: val.publisher?.trim() || undefined,
    publicationYear: val.publicationYear ? Number(val.publicationYear) : undefined,
    literaryCategory,
    ownershipStatus,
    purchasePrice,
    purchaseCurrency,
    purchaseDate,
    totalPages: Number(val.totalPages) || 0,
    currentPage: Number(val.currentPage) || 0,
    totalCharacters: val.totalCharacters ? Number(val.totalCharacters) : undefined,
    totalChapters: val.totalChapters ? Number(val.totalChapters) : undefined,
    currentChapter: val.currentChapter ? Number(val.currentChapter) : undefined,
    status: val.status as BookStatus,
    discardReason: val.status === 'discarded' ? val.discardReason?.trim() || undefined : undefined,
    format: primaryFormat,
    formats: normalizedFormats,
    series,
    genre: normalizedGenres.length > 0 ? normalizedGenres : undefined,
    shelves: normalizedShelves.length > 0 ? normalizedShelves : undefined,
    loan,
    coverUrl: val.coverUrl?.trim() || undefined,
    rating: normalizedRating,
    startDate: val.startDate || undefined,
    endDate: val.endDate || undefined,
    synopsis: val.synopsis?.trim() || undefined,
    notes: val.notes?.trim() || undefined,
  };
}

export function normalizeBookRating(rawRating: unknown): number | undefined {
  if (typeof rawRating !== 'number' || !Number.isFinite(rawRating)) {
    return undefined;
  }

  return Math.min(BOOK_RATING_MAX, Math.max(BOOK_RATING_MIN, rawRating));
}

export function buildBookSeriesPayload(params: {
  enabled: boolean | null | undefined;
  name: string | null | undefined;
  volumeNumber: number | null | undefined;
  existingSeriesId?: string;
}): BookSeries | undefined {
  const trimmedName = params.name?.trim();
  if (!params.enabled || !trimmedName) {
    return undefined;
  }

  return {
    id: params.existingSeriesId || crypto.randomUUID(),
    name: trimmedName,
    volumeNumber: params.volumeNumber ? Number(params.volumeNumber) : undefined,
  };
}

export function buildBookLoanFromForm(
  form: BookFormGroup,
  fallbackLentDate: string
): BookLoanInfo | undefined {
  const raw = form.getRawValue();
  if (!raw.loanEnabled) {
    return undefined;
  }
  const borrower = raw.loanBorrower?.trim();
  if (!borrower) {
    return undefined;
  }
  const lentDate = raw.loanLentDate?.trim() || fallbackLentDate;
  const notes = raw.loanNotes?.trim();
  return {
    borrower: borrower.slice(0, 120),
    lentDate,
    ...(notes ? { notes: notes.slice(0, 1000) } : {}),
  };
}
