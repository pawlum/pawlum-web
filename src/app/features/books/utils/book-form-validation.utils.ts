import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { DefaultBookFormat } from '../../../core/models/app-preferences.model';
import {
  BOOK_RATING_MAX,
  BOOK_RATING_MIN,
  BookOwnershipStatus,
  BookStatus,
  LiteraryCategory,
} from '@domain/books/models/book.model';
import {
  MIN_HISTORICAL_PUBLICATION_YEAR,
  extractYearFromIsoPrefix,
  getMaxAllowedYear,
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
