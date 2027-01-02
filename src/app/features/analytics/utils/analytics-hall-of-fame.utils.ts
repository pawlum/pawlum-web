import { Book } from '@domain/books/models/book.model';
import { getLocaleCollator } from '../../../core/utils/date-formatter';
import { normalizeBookRating } from '../../books/utils/book-form.utils';
import { TopBookRankItem } from '../models/analytics.model';
import { HybridDataset } from './analytics-period.utils';

function toTopBookRankItem(book: Book): TopBookRankItem {
  const normalizedRating = normalizeBookRating(book.rating);
  return {
    bookId: book.id,
    title: book.title,
    author: book.author,
    coverUrl: book.coverUrl,
    status: book.status,
    totalPages: book.totalPages,
    rating: normalizedRating !== undefined && normalizedRating > 0 ? normalizedRating : null,
  };
}

export function computeTopLongestBooks(dataset: HybridDataset): TopBookRankItem[] {
  const items: TopBookRankItem[] = [];
  for (const book of dataset.periodBooks) {
    if (book.totalPages > 0) {
      items.push(toTopBookRankItem(book));
    }
  }
  const collator = getLocaleCollator();
  return items.sort(
    (a, b) =>
      b.totalPages - a.totalPages ||
      (b.rating ?? 0) - (a.rating ?? 0) ||
      collator.compare(a.title, b.title)
  );
}

export function computeTopRatedBooks(dataset: HybridDataset): TopBookRankItem[] {
  const items: TopBookRankItem[] = [];
  for (const book of dataset.periodBooks) {
    const item = toTopBookRankItem(book);
    if (item.rating !== null && item.rating > 0) {
      items.push(item);
    }
  }
  const collator = getLocaleCollator();
  return items.sort(
    (a, b) =>
      (b.rating ?? 0) - (a.rating ?? 0) ||
      b.totalPages - a.totalPages ||
      collator.compare(a.title, b.title)
  );
}
