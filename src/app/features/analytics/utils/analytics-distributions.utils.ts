import { compareLexicographic, getLocaleCollator } from '../../../core/utils/date-formatter';
import { BookStatus } from '@domain/books/models/book.model';
import { resolveGenreEntry } from '@domain/books/utils/genre-taxonomy.utils';
import { normalizeBookRating } from '../../books/utils/book-form.utils';
import {
  AnalyticsFormatKey,
  AuthorRankItem,
  BookDurationRecord,
  BookPublicationRecord,
  FormatDistributionItem,
  GenreStatItem,
  LengthAndLongevitySummary,
  LengthBucketKey,
  PublicationEraKey,
  PublicationErasSummary,
  RatingDistributionSummary,
  StatusDistributionSummary,
} from '../models/analytics.model';
import {
  classifyCriticProfile,
  classifyLengthBucket,
  classifyPublicationEra,
  computeMedian,
  computeStandardDeviation,
  LENGTH_BUCKET_ORDER,
  PUBLICATION_ERA_ORDER,
} from './analytics-metrics.utils';
import {
  extractIsoDate,
  HybridDataset,
  mapAnalyticsFormatKeys,
  MS_PER_DAY,
} from './analytics-period.utils';

const FORMAT_KEYS: readonly AnalyticsFormatKey[] = ['physical', 'ebook', 'audiobook'];
const STATUS_ORDER: readonly BookStatus[] = ['completed', 'reading', 'pending', 'abandoned'];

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

export function computeFormatDistribution(dataset: HybridDataset): FormatDistributionItem[] {
  const { periodBooks, pagesByBookInPeriod } = dataset;
  const totalBooks = periodBooks.length;
  const totals = new Map<AnalyticsFormatKey, { count: number; pages: number }>();
  for (const key of FORMAT_KEYS) totals.set(key, { count: 0, pages: 0 });

  for (const book of periodBooks) {
    const bookPages = pagesByBookInPeriod.get(book.id) ?? 0;
    for (const formatKey of mapAnalyticsFormatKeys(book)) {
      const bucket = totals.get(formatKey)!;
      bucket.count += 1;
      bucket.pages += bookPages;
    }
  }

  return FORMAT_KEYS.map((formatKey) => {
    const data = totals.get(formatKey)!;
    return {
      formatKey,
      count: data.count,
      percentage: totalBooks > 0 ? Math.round((data.count / totalBooks) * 100) : 0,
      pages: data.pages,
    };
  });
}

export function computeStatusDistribution(dataset: HybridDataset): StatusDistributionSummary {
  const { periodBooks } = dataset;
  const totalBooks = periodBooks.length;
  const counts = new Map<BookStatus, number>();
  for (const status of STATUS_ORDER) counts.set(status, 0);
  for (const book of periodBooks) counts.set(book.status, (counts.get(book.status) ?? 0) + 1);

  const items = STATUS_ORDER.map((status) => {
    const count = counts.get(status) ?? 0;
    return {
      status,
      count,
      percentage: totalBooks > 0 ? Math.round((count / totalBooks) * 100) : 0,
    };
  });

  const completed = counts.get('completed') ?? 0;
  const abandoned = counts.get('abandoned') ?? 0;
  const decided = completed + abandoned;
  const completionRatePercent = decided > 0 ? Math.round((completed / decided) * 100) : 0;

  return {
    items,
    completionRatePercent,
    abandonmentRatePercent: decided > 0 ? 100 - completionRatePercent : 0,
  };
}

