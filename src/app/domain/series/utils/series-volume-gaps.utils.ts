import { Book, ReadingLog } from '@domain/books/models/book.model';
import { SagaAggregation, SeriesMetadata } from '@domain/series/models/series.model';
import {
  buildTimelineSlots,
  computeMissingVolumes,
  normalizeSeriesKey,
  resolveSagaBentoScale,
  sortSagaBooksChronologically,
} from '@domain/series/utils/series.utils';

export function buildSagaAggregations(
  books: readonly Book[],
  metadataList: readonly SeriesMetadata[],
  logsOrMinutes: readonly ReadingLog[] | ReadonlyMap<string, number>
): SagaAggregation[] {
  let minutesByBookId: ReadonlyMap<string, number>;
  if (logsOrMinutes instanceof Map) {
    minutesByBookId = logsOrMinutes;
  } else {
    const computedMinutes = new Map<string, number>();
    for (const log of logsOrMinutes as readonly ReadingLog[]) {
      if (log.timeSpentMinutes && log.timeSpentMinutes > 0) {
        computedMinutes.set(
          log.bookId,
          (computedMinutes.get(log.bookId) ?? 0) + log.timeSpentMinutes
        );
      }
    }
    minutesByBookId = computedMinutes;
  }

  const metadataByKey = new Map<string, SeriesMetadata>();
  const metadataById = new Map<string, SeriesMetadata>();
  for (const item of metadataList) {
    metadataByKey.set(item.normalizedKey, item);
    metadataById.set(item.id, item);
  }

  const groupedBooks = new Map<string, Book[]>();
  for (const book of books) {
    const rawName = book.series?.name?.trim();
    if (!rawName) continue;
    const key = normalizeSeriesKey(rawName);
    if (!key) continue;
    const group = groupedBooks.get(key);
    if (group) group.push(book);
    else groupedBooks.set(key, [book]);
  }

  const result: SagaAggregation[] = [];

  for (const [normalizedKey, groupBooks] of groupedBooks.entries()) {
    const sortedBooks = sortSagaBooksChronologically(groupBooks);
    const firstBookSeriesId = sortedBooks.find((b) => b.series?.id)?.series?.id;
    const attachedMetadata =
      metadataByKey.get(normalizedKey) ??
      (firstBookSeriesId ? metadataById.get(firstBookSeriesId) : undefined);

    const canonicalId = attachedMetadata?.id ?? firstBookSeriesId ?? normalizedKey;
    const canonicalName =
      attachedMetadata?.name ?? sortedBooks[0]?.series?.name?.trim() ?? normalizedKey;

    const authors: string[] = [];
    const seenAuthors = new Set<string>();
    for (const book of sortedBooks) {
      const author = book.author?.trim();
      if (author && !seenAuthors.has(author)) {
        seenAuthors.add(author);
        authors.push(author);
      }
    }

    const ownedVolumes: number[] = [];
    let completedCount = 0;
    let readingCount = 0;
    let pendingCount = 0;
    let abandonedCount = 0;
    let discardedCount = 0;
    let totalPages = 0;
    let readPages = 0;
    let ratingSum = 0;
    let ratedCount = 0;
    let totalReadingMinutes = 0;
    let lastActivityAt = attachedMetadata?.updatedAt ?? '';

    for (const book of sortedBooks) {
      const vol = book.series?.volumeNumber;
      if (typeof vol === 'number' && Number.isInteger(vol) && vol > 0) ownedVolumes.push(vol);
      if (book.status === 'completed') completedCount++;
      else if (book.status === 'reading') readingCount++;
      else if (book.status === 'pending') pendingCount++;
      else if (book.status === 'abandoned') abandonedCount++;
      else if (book.status === 'discarded') discardedCount++;

      const bookTotalPages = Math.max(0, book.totalPages);
      const bookReadPages =
        book.status === 'completed'
          ? bookTotalPages
          : Math.min(Math.max(0, book.currentPage), bookTotalPages);
      totalPages += bookTotalPages;
      readPages += bookReadPages;

      if (typeof book.rating === 'number' && book.rating > 0) {
        ratingSum += book.rating;
        ratedCount++;
      }

      totalReadingMinutes += minutesByBookId.get(book.id) ?? 0;

      const bookActivity = book.updatedAt || book.createdAt || '';
      if (bookActivity && (!lastActivityAt || bookActivity > lastActivityAt)) {
        lastActivityAt = bookActivity;
      }
    }

    const ownedCount = sortedBooks.length;
    const expectedVolumes = attachedMetadata?.expectedVolumes;
    const missingVolumes = computeMissingVolumes(ownedVolumes, expectedVolumes);
    const totalTargetVolumes = Math.max(ownedCount + missingVolumes.length, expectedVolumes ?? 0);

    const progressPercent =
      totalPages > 0
        ? Math.round((readPages / totalPages) * 100)
        : ownedCount > 0
          ? Math.round((completedCount / ownedCount) * 100)
          : 0;

    const averageRating =
      ratedCount > 0 ? Math.round((ratingSum / ratedCount) * 10) / 10 : undefined;

    const timelineSlots = buildTimelineSlots(sortedBooks, missingVolumes);

    const isDropped = attachedMetadata?.userStatus === 'dropped';

    const nextBookToRead = isDropped
      ? null
      : (sortedBooks.find((b) => b.status === 'reading') ??
        sortedBooks.find((b) => b.status === 'pending') ??
        null);

    const statusCategory: SagaAggregation['statusCategory'] = isDropped
      ? 'dropped'
      : readingCount > 0 || (completedCount > 0 && completedCount < ownedCount)
        ? 'reading'
        : ownedCount > 0 && completedCount === ownedCount && missingVolumes.length === 0
          ? 'completed'
          : 'pending';

    result.push({
      id: canonicalId,
      normalizedKey,
      name: canonicalName,
      authors,
      books: sortedBooks,
      timelineSlots,
      metadata: attachedMetadata,
      ownedCount,
      expectedVolumes,
      totalTargetVolumes,
      completedCount,
      readingCount,
      pendingCount,
      abandonedCount,
      discardedCount,
      isDropped,
      missingVolumes,
      totalPages,
      readPages,
      progressPercent,
      averageRating,
      totalReadingMinutes,
      nextBookToRead,
      statusCategory,
      bentoScale: resolveSagaBentoScale(totalTargetVolumes),
      lastActivityAt: lastActivityAt || new Date(0).toISOString(),
    });
  }

  return result;
}
