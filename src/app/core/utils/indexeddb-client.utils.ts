export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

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

export function idbGet<T>(db: IDBDatabase, storeName: string, key: string): Promise<T | null> {
  return new Promise<T | null>((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readonly');
    const store = transaction.objectStore(storeName);
    const request = store.get(key);

    request.onsuccess = () => {
      resolve((request.result as T | undefined) ?? null);
    };
    request.onerror = () => {
      reject(request.error ?? new Error(`Failed to read key "${key}" from "${storeName}".`));
    };
  });
}

export function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise<T[]>((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readonly');
    const store = transaction.objectStore(storeName);
    const request = store.getAll();

    request.onsuccess = () => {
      resolve((request.result as T[] | undefined) ?? []);
    };
    request.onerror = () => {
      reject(request.error ?? new Error(`Failed to read all records from "${storeName}".`));
    };
  });
}

export function idbGetAllByIndex<T>(
  db: IDBDatabase,
  storeName: string,
  indexName: string,
  query: IDBValidKey | IDBKeyRange
): Promise<T[]> {
  return new Promise<T[]>((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readonly');
    const store = transaction.objectStore(storeName);
    const index = store.index(indexName);
    const request = index.getAll(query);

    request.onsuccess = () => {
      resolve((request.result as T[] | undefined) ?? []);
    };
    request.onerror = () => {
      reject(
        request.error ?? new Error(`Failed to read index "${indexName}" from "${storeName}".`)
      );
    };
  });
}

export function idbPutMany<T>(db: IDBDatabase, storeName: string, items: T[]): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    let settled = false;

    const handleFailure = (error: unknown) => {
      if (settled) {
        return;
      }
      settled = true;
      reject(error ?? new Error(`IndexedDB write failed on "${storeName}".`));
    };

    transaction.oncomplete = () => {
      if (settled) {
        return;
      }
      settled = true;
      resolve();
    };

    transaction.onerror = () => handleFailure(transaction.error);
    transaction.onabort = () => handleFailure(transaction.error);

    for (const item of items) {
      store.put(item);
    }
  });
}

export function idbDelete(db: IDBDatabase, storeName: string, key: string): Promise<void> {
  return new Promise<void>((resolve) => {
    const transaction = db.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    let settled = false;

    const finalize = () => {
      if (settled) {
        return;
      }
      settled = true;
      resolve();
    };

    transaction.oncomplete = finalize;
    transaction.onerror = finalize;
    transaction.onabort = finalize;

    store.delete(key);
  });
}

export function idbClear(db: IDBDatabase, storeName: string): Promise<void> {
  return new Promise<void>((resolve) => {
    const transaction = db.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    let settled = false;

    const finalize = () => {
      if (settled) {
        return;
      }
      settled = true;
      resolve();
    };

    transaction.oncomplete = finalize;
    transaction.onerror = finalize;
    transaction.onabort = finalize;

    store.clear();
  });
}

export function idbReplaceAll<T>(db: IDBDatabase, storeName: string, items: T[]): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    let settled = false;

    const handleFailure = (error: unknown) => {
      if (settled) {
        return;
      }
      settled = true;
      reject(error ?? new Error(`IndexedDB replace failed on "${storeName}".`));
    };

    transaction.oncomplete = () => {
      if (settled) {
        return;
      }
      settled = true;
      resolve();
    };

    transaction.onerror = () => handleFailure(transaction.error);
    transaction.onabort = () => handleFailure(transaction.error);

    store.clear();
    for (const item of items) {
      store.put(item);
    }
  });
}

export function idbReplaceMultipleStores(
  db: IDBDatabase,
  entries: ReadonlyArray<{ storeName: string; items: readonly unknown[] }>
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const storeNames = entries.map((entry) => entry.storeName);
    const transaction = db.transaction(storeNames, 'readwrite');
    let settled = false;

    const handleFailure = (error: unknown) => {
      if (settled) {
        return;
      }
      settled = true;
      reject(error ?? new Error('IndexedDB multi-store replace failed.'));
    };

    transaction.oncomplete = () => {
      if (settled) {
        return;
      }
      settled = true;
      resolve();
    };

    transaction.onerror = () => handleFailure(transaction.error);
    transaction.onabort = () => handleFailure(transaction.error);

    for (const entry of entries) {
      const store = transaction.objectStore(entry.storeName);
      store.clear();
      for (const item of entry.items) {
        store.put(item);
      }
    }
  });
}

export function idbRunMultiStoreWrite(
  db: IDBDatabase,
  storeNames: string[],
  operationLabel: string,
  executor: (stores: Record<string, IDBObjectStore>) => void
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(storeNames, 'readwrite');
    let settled = false;

    const handleFailure = (error: unknown) => {
      if (settled) {
        return;
      }
      settled = true;
      reject(error ?? new Error(`IndexedDB ${operationLabel} failed.`));
    };

    transaction.oncomplete = () => {
      if (settled) {
        return;
      }
      settled = true;
      resolve();
    };

    transaction.onerror = () => handleFailure(transaction.error);
    transaction.onabort = () => handleFailure(transaction.error);

    const stores: Record<string, IDBObjectStore> = {};
    for (const name of storeNames) {
      stores[name] = transaction.objectStore(name);
    }
    executor(stores);
  });
}

export function idbGetCoverStats(
  db: IDBDatabase,
  storeName: string
): Promise<{ count: number; totalBytes: number }> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readonly');
    const store = transaction.objectStore(storeName);
    const request = store.openCursor();
    let count = 0;
    let totalBytes = 0;

    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve({ count, totalBytes });
        return;
      }
      const value = cursor.value as { sizeBytes?: unknown; blob?: Blob } | undefined;
      count++;
      if (typeof value?.sizeBytes === 'number' && Number.isFinite(value.sizeBytes)) {
        totalBytes += value.sizeBytes;
      } else if (value?.blob instanceof Blob) {
        totalBytes += value.blob.size;
      }
      cursor.continue();
    };
    request.onerror = () => {
      reject(request.error ?? new Error(`Failed to inspect cursor stats for "${storeName}".`));
    };
  });
}

export function idbListAssetSizes(
  db: IDBDatabase,
  storeName: string
): Promise<Array<{ bookId: string; sizeBytes: number }>> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readonly');
    const store = transaction.objectStore(storeName);
    const request = store.openCursor();
    const results: Array<{ bookId: string; sizeBytes: number }> = [];

    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve(results);
        return;
      }
      const value = cursor.value as
        { bookId?: unknown; sizeBytes?: unknown; blob?: Blob } | undefined;
      const key = typeof value?.bookId === 'string' ? value.bookId : String(cursor.key);
      let sizeBytes = 0;
      if (typeof value?.sizeBytes === 'number' && Number.isFinite(value.sizeBytes)) {
        sizeBytes = value.sizeBytes;
      } else if (value?.blob instanceof Blob) {
        sizeBytes = value.blob.size;
      }
      results.push({ bookId: key, sizeBytes });
      cursor.continue();
    };
    request.onerror = () => {
      reject(request.error ?? new Error(`Failed to list asset sizes for "${storeName}".`));
    };
  });
}

export async function estimateBrowserStorageQuota(): Promise<{
  usageBytes: number | null;
  quotaBytes: number | null;
}> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
      return { usageBytes: null, quotaBytes: null };
    }

    const estimate = await navigator.storage.estimate();
    return {
      usageBytes: typeof estimate.usage === 'number' ? estimate.usage : null,
      quotaBytes: typeof estimate.quota === 'number' ? estimate.quota : null,
    };
  } catch {
    return { usageBytes: null, quotaBytes: null };
  }
}