export function computeRatingDistribution(dataset: HybridDataset): RatingDistributionSummary {
  const { periodBooks } = dataset;
  const ratings: number[] = [];
  let ratingSum = 0;
  let count9To10 = 0;
  let count7To85 = 0;
  let count5To65 = 0;
  let countBelow5 = 0;

  for (const book of periodBooks) {
    const normalized = normalizeBookRating(book.rating);
    if (normalized !== undefined && normalized > 0) {
      ratings.push(normalized);
      ratingSum += normalized;
      if (normalized >= 9) count9To10 += 1;
      else if (normalized >= 7) count7To85 += 1;
      else if (normalized >= 5) count5To65 += 1;
      else countBelow5 += 1;
    }
  }

  const ratedBooksCount = ratings.length;
  const averageRating =
    ratedBooksCount > 0 ? Math.round((ratingSum / ratedBooksCount) * 10) / 10 : 0;
  const toBucket = (label: string, min: number, max: number, count: number) => ({
    label,
    min,
    max,
    count,
    percentage: ratedBooksCount > 0 ? Math.round((count / ratedBooksCount) * 100) : 0,
  });

  return {
    averageRating,
    medianRating: computeMedian(ratings),
    standardDeviation: computeStandardDeviation(
      ratings,
      ratedBooksCount > 0 ? ratingSum / ratedBooksCount : 0
    ),
    criticProfile: classifyCriticProfile(averageRating, ratedBooksCount),
    ratedBooksCount,
    buckets: [
      toBucket('9–10', 9, 10, count9To10),
      toBucket('7–8.5', 7, 8.5, count7To85),
      toBucket('5–6.5', 5, 6.5, count5To65),
      toBucket('< 5', 0, 4.5, countBelow5),
    ],
  };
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

export function computeLengthAndLongevity(dataset: HybridDataset): LengthAndLongevitySummary {
  const { periodBooks, completedBooksInPeriod } = dataset;
  const bucketMap = new Map<
    LengthBucketKey,
    { count: number; ratingSum: number; ratedBooksCount: number }
  >();
  for (const key of LENGTH_BUCKET_ORDER) {
    bucketMap.set(key, { count: 0, ratingSum: 0, ratedBooksCount: 0 });
  }

  let validLengthCount = 0;
  for (const book of periodBooks) {
    const key = classifyLengthBucket(book.totalPages);
    if (!key) continue;
    validLengthCount += 1;
    const bucket = bucketMap.get(key)!;
    bucket.count += 1;
    const rating = normalizeBookRating(book.rating);
    if (rating !== undefined && rating > 0) {
      bucket.ratingSum += rating;
      bucket.ratedBooksCount += 1;
    }
  }

  const lengthBuckets = LENGTH_BUCKET_ORDER.map((key) => {
    const data = bucketMap.get(key)!;
    return {
      key,
      count: data.count,
      percentage: validLengthCount > 0 ? Math.round((data.count / validLengthCount) * 100) : 0,
      averageRating:
        data.ratedBooksCount > 0
          ? Math.round((data.ratingSum / data.ratedBooksCount) * 10) / 10
          : 0,
      ratedBooksCount: data.ratedBooksCount,
    };
  });

  const durations: BookDurationRecord[] = [];
  for (const { book } of completedBooksInPeriod) {
    const startIso = extractIsoDate(book.startDate);
    const endIso = extractIsoDate(book.endDate);
    if (!startIso || !endIso) continue;
    const startMs = new Date(`${startIso}T00:00:00`).getTime();
    const endMs = new Date(`${endIso}T00:00:00`).getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs) {
      durations.push({
        bookId: book.id,
        title: book.title,
        author: book.author,
        days: Math.max(1, Math.round((endMs - startMs) / MS_PER_DAY)),
        coverUrl: book.coverUrl,
      });
    }
  }

  const dayValues = durations.map((d) => d.days);
  const sampleSize = durations.length;
  const collator = getLocaleCollator();
  let fastestBook: BookDurationRecord | null = null;
  let slowestBook: BookDurationRecord | null = null;
  for (const record of durations) {
    if (
      !fastestBook ||
      record.days < fastestBook.days ||
      (record.days === fastestBook.days && collator.compare(record.title, fastestBook.title) < 0)
    ) {
      fastestBook = record;
    }
    if (
      !slowestBook ||
      record.days > slowestBook.days ||
      (record.days === slowestBook.days && collator.compare(record.title, slowestBook.title) < 0)
    ) {
      slowestBook = record;
    }
  }

  return {
    lengthBuckets,
    longevity: {
      averageDays:
        sampleSize > 0
          ? Math.round((dayValues.reduce((sum, d) => sum + d, 0) / sampleSize) * 10) / 10
          : null,
      medianDays: sampleSize > 0 ? computeMedian(dayValues) : null,
      fastestBook,
      slowestBook,
      sampleSize,
    },
  };
}

export function computePublicationEras(
  dataset: HybridDataset,
  refDate: Date
): PublicationErasSummary {
  const { periodBooks } = dataset;
  const maxAllowedYear = refDate.getFullYear() + 2;
  const eraCounts = new Map<PublicationEraKey, number>();
  for (const era of PUBLICATION_ERA_ORDER) eraCounts.set(era, 0);

  const collator = getLocaleCollator();
  let sampleSize = 0;
  let yearSum = 0;
  let oldestYear = Infinity;
  let oldestRecords: BookPublicationRecord[] = [];
  let newestYear = -Infinity;
  let newestRecords: BookPublicationRecord[] = [];

  for (const book of periodBooks) {
    const year = book.publicationYear;
    if (year === undefined || !Number.isFinite(year) || year <= 0 || year > maxAllowedYear)
      continue;
    sampleSize += 1;
    yearSum += year;
    const era = classifyPublicationEra(year);
    eraCounts.set(era, (eraCounts.get(era) ?? 0) + 1);

    const record: BookPublicationRecord = {
      bookId: book.id,
      title: book.title,
      author: book.author,
      publicationYear: year,
      coverUrl: book.coverUrl,
      tiedCount: 1,
      tiedBookIds: [book.id],
    };
    if (year < oldestYear) {
      oldestYear = year;
      oldestRecords = [record];
    } else if (year === oldestYear) {
      oldestRecords.push(record);
    }
    if (year > newestYear) {
      newestYear = year;
      newestRecords = [record];
    } else if (year === newestYear) {
      newestRecords.push(record);
    }
  }

  oldestRecords.sort(
    (a, b) => collator.compare(a.title, b.title) || compareLexicographic(a.bookId, b.bookId)
  );
  newestRecords.sort(
    (a, b) => collator.compare(a.title, b.title) || compareLexicographic(a.bookId, b.bookId)
  );

  const oldestBook: BookPublicationRecord | null =
    oldestRecords.length > 0
      ? {
          ...oldestRecords[0],
          tiedCount: oldestRecords.length,
          tiedBookIds: oldestRecords.map((r) => r.bookId),
        }
      : null;

  const newestBook: BookPublicationRecord | null =
    newestRecords.length > 0
      ? {
          ...newestRecords[0],
          tiedCount: newestRecords.length,
          tiedBookIds: newestRecords.map((r) => r.bookId),
        }
      : null;

  return {
    eras: PUBLICATION_ERA_ORDER.map((era) => {
      const count = eraCounts.get(era) ?? 0;
      return {
        era,
        count,
        percentage: sampleSize > 0 ? Math.round((count / sampleSize) * 100) : 0,
      };
    }),
    oldestBook,
    newestBook,
    averagePublicationYear: sampleSize > 0 ? Math.round(yearSum / sampleSize) : null,
    sampleSize,
  };
}
