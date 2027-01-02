import { persistHealthRepairs } from './storage-adapter-health.utils';
import { idbGet } from './indexeddb-client.utils';

describe('persistHealthRepairs', () => {
  it('commits both stores and rolls back both when a write cannot be cloned', async () => {
    const request = indexedDB.open(`health-repair-${crypto.randomUUID()}`, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('books', { keyPath: 'id' });
      request.result.createObjectStore('readingLogs', { keyPath: 'id' });
    };
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const getDb = async () => db;
    const initialBooks = [{ id: 'b', value: 1 }];
    const initialLogs = [{ id: 'l', value: 1 }];
    const changedBooks = [{ id: 'b', value: 2 }];
    const invalidLogs = [{ id: 'l', value: () => 1 }];
    expect(await persistHealthRepairs(getDb, initialBooks, initialLogs)).toBe(true);
    expect(await persistHealthRepairs(getDb, changedBooks, invalidLogs)).toBe(false);
    expect(await idbGet(db, 'books', 'b')).toEqual({ id: 'b', value: 1 });
    expect(await idbGet(db, 'readingLogs', 'l')).toEqual({ id: 'l', value: 1 });
    db.close();
  });

  it('fails without writing to localStorage when IndexedDB is unavailable', async () => {
    localStorage.clear();
    expect(
      await persistHealthRepairs(
        async () => {
          throw new Error('unavailable');
        },
        [{ id: 'b' }],
        [{ id: 'l' }]
      )
    ).toBe(false);
    expect(localStorage.length).toBe(0);
  });
});
