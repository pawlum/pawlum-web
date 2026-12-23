import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { TranslationDictionary } from '../../../core/i18n/i18n.types';
import { DefaultBookFormat } from '../../../core/models/app-preferences.model';
import { ExistingSeriesOption } from '@domain/series/services/series.service';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import { BookMetadataApplyMode, BookMetadataCandidate } from '../models/book-metadata.model';
import {
  BOOK_RATING_MAX,
  BOOK_RATING_MIN,
  Book,
  BookFormat,
  BookLoanInfo,
  BookOwnershipStatus,
  BookSeries,
  BookStatus,
  LiteraryCategory,
} from '@domain/books/models/book.model';
import {
  canonicalizeBookFormat,
  deduplicateBookFormats,
  getBookFormats,
  normalizeBookFormat,
} from '@domain/books/utils/book-format.utils';
import {
  normalizeGenreKey,
  normalizeGenreList,
  normalizeShelfList,
} from '@domain/books/utils/tag-normalization.utils';
import {
  MIN_HISTORICAL_PUBLICATION_YEAR,
  extractYearFromIsoPrefix,
  getMaxAllowedYear,
  requiresManualAntiqueYearConfirmation,
} from './temporal-bounds.utils';

export const BOOK_OWNERSHIP_STATUS_VALUES: readonly BookOwnershipStatus[] = [
  'owned',
  'borrowed',
  'wishlist',
  'unowned',
];

export const BOOK_LITERARY_CATEGORY_VALUES: readonly LiteraryCategory[] = [
  'fiction',
  'non-fiction',
];

export const MAX_BOOK_TRANSLATORS_COUNT = 15;
export const MAX_BOOK_TRANSLATOR_LENGTH = 120;
const PURCHASE_CURRENCY_INPUT_REGEX = /^[A-Za-z]{3}$/;

export interface BookFormControls {
  title: FormControl<string | null>;
  author: FormControl<string | null>;
  isbn: FormControl<string | null>;
  asin: FormControl<string | null>;
  language: FormControl<string | null>;
  publisher: FormControl<string | null>;
  publicationYear: FormControl<number | null>;
  literaryCategory: FormControl<LiteraryCategory | '' | null>;
  ownershipStatus: FormControl<BookOwnershipStatus | '' | null>;
  purchasePrice: FormControl<number | null>;
  purchaseCurrency: FormControl<string | null>;
  purchaseDate: FormControl<string | null>;
  totalPages: FormControl<number | null>;
  currentPage: FormControl<number | null>;
  totalCharacters: FormControl<number | null>;
  totalChapters: FormControl<number | null>;
  currentChapter: FormControl<number | null>;
  format: FormControl<string | null>;
  formats: FormControl<string[] | null>;
  status: FormControl<BookStatus | null>;
  discardReason: FormControl<string | null>;
  coverUrl: FormControl<string | null>;
  startDate: FormControl<string | null>;
  endDate: FormControl<string | null>;
  rating: FormControl<number | null>;
  synopsis: FormControl<string | null>;
  notes: FormControl<string | null>;
  seriesEnabled: FormControl<boolean | null>;
  seriesName: FormControl<string | null>;
  seriesVolumeNumber: FormControl<number | null>;
  loanEnabled: FormControl<boolean | null>;
  loanBorrower: FormControl<string | null>;
  loanLentDate: FormControl<string | null>;
  loanNotes: FormControl<string | null>;
}

export type BookFormGroup = FormGroup<BookFormControls>;

export interface CreateBookFormGroupOptions {
  defaultFormat?: string;
  defaultStatus?: BookStatus;
  defaultPurchaseCurrency?: string;
  initialTotalPages?: number | null;
  requireCurrentPage?: boolean;
  maxAllowedYear?: number;
}

export function mapDefaultBookFormat(format: DefaultBookFormat): string {
  const map: Record<DefaultBookFormat, string> = {
    physical: 'Físico',
    ebook: 'Ebook',
    audiobook: 'Audiolibro',
  };
  return map[format];
}

/**
 * Creates the shared reactive BookFormGroup with all controls, field validators,
 * and cross-field temporal/page bounds validators used by create & edit modals.
 */
