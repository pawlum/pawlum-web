import { idbRunMultiStoreWrite } from './indexeddb-client.utils';

export interface OrphanCleanupPlan {
  ebookIds: string[];
  audiobookIds: string[];
  coverIds: string[];
  tintOwnerIds: string[];
  annotations: Array<{ id: string; bookId: string }>;
  books: ReadonlyArray<{ id: string }>;
  logs: ReadonlyArray<{ id: string }>;
}

export interface OrphanCleanupResult {
  ebookIds: string[];
  audiobookIds: string[];
  coverIds: string[];
  annotationIds: string[];
  protectedBookIds: string[];
}

/** Delete only records whose owner is still absent while holding the same write transaction. */
export async function commitOrphanCleanup(
  getDB: () => Promise<IDBDatabase>,
  plan: OrphanCleanupPlan,
  hasLegacyKeys: (storeName: string) => boolean = () => false
): Promise<OrphanCleanupResult | null> {
  if (['books', 'readingLogs', 'readingAnnotations'].some(hasLegacyKeys)) return null;
  const result: OrphanCleanupResult = {
    ebookIds: [],
    audiobookIds: [],
    coverIds: [],
    annotationIds: [],
    protectedBookIds: [],
  };
  try {
    const db = await getDB();
    const names = [
      'books',
      'readingLogs',
      'ebookFiles',
      'ebookMetadata',
      'audiobookFiles',
      'audiobookMetadata',
      'bookCovers',
      'readingAnnotations',
    ];
    await idbRunMultiStoreWrite(db, names, 'orphan cleanup', (stores) => {
      const tx = stores['books'].transaction;
      try {
        for (const book of plan.books) stores['books'].put(book);
        for (const log of plan.logs) stores['readingLogs'].put(log);
        const ebooks = new Set(plan.ebookIds);
        const audiobooks = new Set(plan.audiobookIds);
        const covers = new Set(plan.coverIds);
        const annotationsByBook = new Map<string, typeof plan.annotations>();
        for (const annotation of plan.annotations) {
          const group = annotationsByBook.get(annotation.bookId) ?? [];
          group.push(annotation);
          annotationsByBook.set(annotation.bookId, group);
        }
        const owners = new Set([
          ...ebooks,
          ...audiobooks,
          ...covers,
          ...plan.tintOwnerIds,
          ...annotationsByBook.keys(),
        ]);
        for (const bookId of owners) {
          const owner = stores['books'].getKey(bookId);
          owner.onsuccess = () => {
            if (owner.result !== undefined) {
              result.protectedBookIds.push(bookId);
              return;
            }
            if (ebooks.has(bookId)) {
              stores['ebookFiles'].delete(bookId);
              stores['ebookMetadata'].delete(bookId);
              result.ebookIds.push(bookId);
            }
            if (audiobooks.has(bookId)) {
              stores['audiobookMetadata'].delete(bookId);
              const cursorRequest = stores['audiobookFiles']
                .index('by_bookId')
                .openKeyCursor(IDBKeyRange.only(bookId));
              cursorRequest.onsuccess = () => {
                const cursor = cursorRequest.result;
                if (!cursor) return;
                stores['audiobookFiles'].delete(cursor.primaryKey);
                cursor.continue();
              };
              result.audiobookIds.push(bookId);
            }
            if (covers.has(bookId)) {
              stores['bookCovers'].delete(bookId);
              result.coverIds.push(bookId);
            }
            for (const annotation of annotationsByBook.get(bookId) ?? []) {
              const current = stores['readingAnnotations'].get(annotation.id);
              current.onsuccess = () => {
                const value: unknown = current.result;
                if (
                  value &&
                  typeof value === 'object' &&
                  'bookId' in value &&
                  value.bookId === bookId
                ) {
                  stores['readingAnnotations'].delete(annotation.id);
                  result.annotationIds.push(annotation.id);
                }
              };
            }
          };
        }
      } catch (error) {
        tx.abort();
        throw error;
      }
    });
    return result;
  } catch {
    return null;
  }
}
