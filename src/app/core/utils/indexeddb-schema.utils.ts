export function openBookstackDatabase(
  dbName: string,
  dbVersion: number,
  ebookFilesStoreName: string,
  ebookMetadataStoreName: string,
  onReset: () => void,
  bookCoversStoreName = 'bookCovers',
  readingAnnotationsStoreName = 'readingAnnotations',
  metadataCacheStoreName = 'metadataCache',
  settingsHandlesStoreName = 'settingsHandles',
  audiobookFilesStoreName = 'audiobookFiles',
  audiobookMetadataStoreName = 'audiobookMetadata'
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, dbVersion);

    request.onerror = () => {
      const error = request.error || new Error('Failed to open IndexedDB');
      console.error('[StorageAdapter] Failed to open IndexedDB:', error);
      reject(error);
    };

    request.onsuccess = () => {
      const db = request.result;

      db.onerror = (event) => {
        console.error('[StorageAdapter] Database error:', (event.target as IDBRequest).error);
      };

      db.onclose = onReset;

      db.onversionchange = () => {
        db.close();
        onReset();
      };

      resolve(db);
    };

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      const upgradeTx = (event.target as IDBOpenDBRequest).transaction;

      const ensureStore = (name: string, keyPath: string, indexes: readonly string[] = []) => {
        const store = !db.objectStoreNames.contains(name)
          ? db.createObjectStore(name, { keyPath })
          : upgradeTx?.objectStore(name);
        if (!store) return;
        for (const indexName of indexes) {
          if (!store.indexNames.contains(indexName)) {
            store.createIndex(indexName, indexName.slice(3), { unique: false });
          }
        }
      };

      ensureStore('books', 'id', ['by_status']);
      ensureStore('readingLogs', 'id', ['by_bookId', 'by_date']);
      ensureStore('seriesMetadata', 'id');
      ensureStore(ebookFilesStoreName, 'bookId');
      ensureStore(ebookMetadataStoreName, 'bookId');
      ensureStore(bookCoversStoreName, 'bookId');
      ensureStore(readingAnnotationsStoreName, 'id', ['by_bookId', 'by_type']);
      ensureStore(metadataCacheStoreName, 'key', ['by_expiresAt', 'by_lastAccessedAt']);
      ensureStore(settingsHandlesStoreName, 'id');
      ensureStore(audiobookFilesStoreName, 'id', ['by_bookId']);
      ensureStore(audiobookMetadataStoreName, 'bookId');

      if (
        event.oldVersion > 0 &&
        event.oldVersion < 4 &&
        upgradeTx &&
        db.objectStoreNames.contains(ebookFilesStoreName) &&
        db.objectStoreNames.contains(ebookMetadataStoreName)
      ) {
        const filesStore = upgradeTx.objectStore(ebookFilesStoreName);
        const metadataStore = upgradeTx.objectStore(ebookMetadataStoreName);
        const cursorRequest = filesStore.openCursor();
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) {
            return;
          }
          const value = cursor.value as Record<string, unknown>;
          if (value && typeof value['bookId'] === 'string') {
            const { blob: _blob, ...info } = value;
            metadataStore.put(info);
          }
          cursor.continue();
        };
      }
    };
  });
}
