import {
  idbClear,
  idbDelete,
  idbPutMany,
  idbReplaceAll,
  idbReplaceMultipleStores,
  idbRunMultiStoreWrite,
} from './indexeddb-client.utils';
import {
  clearLocalStorageStore,
  getAllFromLocalStorageStore,
  hasLocalStorageStoreKeys,
  isQuotaExceededError,
  putManyInLocalStorageStore,
  removeFromLocalStorageStore,
  replaceInLocalStorageStore,
  setToLocalStorageStore,
} from './local-storage-prefs.utils';

export function logStorageWriteFailure(storeName: string, operation: string, error: unknown): void {
  if (isQuotaExceededError(error)) {
    console.error(
      `[StorageAdapter] IndexedDB quota exceeded during ${operation} on "${storeName}"; falling back to localStorage.`,
      error
    );
    return;
  }
  console.warn(
    `[StorageAdapter] IndexedDB ${operation} failed for "${storeName}"; falling back to localStorage.`
  );
}

export function filterLocalStorageByIndex<T>(
  storeName: string,
  indexName: string,
  value: IDBValidKey | IDBKeyRange
): T[] {
  const fieldName = indexName.startsWith('by_') ? indexName.slice(3) : indexName;
  const allItems = getAllFromLocalStorageStore<T>(storeName);
  if (typeof IDBKeyRange !== 'undefined' && value instanceof IDBKeyRange) {
    return allItems.filter((item) => {
      const fieldVal = (item as Record<string, unknown>)[fieldName];
      return fieldVal !== undefined && value.includes(fieldVal as IDBValidKey);
    });
  }
  return allItems.filter((item) => (item as Record<string, unknown>)[fieldName] === value);
}

export interface LegacyStoreCache {
  hasKeys(storeName: string): boolean;
  set(storeName: string, hasKeys: boolean): void;
}

function syncLegacyKeys(
  legacy: LegacyStoreCache,
  storeName: string,
  clearAll: boolean,
  keys?: readonly string[]
): void {
  if (!legacy.hasKeys(storeName)) return;
  if (clearAll) {
    clearLocalStorageStore(storeName);
    legacy.set(storeName, false);
    return;
  }
  if (keys) {
    for (const key of keys) removeFromLocalStorageStore(storeName, key);
  }
  legacy.set(storeName, hasLocalStorageStoreKeys(storeName));
}

export async function setWithFallback<T extends { id: string }>(
  getDB: () => Promise<IDBDatabase>,
  legacy: LegacyStoreCache,
  storeName: string,
  value: T
): Promise<boolean> {
  try {
    await idbPutMany(await getDB(), storeName, [value]);
    syncLegacyKeys(legacy, storeName, false, [value.id]);
    return true;
  } catch (error: unknown) {
    logStorageWriteFailure(storeName, 'set', error);
    const written = setToLocalStorageStore(storeName, value);
    if (written) legacy.set(storeName, true);
    return written;
  }
}

export async function putManyWithFallback<T extends { id: string }>(
  getDB: () => Promise<IDBDatabase>,
  legacy: LegacyStoreCache,
  storeName: string,
  items: T[]
): Promise<boolean> {
  if (items.length === 0) return true;
  try {
    await idbPutMany(await getDB(), storeName, items);
    syncLegacyKeys(
      legacy,
      storeName,
      false,
      items.map((item) => item.id)
    );
    return true;
  } catch (error: unknown) {
    logStorageWriteFailure(storeName, 'putMany', error);
    const written = putManyInLocalStorageStore(storeName, items);
    if (written) legacy.set(storeName, true);
    return written;
  }
}

export async function removeWithFallback(
  getDB: () => Promise<IDBDatabase>,
  legacy: LegacyStoreCache,
  storeName: string,
  key: string
): Promise<void> {
  try {
    await idbDelete(await getDB(), storeName, key);
  } catch {
    // Fallback to localStorage cleanup below
  } finally {
    syncLegacyKeys(legacy, storeName, false, [key]);
  }
}

export async function removeManyWithFallback(
  getDB: () => Promise<IDBDatabase>,
  legacy: LegacyStoreCache,
  storeName: string,
  keys: string[]
): Promise<void> {
  if (keys.length === 0) return;
  try {
    const db = await getDB();
    await idbRunMultiStoreWrite(db, [storeName], 'removeMany', (stores) => {
      for (const key of keys) stores[storeName].delete(key);
    });
  } catch {
    // Fallback to localStorage cleanup below
  } finally {
    syncLegacyKeys(legacy, storeName, false, keys);
  }
}

export async function clearStoreWithFallback(
  getDB: () => Promise<IDBDatabase>,
  legacy: LegacyStoreCache,
  storeName: string
): Promise<void> {
  try {
    await idbClear(await getDB(), storeName);
  } catch {
    // Fallback to localStorage cleanup below
  } finally {
    syncLegacyKeys(legacy, storeName, true);
  }
}

export async function replaceStoreWithFallback<T extends { id: string }>(
  getDB: () => Promise<IDBDatabase>,
  legacy: LegacyStoreCache,
  storeName: string,
  items: T[]
): Promise<boolean> {
  try {
    await idbReplaceAll(await getDB(), storeName, items);
    syncLegacyKeys(legacy, storeName, true);
    return true;
  } catch {
    logStorageWriteFailure(storeName, 'replaceStore', null);
    const written = replaceInLocalStorageStore(storeName, items);
    if (written) legacy.set(storeName, items.length > 0);
    return written;
  }
}

export async function replaceLibraryStoresWithFallback(
  getDB: () => Promise<IDBDatabase>,
  legacy: LegacyStoreCache,
  entries: Array<{ storeName: string; items: ReadonlyArray<{ id: string }> }>
): Promise<boolean> {
  try {
    await idbReplaceMultipleStores(await getDB(), entries);
    for (const entry of entries) syncLegacyKeys(legacy, entry.storeName, true);
    return true;
  } catch {
    console.warn(
      '[StorageAdapter] IndexedDB replaceLibraryStores failed; falling back to localStorage.'
    );
    let allOk = true;
    for (const entry of entries) {
      const ok = replaceInLocalStorageStore(entry.storeName, [...entry.items]);
      if (ok) legacy.set(entry.storeName, entry.items.length > 0);
      allOk = allOk && ok;
    }
    return allOk;
  }
}

export function libraryStoreEntries(
  collections: {
    books: ReadonlyArray<{ id: string }>;
    readingLogs: ReadonlyArray<{ id: string }>;
    seriesMetadata: ReadonlyArray<{ id: string }>;
    annotations?: ReadonlyArray<{ id: string }>;
  },
  annotationsStore: string
): Array<{ storeName: string; items: ReadonlyArray<{ id: string }> }> {
  return [
    { storeName: 'books', items: collections.books },
    { storeName: 'readingLogs', items: collections.readingLogs },
    { storeName: 'seriesMetadata', items: collections.seriesMetadata },
    ...(collections.annotations !== undefined
      ? [{ storeName: annotationsStore, items: collections.annotations }]
      : []),
  ];
}
