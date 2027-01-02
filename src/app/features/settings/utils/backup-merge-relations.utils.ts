import { SeriesMetadata } from '@domain/series/models/series.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';

/**
 * Non-destructive merge for shared Saga metadata.
 * Preserves existing personal `notes` and `userStatus`.
 */
export function mergeSnapshotSeriesMetadataNonDestructive(
  existing: readonly SeriesMetadata[],
  incoming: readonly SeriesMetadata[]
): SeriesMetadata[] {
  const merged = [...existing];
  const indexByKey = new Map<string, number>();

  merged.forEach((item, idx) => {
    indexByKey.set(item.normalizedKey, idx);
  });

  for (const item of incoming) {
    const matchedIdx = indexByKey.get(item.normalizedKey);
    if (matchedIdx !== undefined) {
      const current = merged[matchedIdx];
      merged[matchedIdx] = {
        ...current,
        expectedVolumes: current.expectedVolumes ?? item.expectedVolumes,
        publicationStatus: current.publicationStatus ?? item.publicationStatus,
        description: current.description || item.description,
      };
    } else {
      indexByKey.set(item.normalizedKey, merged.length);
      merged.push(item);
    }
  }

  return merged;
}

export function mergeSeriesMetadata(
  existing: readonly SeriesMetadata[],
  incoming: readonly SeriesMetadata[]
): SeriesMetadata[] {
  const merged = [...existing];
  const indexById = new Map<string, number>();
  const indexByKey = new Map<string, number>();

  merged.forEach((item, idx) => {
    indexById.set(item.id, idx);
    indexByKey.set(item.normalizedKey, idx);
  });

  for (const item of incoming) {
    const matchedIdx = indexById.get(item.id) ?? indexByKey.get(item.normalizedKey);
    if (matchedIdx !== undefined) {
      const current = merged[matchedIdx];
      const incomingTime = Date.parse(item.updatedAt);
      const currentTime = Date.parse(current.updatedAt);
      const shouldUseIncoming =
        Number.isNaN(currentTime) || (!Number.isNaN(incomingTime) && incomingTime >= currentTime);

      if (shouldUseIncoming) {
        const updated: SeriesMetadata = { ...current, ...item, id: current.id };
        merged[matchedIdx] = updated;
        indexByKey.set(updated.normalizedKey, matchedIdx);
      }
    } else {
      const nextIdx = merged.length;
      merged.push(item);
      indexById.set(item.id, nextIdx);
      indexByKey.set(item.normalizedKey, nextIdx);
    }
  }

  return merged;
}

/**
 * Reconciles existing and incoming annotations during Merge import:
 * remaps `bookId` for matched books, filters out annotations referencing non-existent books,
 * and deduplicates by `id` keeping the record with the newest `updatedAt`.
 */
export function mergeReadingAnnotations(
  existing: readonly ReadingAnnotation[],
  incoming: readonly ReadingAnnotation[],
  validBookIds: ReadonlySet<string>,
  idRemap: ReadonlyMap<string, string>
): ReadingAnnotation[] {
  const byId = new Map<string, ReadingAnnotation>();

  for (const item of existing) {
    if (validBookIds.has(item.bookId)) {
      byId.set(item.id, item);
    }
  }

  for (const item of incoming) {
    const remappedBookId = idRemap.get(item.bookId) ?? item.bookId;
    if (!validBookIds.has(remappedBookId)) {
      continue;
    }
    const candidate: ReadingAnnotation = {
      ...item,
      bookId: remappedBookId,
    };
    const current = byId.get(candidate.id);
    if (!current) {
      byId.set(candidate.id, candidate);
      continue;
    }
    const incomingTime = Date.parse(candidate.updatedAt);
    const currentTime = Date.parse(current.updatedAt);
    if (Number.isNaN(currentTime) || (!Number.isNaN(incomingTime) && incomingTime >= currentTime)) {
      byId.set(candidate.id, candidate);
    }
  }

  return Array.from(byId.values());
}
