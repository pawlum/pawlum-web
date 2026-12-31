import { resolveGenreEntry } from '@domain/books/utils/genre-taxonomy.utils';
import { getLocaleCollator } from '../../../core/utils/date-formatter';
import { normalizeBookRating } from '../../books/utils/book-form.utils';
import { AuthorRankItem, GenreStatItem } from '../models/analytics.model';
import { HybridDataset } from './analytics-period.utils';

export function computeGenreDistribution(
  dataset: HybridDataset,
  locale: 'es' | 'en' = 'es'
): GenreStatItem[] {
  const { periodBooks, pagesByBookInPeriod } = dataset;
  const totalBooks = periodBooks.length;
  const map = new Map<
    string,
    {
      genre: string;
      booksCount: number;
      pagesRead: number;
      ratingSum: number;
      ratedBooksCount: number;
    }
  >();

  for (const book of periodBooks) {
    const genres = book.genre ?? [];
    if (genres.length === 0) continue;
    const seenForBook = new Set<string>();
    const bookPages = pagesByBookInPeriod.get(book.id) ?? 0;
    const rating = normalizeBookRating(book.rating);

    for (const rawGenre of genres) {
      const entry = resolveGenreEntry(rawGenre, locale);
      if (!entry.rootLabel) continue;
      const key = entry.rootId ? `root:${entry.rootId}` : `raw:${entry.normalizedRawKey}`;
      if (seenForBook.has(key)) continue;
      seenForBook.add(key);

      const existing = map.get(key);
      if (existing) {
        existing.booksCount += 1;
        existing.pagesRead += bookPages;
        if (rating !== undefined && rating > 0) {
          existing.ratingSum += rating;
          existing.ratedBooksCount += 1;
        }
      } else {
        map.set(key, {
          genre: entry.rootLabel,
          booksCount: 1,
          pagesRead: bookPages,
          ratingSum: rating !== undefined && rating > 0 ? rating : 0,
          ratedBooksCount: rating !== undefined && rating > 0 ? 1 : 0,
        });
      }
    }
  }

  return Array.from(map.values())
    .map((item) => ({
      genre: item.genre,
      booksCount: item.booksCount,
      pagesRead: item.pagesRead,
      percentage: totalBooks > 0 ? Math.round((item.booksCount / totalBooks) * 100) : 0,
      averageRating:
        item.ratedBooksCount > 0
          ? Math.round((item.ratingSum / item.ratedBooksCount) * 10) / 10
          : 0,
      ratedBooksCount: item.ratedBooksCount,
    }))
    .sort(
      (a, b) =>
        b.booksCount - a.booksCount ||
        b.pagesRead - a.pagesRead ||
        getLocaleCollator().compare(a.genre, b.genre)
    );
}

export function computeAuthorRankings(dataset: HybridDataset): AuthorRankItem[] {
  const { periodBooks, pagesByBookInPeriod } = dataset;
  const authorsMap = new Map<
    string,
    {
      author: string;
      booksCount: number;
      completedBooksCount: number;
      pagesRead: number;
      ratingSum: number;
      ratedBooksCount: number;
    }
  >();

  for (const book of periodBooks) {
    const authorName = book.author.trim();
    if (!authorName) continue;
    const existing = authorsMap.get(authorName);
    const bookPages = pagesByBookInPeriod.get(book.id) ?? 0;
    const rating = normalizeBookRating(book.rating);
    const isRated = rating !== undefined && rating > 0;
    const isCompleted = book.status === 'completed' ? 1 : 0;

    if (existing) {
      existing.booksCount += 1;
      existing.completedBooksCount += isCompleted;
      existing.pagesRead += bookPages;
      if (isRated) {
        existing.ratingSum += rating;
        existing.ratedBooksCount += 1;
      }
    } else {
      authorsMap.set(authorName, {
        author: authorName,
        booksCount: 1,
        completedBooksCount: isCompleted,
        pagesRead: bookPages,
        ratingSum: isRated ? rating : 0,
        ratedBooksCount: isRated ? 1 : 0,
      });
    }
  }

  return Array.from(authorsMap.values())
    .map((item) => ({
      author: item.author,
      booksCount: item.booksCount,
      completedBooksCount: item.completedBooksCount,
      pagesRead: item.pagesRead,
      averageRating:
        item.ratedBooksCount > 0
          ? Math.round((item.ratingSum / item.ratedBooksCount) * 10) / 10
          : 0,
      ratedBooksCount: item.ratedBooksCount,
    }))
    .sort(
      (a, b) =>
        b.booksCount - a.booksCount ||
        b.pagesRead - a.pagesRead ||
        getLocaleCollator().compare(a.author, b.author)
    );
}