export function createBookFormGroup(
  fb: FormBuilder,
  options: CreateBookFormGroupOptions = {}
): BookFormGroup {
  const maxAllowedYear = options.maxAllowedYear ?? getMaxAllowedYear();
  const currentPageValidators = options.requireCurrentPage
    ? [Validators.required, Validators.min(0)]
    : [Validators.min(0)];
  const defaultCurrency = (options.defaultPurchaseCurrency ?? 'EUR').trim().toUpperCase() || 'EUR';

  const form = fb.group({
    title: ['', [Validators.required, Validators.minLength(1)]],
    author: ['', [Validators.required, Validators.minLength(1)]],
    isbn: [''],
    asin: ['', [Validators.maxLength(20)]],
    language: ['', [Validators.maxLength(32)]],
    publisher: [''],
    publicationYear: [
      null as number | null,
      [Validators.min(MIN_HISTORICAL_PUBLICATION_YEAR), Validators.max(maxAllowedYear)],
    ],
    literaryCategory: ['' as LiteraryCategory | ''],
    ownershipStatus: ['' as BookOwnershipStatus | ''],
    purchasePrice: [null as number | null, [Validators.min(0), Validators.max(1_000_000)]],
    purchaseCurrency: [defaultCurrency, [Validators.pattern(PURCHASE_CURRENCY_INPUT_REGEX)]],
    purchaseDate: [''],
    totalPages: [
      options.initialTotalPages !== undefined ? options.initialTotalPages : null,
      [Validators.required, Validators.min(1)],
    ],
    currentPage: [0, currentPageValidators],
    totalCharacters: [0, [Validators.min(0)]],
    totalChapters: [0, [Validators.min(0)]],
    currentChapter: [0, [Validators.min(0)]],
    format: [options.defaultFormat ?? 'Físico'],
    formats: [[options.defaultFormat ?? 'Físico']],
    status: [options.defaultStatus ?? ('pending' as BookStatus), [Validators.required]],
    discardReason: ['', [Validators.maxLength(300)]],
    coverUrl: [''],
    startDate: [''],
    endDate: [''],
    rating: [0, [Validators.min(BOOK_RATING_MIN), Validators.max(BOOK_RATING_MAX)]],
    synopsis: [''],
    notes: [''],
    seriesEnabled: [false],
    seriesName: [''],
    seriesVolumeNumber: [null as number | null],
    loanEnabled: [false],
    loanBorrower: ['', [Validators.maxLength(120)]],
    loanLentDate: [''],
    loanNotes: ['', [Validators.maxLength(1000)]],
  });

  form.addValidators((control) => {
    const total = Number(control.get('totalPages')?.value) || 0;
    const current = Number(control.get('currentPage')?.value) || 0;
    const startYear = extractYearFromIsoPrefix(control.get('startDate')?.value);
    const endYear = extractYearFromIsoPrefix(control.get('endDate')?.value);
    const purchaseYear = extractYearFromIsoPrefix(control.get('purchaseDate')?.value);
    const errors: Record<string, boolean> = {};
    if (total > 0 && current > total) {
      errors['currentPageExceedsTotal'] = true;
    }
    if (startYear !== null && startYear > maxAllowedYear) {
      errors['startDateExceedsMaxYear'] = true;
    }
    if (endYear !== null && endYear > maxAllowedYear) {
      errors['endDateExceedsMaxYear'] = true;
    }
    if (purchaseYear !== null && purchaseYear > maxAllowedYear) {
      errors['purchaseDateExceedsMaxYear'] = true;
    }
    return Object.keys(errors).length > 0 ? errors : null;
  });

  return form;
}

/**
 * Normalizes a list of translator names: trims whitespace, collapses internal spaces,
 * deduplicates case/diacritic-insensitively, and enforces BookSchema bounds.
 */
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

export function applyStatusAutofillToForm(
  form: BookFormGroup,
  status: BookStatus | null,
  includeStatusControl = false
): void {
  const totalPages = Number(form.get('totalPages')?.value) || 0;
  const currentPage = Number(form.get('currentPage')?.value) || 0;
  const totalChapters = Number(form.get('totalChapters')?.value) || 0;
  const currentChapter = Number(form.get('currentChapter')?.value) || 0;
  const nextValues = getCompletedAutofillValues({
    status,
    totalPages,
    currentPage,
    totalChapters,
    currentChapter,
    endDate: form.get('endDate')?.value || '',
  });

  const clearDiscardReasonPatch = status !== 'discarded' ? { discardReason: '' } : {};

  form.patchValue(
    includeStatusControl && status
      ? { ...nextValues, ...clearDiscardReasonPatch, status }
      : { ...nextValues, ...clearDiscardReasonPatch }
  );
}

