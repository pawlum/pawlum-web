import { BookStatus } from '@domain/books/models/book.model';
import { ExistingSeriesOption } from '@domain/series/services/series.service';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import { normalizeGenreList } from '@domain/books/utils/tag-normalization.utils';
import { BookMetadataApplyMode, BookMetadataCandidate } from '../models/book-metadata.model';
import { BookFormGroup } from './book-form-validation.utils';
import { requiresManualAntiqueYearConfirmation } from './temporal-bounds.utils';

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
