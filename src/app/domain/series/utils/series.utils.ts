import { getLocaleCollator } from '@core/utils/date-formatter';
import { Book } from '@domain/books/models/book.model';
import { SagaBentoScale, SagaVolumeSlot } from '@domain/series/models/series.model';

export * from './series-key.utils';
export * from './series-filter.utils';
export * from './series-sort.utils';

/**
 * Computes sorted missing positive integer volume numbers in `1..maxVolume`,
 * where `maxVolume = Math.max(highestOwned, expectedVolumes ?? 0)`.
 */
export function computeMissingVolumes(
  ownedVolumes: readonly number[],
  expectedVolumes?: number
): number[] {
  const validOwned = ownedVolumes.filter((v) => Number.isInteger(v) && v > 0);
  const highestOwned = validOwned.length > 0 ? Math.max(...validOwned) : 0;
  const normalizedExpected =
    typeof expectedVolumes === 'number' && Number.isInteger(expectedVolumes) && expectedVolumes > 0
      ? expectedVolumes
      : 0;
  const maxVolume = Math.max(highestOwned, normalizedExpected);

  if (maxVolume <= 0) {
    return [];
  }

  const ownedSet = new Set(validOwned);
  const missing: number[] = [];
  for (let volume = 1; volume <= maxVolume; volume++) {
    if (!ownedSet.has(volume)) {
      missing.push(volume);
    }
  }
  return missing;
}

/**
 * Maps total target volumes to the Bento Grid visual card scale.
 */
export function resolveSagaBentoScale(totalTargetVolumes: number): SagaBentoScale {
  if (totalTargetVolumes <= 2) {
    return 'compact';
  }
  if (totalTargetVolumes <= 5) {
    return 'medium';
  }
  return 'showcase';
}

/**
 * Sorts books belonging to a saga chronologically by volume number ascending,
 * breaking ties by publicationYear ascending, createdAt ascending, and title.
 */
export function sortSagaBooksChronologically(books: readonly Book[]): Book[] {
  return [...books].sort((a, b) => {
    const volA = a.series?.volumeNumber ?? Number.MAX_SAFE_INTEGER;
    const volB = b.series?.volumeNumber ?? Number.MAX_SAFE_INTEGER;
    if (volA !== volB) {
      return volA - volB;
    }

    const pubA = a.publicationYear ?? Number.MAX_SAFE_INTEGER;
    const pubB = b.publicationYear ?? Number.MAX_SAFE_INTEGER;
    if (pubA !== pubB) {
      return pubA - pubB;
    }

    const createdA = new Date(a.createdAt || 0).getTime();
    const createdB = new Date(b.createdAt || 0).getTime();
    if (createdA !== createdB) {
      return createdA - createdB;
    }

    const collator = getLocaleCollator('es-ES');
    return collator.compare(a.title, b.title);
  });
}

/**
 * Interleaves owned numbered books and missing volume slots in ascending volume order,
 * preserving unnumbered owned books cleanly at the end.
 */
export function buildTimelineSlots(
  sortedBooks: readonly Book[],
  missingVolumes: readonly number[]
): SagaVolumeSlot[] {
  const numberedBooks: Book[] = [];
  const unnumberedBooks: Book[] = [];

  for (const book of sortedBooks) {
    const vol = book.series?.volumeNumber;
    if (typeof vol === 'number' && Number.isFinite(vol) && vol > 0) {
      numberedBooks.push(book);
    } else {
      unnumberedBooks.push(book);
    }
  }

  const sortedMissing = missingVolumes;

  const slots: SagaVolumeSlot[] = [];
  let bookIdx = 0;
  let missingIdx = 0;

  while (bookIdx < numberedBooks.length && missingIdx < sortedMissing.length) {
    const book = numberedBooks[bookIdx];
    const bookVol = book.series?.volumeNumber ?? Number.MAX_SAFE_INTEGER;
    const missingVol = sortedMissing[missingIdx];

    if (bookVol <= missingVol) {
      slots.push({ volumeNumber: bookVol, kind: 'owned', book });
      bookIdx++;
    } else {
      slots.push({ volumeNumber: missingVol, kind: 'missing' });
      missingIdx++;
    }
  }

  while (bookIdx < numberedBooks.length) {
    const book = numberedBooks[bookIdx];
    slots.push({ volumeNumber: book.series?.volumeNumber ?? null, kind: 'owned', book });
    bookIdx++;
  }

  while (missingIdx < sortedMissing.length) {
    slots.push({ volumeNumber: sortedMissing[missingIdx], kind: 'missing' });
    missingIdx++;
  }

  for (const book of unnumberedBooks) {
    slots.push({ volumeNumber: null, kind: 'owned', book });
  }

  return slots;
}
