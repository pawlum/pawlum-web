import { BooksService } from '@domain/books/services/books.service';
import { Book } from '@domain/books/models/book.model';
import { normalizeGenreList } from '@domain/books/utils/tag-normalization.utils';
import { applyEbookMetadataMergePlan } from './ebook-metadata-merge.utils';

type EbookMetadataMerge = ReturnType<typeof applyEbookMetadataMergePlan>;

/** Maps merged eBook metadata to the shared form without changing its personal fields. */
export function ebookMetadataFormPatch(
  merged: EbookMetadataMerge,
  currentBook?: Pick<Book, 'title' | 'author'>
): {
  formPatch: Record<string, unknown>;
  genres?: string[];
  approvedYear?: number;
} {
  const formPatch: Record<string, unknown> = {};
  if (merged.title !== undefined && merged.title !== currentBook?.title)
    formPatch['title'] = merged.title;
  if (merged.author !== undefined && merged.author !== currentBook?.author)
    formPatch['author'] = merged.author;
  if (merged.isbn !== undefined) formPatch['isbn'] = merged.isbn;
  if (merged.publisher !== undefined) formPatch['publisher'] = merged.publisher;
  if (merged.publicationYear !== undefined)
    formPatch['publicationYear'] = String(merged.publicationYear);
  if (merged.totalPages !== undefined) formPatch['totalPages'] = String(merged.totalPages);
  if (merged.coverUrl !== undefined) formPatch['coverUrl'] = merged.coverUrl;
  if (merged.synopsis !== undefined) formPatch['synopsis'] = merged.synopsis;
  if (merged.notes !== undefined) formPatch['notes'] = merged.notes;
  if (merged.series) {
    formPatch['seriesEnabled'] = true;
    formPatch['seriesName'] = merged.series.name;
    if (merged.series.volumeNumber !== undefined)
      formPatch['seriesVolumeNumber'] = String(merged.series.volumeNumber);
  }
  return {
    formPatch,
    genres: merged.genre !== undefined ? normalizeGenreList(merged.genre) : undefined,
    approvedYear: merged.publicationYear,
  };
}

/** Maps create-modal prefill values without overwriting omitted fields. */
export function buildCreatePrefillPatch(
  prefill: NonNullable<ReturnType<BooksService['createModalPrefill']>>
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (prefill.title !== undefined) patch['title'] = prefill.title;
  if (prefill.author !== undefined) patch['author'] = prefill.author;
  if (prefill.isbn !== undefined) patch['isbn'] = prefill.isbn;
  if (prefill.publisher !== undefined) patch['publisher'] = prefill.publisher;
  if (prefill.publicationYear !== undefined) patch['publicationYear'] = prefill.publicationYear;
  if (prefill.totalPages !== undefined && prefill.totalPages > 0)
    patch['totalPages'] = String(prefill.totalPages);
  if (prefill.synopsis !== undefined) patch['synopsis'] = prefill.synopsis;
  if (prefill.coverUrl !== undefined) patch['coverUrl'] = prefill.coverUrl;
  if (prefill.status !== undefined) patch['status'] = prefill.status;
  return patch;
}
