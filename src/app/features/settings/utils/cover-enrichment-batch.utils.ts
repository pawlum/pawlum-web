import { Book } from '@domain/books/models/book.model';
import { BookMetadataCandidate } from '../../books/models/book-metadata.model';
import { CoverEnrichmentUpdatedField } from '../models/cover-enrichment.model';

export async function lookupIsbnBatchSafe(
  chunk: readonly Book[],
  lookup: (isbns: string[]) => Promise<Map<string, BookMetadataCandidate>>
): Promise<Map<string, BookMetadataCandidate>> {
  const rawIsbns = chunk.map((book) => book.isbn ?? '').filter((isbn) => Boolean(isbn.trim()));
  try {
    return await lookup(rawIsbns);
  } catch {
    return new Map<string, BookMetadataCandidate>();
  }
}

export async function processChunkWithConcurrency<T>(
  items: readonly T[],
  worker: (item: T) => Promise<void>,
  cancelled: () => boolean
): Promise<void> {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(2, items.length) }, async () => {
    while (cursor < items.length && !cancelled()) await worker(items[cursor++]);
  });
  await Promise.all(workers);
}

export function incrementFieldCounts(
  currentCounts: Partial<Record<CoverEnrichmentUpdatedField, number>> | undefined,
  updatedFields: readonly CoverEnrichmentUpdatedField[]
): Partial<Record<CoverEnrichmentUpdatedField, number>> {
  const nextCounts = { ...(currentCounts ?? {}) };
  for (const field of updatedFields) nextCounts[field] = (nextCounts[field] ?? 0) + 1;
  return nextCounts;
}
