import { TranslationDictionary } from '../../../core/i18n/i18n.types';
import { Book, BookFormat } from '@domain/books/models/book.model';
import {
  canonicalizeBookFormat,
  deduplicateBookFormats,
  getBookFormats,
  normalizeBookFormat,
} from '@domain/books/utils/book-format.utils';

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