export function applySeriesInputToForm(
  form: BookFormGroup,
  rawName: string,
  options: readonly ExistingSeriesOption[]
): void {
  const key = normalizeSeriesKey(rawName);
  if (!key) {
    return;
  }

  const matched = options.find((opt) => opt.normalizedKey === key);
  const currentVolume = form.get('seriesVolumeNumber')?.value;
  if (matched && !currentVolume) {
    form.patchValue({ seriesVolumeNumber: matched.nextVolumeNumber });
  }
}

export function applySeriesOptionToForm(form: BookFormGroup, option: ExistingSeriesOption): void {
  const currentVolume = form.get('seriesVolumeNumber')?.value;
  form.patchValue({
    seriesName: option.name,
    seriesVolumeNumber: currentVolume || option.nextVolumeNumber,
  });
}

export function applyMetadataCandidateToForm(params: {
  form: BookFormGroup;
  currentGenres: string[];
  candidate: BookMetadataCandidate;
  applyMode: BookMetadataApplyMode;
}): { nextGenres?: string[]; approvedYear?: number } {
  const raw = params.form.getRawValue();
  const patch = buildMetadataFormPatch(
    {
      title: raw.title,
      author: raw.author,
      isbn: raw.isbn,
      publisher: raw.publisher,
      publicationYear: raw.publicationYear,
      totalPages: raw.totalPages,
      coverUrl: raw.coverUrl,
      seriesName: raw.seriesName,
      seriesOrder: raw.seriesVolumeNumber,
      genre: params.currentGenres,
      synopsis: raw.synopsis,
    },
    params.candidate,
    params.applyMode
  );

  const { seriesOrder, genre, ...formPatch } = patch;
  const nextGenres = genre !== undefined ? normalizeGenreList(genre) : undefined;
  const extendedPatch: Record<string, unknown> = { ...formPatch };
  if (patch.seriesName || seriesOrder !== undefined) {
    extendedPatch['seriesEnabled'] = true;
  }
  if (seriesOrder !== undefined) {
    extendedPatch['seriesVolumeNumber'] = seriesOrder;
  }

  params.form.patchValue(extendedPatch);
  for (const key of Object.keys(extendedPatch)) {
    const control = params.form.get(key);
    control?.markAsDirty();
    control?.markAsTouched();
  }

  return {
    nextGenres,
    approvedYear: patch.publicationYear != null ? Number(patch.publicationYear) : undefined,
  };
}

export function checkAntiqueYearForForm(form: BookFormGroup, providerApprovedYear: number | null) {
  const val = form.getRawValue();
  const pubYear = val.publicationYear ? Number(val.publicationYear) : null;
  return {
    startDate: val.startDate,
    endDate: val.endDate,
    ...requiresManualAntiqueYearConfirmation({
      publicationYear: pubYear,
      startDate: val.startDate || null,
      endDate: val.endDate || null,
      isFromExternalProvider: pubYear !== null && pubYear === providerApprovedYear,
    }),
  };
}

export const BOOK_STATUS_VALUES: readonly BookStatus[] = [
  'pending',
  'reading',
  'completed',
  'abandoned',
  'discarded',
];

