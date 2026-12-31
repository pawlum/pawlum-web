import type { Book } from '@domain/books/models/book.model';
import type { BooksService } from '@domain/books/services/books.service';
import type { SeriesService } from '@domain/series/services/series.service';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import type {
  ExploreSagaImportOptions,
  ExploreSagaImportResult,
  ExploreSagaItem,
} from '../models/explore-saga.model';
import { matchSagaVolumesWithLibrary } from '../utils/explore-saga-providers.utils';

export async function importSagaToLibrary(
  booksService: BooksService,
  seriesService: SeriesService,
  saga: ExploreSagaItem,
  selectedVolumeIds: readonly string[],
  options: ExploreSagaImportOptions = {}
): Promise<ExploreSagaImportResult> {
  const selectedSet = new Set(selectedVolumeIds);
  const matches = matchSagaVolumesWithLibrary(saga, booksService.books());
  const chosenMatches = matches.filter((m) => selectedSet.has(m.volume.id));

  const sagaMeta = await seriesService.upsertSeriesMetadata({
    name: saga.title,
    normalizedKey: saga.normalizedKey || normalizeSeriesKey(saga.title),
    expectedVolumes: saga.expectedVolumes ?? (saga.volumes.length || undefined),
    publicationStatus: saga.publicationStatus,
    description: saga.description,
  });

  const now = new Date().toISOString();
  const initialStatus = options.initialStatus ?? 'pending';
  const booksToAdd: Book[] = [];
  const booksToLink: Book[] = [];
  let skippedCount = 0;

  for (const match of chosenMatches) {
    const { volume, existingBook, alreadyLinkedToSaga } = match;
    if (existingBook) {
      if (alreadyLinkedToSaga) {
        skippedCount++;
        continue;
      }
      booksToLink.push({
        ...existingBook,
        series: {
          id: sagaMeta.id,
          name: sagaMeta.name,
          ...(volume.volumeNumber !== undefined ? { volumeNumber: volume.volumeNumber } : {}),
        },
        updatedAt: now,
      });
      continue;
    }

    const totalPages = Math.max(1, Math.round(volume.totalPages ?? 0));
    booksToAdd.push({
      id: crypto.randomUUID(),
      title: volume.title,
      author: volume.author || saga.authors[0] || '',
      totalPages,
      currentPage: initialStatus === 'completed' ? totalPages : 0,
      status: initialStatus,
      ...(volume.isbn ? { isbn: volume.isbn } : {}),
      ...(volume.publicationYear !== undefined ? { publicationYear: volume.publicationYear } : {}),
      ...(volume.coverUrl ? { coverUrl: volume.coverUrl } : {}),
      ...(volume.synopsis ? { synopsis: volume.synopsis } : {}),
      ...(volume.genres?.length ? { genre: [...volume.genres] } : {}),
      series: {
        id: sagaMeta.id,
        name: sagaMeta.name,
        ...(volume.volumeNumber !== undefined ? { volumeNumber: volume.volumeNumber } : {}),
      },
      createdAt: now,
      updatedAt: now,
    });
  }

  if (booksToLink.length > 0) {
    await booksService.updateMany(booksToLink);
  }
  if (booksToAdd.length > 0) {
    await booksService.addMany(booksToAdd, { undoLabel: options.undoLabel });
  }

  return {
    seriesId: sagaMeta.id,
    seriesName: sagaMeta.name,
    addedCount: booksToAdd.length,
    linkedCount: booksToLink.length,
    skippedCount,
  };
}
