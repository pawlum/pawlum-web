import {
  AudiobookMetadataRecord,
  AudiobookStorageError,
  AudiobookTrackRecord,
} from '../models/audiobook-storage.model';
import {
  idbGet,
  idbGetAll,
  idbGetAllByIndex,
  idbPutMany,
  idbRunMultiStoreWrite,
  isIndexedDbAvailable,
} from './indexeddb-client.utils';
import { isQuotaExceededError } from './local-storage-prefs.utils';

async function readFromIdbOrFallback<T>(
  getDB: () => Promise<IDBDatabase>,
  fallback: T,
  operation: (db: IDBDatabase) => Promise<T>
): Promise<T> {
  if (!isIndexedDbAvailable()) return fallback;
  try {
    return await operation(await getDB());
  } catch {
    return fallback;
  }
}

export async function getAudiobookTracksByBookIdFromIdb(
  getDB: () => Promise<IDBDatabase>,
  filesStoreName: string,
  bookId: string
): Promise<AudiobookTrackRecord[]> {
  const tracks = await readFromIdbOrFallback(getDB, [], (db) =>
    idbGetAllByIndex<AudiobookTrackRecord>(db, filesStoreName, 'by_bookId', bookId)
  );
  return tracks.sort((a, b) => a.trackIndex - b.trackIndex);
}

export function getAudiobookTrackBlobFromIdb(
  getDB: () => Promise<IDBDatabase>,
  filesStoreName: string,
  trackId: string
): Promise<AudiobookTrackRecord | null> {
  return readFromIdbOrFallback(getDB, null, (db) =>
    idbGet<AudiobookTrackRecord>(db, filesStoreName, trackId)
  );
}

export async function putAudiobookBundleToIdb(
  getDB: () => Promise<IDBDatabase>,
  filesStoreName: string,
  metaStoreName: string,
  tracks: AudiobookTrackRecord[],
  metadata: AudiobookMetadataRecord
): Promise<void> {
  let db: IDBDatabase;
  try {
    db = await getDB();
  } catch {
    throw new AudiobookStorageError(
      'INDEXEDDB_UNAVAILABLE',
      'IndexedDB is unavailable for storing audiobook binary files.'
    );
  }
  const nextIds = new Set(tracks.map((track) => track.id));
  try {
    await idbRunMultiStoreWrite(
      db,
      [filesStoreName, metaStoreName],
      'putAudiobookBundle',
      (stores) => {
        const filesStore = stores[filesStoreName];
        const existingKeysRequest = filesStore.index('by_bookId').getAllKeys(metadata.bookId);
        existingKeysRequest.onsuccess = () => {
          for (const key of existingKeysRequest.result) {
            if (!nextIds.has(String(key))) {
              filesStore.delete(key);
            }
          }
          for (const track of tracks) {
            filesStore.put(track);
          }
          stores[metaStoreName].put(metadata);
        };
      }
    );
  } catch (error: unknown) {
    if (isQuotaExceededError(error)) {
      throw new AudiobookStorageError(
        'STORAGE_QUOTA_EXCEEDED',
        'Browser IndexedDB storage quota exceeded while saving audiobook files.'
      );
    }
    throw error instanceof Error
      ? error
      : new Error('Failed to persist audiobook bundle to IndexedDB.');
  }
}

export async function putAudiobookMetadataToIdb(
  getDB: () => Promise<IDBDatabase>,
  metaStoreName: string,
  metadata: AudiobookMetadataRecord
): Promise<void> {
  let db: IDBDatabase;
  try {
    db = await getDB();
  } catch {
    throw new AudiobookStorageError(
      'INDEXEDDB_UNAVAILABLE',
      'IndexedDB is unavailable for storing audiobook metadata.'
    );
  }
  try {
    await idbPutMany(db, metaStoreName, [metadata]);
  } catch (error: unknown) {
    if (isQuotaExceededError(error)) {
      throw new AudiobookStorageError(
        'STORAGE_QUOTA_EXCEEDED',
        'Browser IndexedDB storage quota exceeded while saving audiobook metadata.'
      );
    }
    throw error instanceof Error
      ? error
      : new Error('Failed to persist audiobook metadata to IndexedDB.');
  }
}

export async function deleteManyAudiobooksFromIdb(
  getDB: () => Promise<IDBDatabase>,
  filesStoreName: string,
  metaStoreName: string,
  bookIds: string[]
): Promise<void> {
  if (!isIndexedDbAvailable() || bookIds.length === 0) return;
  try {
    const db = await getDB();
    await idbRunMultiStoreWrite(
      db,
      [filesStoreName, metaStoreName],
      'deleteManyAudiobooks',
      (stores) => {
        const filesIndex = stores[filesStoreName].index('by_bookId');
        for (const bookId of bookIds) {
          stores[metaStoreName].delete(bookId);
          const cursorRequest = filesIndex.openKeyCursor(IDBKeyRange.only(bookId));
          cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result;
            if (!cursor) return;
            stores[filesStoreName].delete(cursor.primaryKey);
            cursor.continue();
          };
        }
      }
    );
  } catch {
    // Ignore deletion errors when IndexedDB is unavailable
  }
}

export function listAudiobookMetadataFromIdb(
  getDB: () => Promise<IDBDatabase>,
  metaStoreName: string
): Promise<AudiobookMetadataRecord[]> {
  return readFromIdbOrFallback(getDB, [], (db) =>
    idbGetAll<AudiobookMetadataRecord>(db, metaStoreName)
  );
}

export function clearAudiobooksFromIdb(
  getDB: () => Promise<IDBDatabase>,
  filesStoreName: string,
  metaStoreName: string
): Promise<void> {
  return readFromIdbOrFallback(getDB, undefined, (db) =>
    idbRunMultiStoreWrite(db, [filesStoreName, metaStoreName], 'clearAudiobooks', (stores) => {
      stores[filesStoreName].clear();
      stores[metaStoreName].clear();
    })
  );
}