export interface CompletedAutofillInput {
  status: BookStatus | null;
  totalPages: number;
  currentPage: number;
  totalChapters: number;
  currentChapter: number;
  endDate: string | null;
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Returns auto-completed page, chapter, and end date defaults when status transitions to 'completed'.
 */
export function getCompletedAutofillValues(
  values: CompletedAutofillInput
): Partial<{ currentPage: number; currentChapter: number; endDate: string }> {
  if (values.status !== 'completed') {
    return {};
  }

  return {
    currentPage: Math.max(values.currentPage, values.totalPages),
    currentChapter: Math.max(values.currentChapter, values.totalChapters),
    endDate: values.endDate || getTodayIsoDate(),
  };
}

export { canonicalizeBookFormat, normalizeBookFormat };

export function translateBookFormat(
  format: BookFormat | string | null | undefined,
  formats: TranslationDictionary['bookForm']['formats']
): string {
  const raw = typeof format === 'string' ? format.trim() : format?.name?.trim();
  if (!raw) {
    return '';
  }

  switch (canonicalizeBookFormat(raw)) {
    case 'Físico':
      return formats.physical;
    case 'Ebook':
      return formats.ebook;
    case 'Audiolibro':
      return formats.audiobook;
    default:
      return raw;
  }
}

export function translateBookFormats(
  book: Pick<Book, 'format' | 'formats'> | null | undefined,
  formats: TranslationDictionary['bookForm']['formats']
): string[] {
  return getBookFormats(book)
    .map((fmt) => translateBookFormat(fmt, formats))
    .filter((label) => label.length > 0);
}

export function formatBookFormatsLabel(
  book: Pick<Book, 'format' | 'formats'> | null | undefined,
  formats: TranslationDictionary['bookForm']['formats']
): string {
  return translateBookFormats(book, formats).join(' · ');
}

export function extractFormFormats(
  formatsValue: readonly string[] | null | undefined,
  fallbackFormat?: string | null
): { format: string; formats: string[] } {
  const deduped = deduplicateBookFormats(
    formatsValue && formatsValue.length > 0 ? formatsValue : [fallbackFormat ?? 'Físico']
  );
  const resolved = deduped.length > 0 ? deduped : ['Físico'];
  return {
    format: resolved[0],
    formats: resolved,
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

export interface MetadataFormValuesSnapshot {
  title?: string | null;
  author?: string | null;
  isbn?: string | null;
  publisher?: string | null;
  publicationYear?: number | null;
  totalPages?: number | null;
  coverUrl?: string | null;
  seriesName?: string | null;
  seriesOrder?: number | null;
  genre?: string[] | null;
  synopsis?: string | null;
}

export interface MetadataFormPatch {
  title?: string;
  author?: string;
  isbn?: string;
  publisher?: string;
  publicationYear?: number | null;
  totalPages?: number | null;
  coverUrl?: string;
  seriesName?: string;
  seriesOrder?: number | null;
  genre?: string[];
  synopsis?: string;
}

/**
 * Builds a partial form patch from a public metadata candidate while respecting
 * `fill-empty` vs `overwrite-public` mode and never touching personal tracking fields.
 */
export function buildMetadataFormPatch(
  currentFormValues: MetadataFormValuesSnapshot,
  candidate: BookMetadataCandidate,
  applyMode: BookMetadataApplyMode
): MetadataFormPatch {
  const patch: MetadataFormPatch = {};
  const overwrite = applyMode === 'overwrite-public';

  const shouldApplyText = (
    current: string | null | undefined,
    next: string | undefined
  ): string | undefined => {
    const trimmedNext = next?.trim();
    if (!trimmedNext) {
      return undefined;
    }
    if (overwrite || !current?.trim()) {
      return trimmedNext;
    }
    return undefined;
  };

  const title = shouldApplyText(currentFormValues.title, candidate.title);
  if (title !== undefined) patch.title = title;

  const author = shouldApplyText(currentFormValues.author, candidate.author);
  if (author !== undefined) patch.author = author;

  const isbn = shouldApplyText(currentFormValues.isbn, candidate.isbn);
  if (isbn !== undefined) patch.isbn = isbn;

  const publisher = shouldApplyText(currentFormValues.publisher, candidate.publisher);
  if (publisher !== undefined) patch.publisher = publisher;

  const coverUrl = shouldApplyText(currentFormValues.coverUrl, candidate.coverUrl);
  if (coverUrl !== undefined) patch.coverUrl = coverUrl;

  if (
    typeof candidate.publicationYear === 'number' &&
    candidate.publicationYear > 0 &&
    (overwrite || !currentFormValues.publicationYear)
  ) {
    patch.publicationYear = candidate.publicationYear;
  }

  if (
    typeof candidate.totalPages === 'number' &&
    candidate.totalPages > 0 &&
    (overwrite ||
      currentFormValues.totalPages === null ||
      currentFormValues.totalPages === undefined ||
      currentFormValues.totalPages === 0)
  ) {
    patch.totalPages = candidate.totalPages;
  }

  const seriesName = shouldApplyText(currentFormValues.seriesName, candidate.seriesName);
  if (seriesName !== undefined) patch.seriesName = seriesName;

  if (
    typeof candidate.seriesOrder === 'number' &&
    candidate.seriesOrder > 0 &&
    (overwrite || !currentFormValues.seriesOrder)
  ) {
    patch.seriesOrder = candidate.seriesOrder;
  }

  if (
    Array.isArray(candidate.genre) &&
    candidate.genre.length > 0 &&
    (overwrite || !currentFormValues.genre?.length)
  ) {
    patch.genre = [...candidate.genre];
  }

  const synopsis = shouldApplyText(currentFormValues.synopsis, candidate.synopsis);
  if (synopsis !== undefined) patch.synopsis = synopsis;

  return patch;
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
