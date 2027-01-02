import { idbRunMultiStoreWrite } from './indexeddb-client.utils';

/** A mixed repair must either commit both stores or leave both untouched. */
export async function persistHealthRepairs(
  getDB: () => Promise<IDBDatabase>,
  books: ReadonlyArray<{ id: string }>,
  logs: ReadonlyArray<{ id: string }>
): Promise<boolean> {
  try {
    const db = await getDB();
    await idbRunMultiStoreWrite(db, ['books', 'readingLogs'], 'health repair', (stores) => {
      try {
        for (const book of books) stores['books'].put(book);
        for (const log of logs) stores['readingLogs'].put(log);
      } catch (error) {
        stores['books'].transaction.abort();
        throw error;
      }
    });
    return true;
  } catch {
    return false;
  }
}
