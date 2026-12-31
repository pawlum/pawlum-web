import { compareLexicographic, getLocaleCollator } from '../../../core/utils/date-formatter';
import {
  BookPublicationRecord,
  PublicationEraKey,
  PublicationErasSummary,
} from '../models/analytics.model';
import { classifyPublicationEra, PUBLICATION_ERA_ORDER } from './analytics-metrics.utils';
import { HybridDataset } from './analytics-period.utils';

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
