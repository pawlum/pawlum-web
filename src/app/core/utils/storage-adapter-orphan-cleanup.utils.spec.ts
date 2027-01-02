import { vi } from 'vitest';
import { idbGet, idbPutMany } from './indexeddb-client.utils';
import { commitOrphanCleanup, OrphanCleanupPlan } from './storage-adapter-orphan-cleanup.utils';

describe('commitOrphanCleanup', () => {
  let db: IDBDatabase;
  const plan: OrphanCleanupPlan = {
    ebookIds: ['lost', 'live'],
    audiobookIds: ['lost'],
    coverIds: ['lost'],
    tintOwnerIds: [],
    annotations: [
      { id: 'annotation', bookId: 'lost' },
      { id: 'moved', bookId: 'lost' },
    ],
    books: [{ id: 'repaired' }],
    logs: [{ id: 'repaired-log' }],
  };
  beforeEach(async () => {
    const request = indexedDB.open(`orphan-cleanup-${crypto.randomUUID()}`, 1);
    request.onupgradeneeded = () => {
      for (const [name, key] of [
        ['books', 'id'],
        ['readingLogs', 'id'],
        ['ebookFiles', 'bookId'],
        ['ebookMetadata', 'bookId'],
        ['audiobookMetadata', 'bookId'],
        ['bookCovers', 'bookId'],
        ['readingAnnotations', 'id'],
      ])
        request.result.createObjectStore(name, { keyPath: key });
      request.result
        .createObjectStore('audiobookFiles', { keyPath: 'id' })
        .createIndex('by_bookId', 'bookId');
    };
    db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await Promise.all([
      idbPutMany(db, 'books', [{ id: 'live' }, { id: 'repaired', value: 'before' }]),
      idbPutMany(db, 'ebookFiles', [{ bookId: 'lost' }, { bookId: 'live' }]),
      idbPutMany(db, 'ebookMetadata', [{ bookId: 'lost' }]),
      idbPutMany(db, 'audiobookFiles', [
        { id: 'track1', bookId: 'lost' },
        { id: 'track2', bookId: 'lost' },
      ]),
      idbPutMany(db, 'audiobookMetadata', [{ bookId: 'lost' }]),
      idbPutMany(db, 'bookCovers', [{ bookId: 'lost' }]),
      idbPutMany(db, 'readingAnnotations', [
        { id: 'annotation', bookId: 'lost' },
        { id: 'moved', bookId: 'live' },
      ]),
    ]);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    db.close();
  });

  it('removes all orphan stores together, keeps newly owned records and retains moved annotations', async () => {
    const result = await commitOrphanCleanup(async () => db, plan);
    expect(result).toEqual({
      ebookIds: ['lost'],
      audiobookIds: ['lost'],
      coverIds: ['lost'],
      annotationIds: ['annotation'],
      protectedBookIds: ['live'],
    });
    for (const [store, key] of [
      ['ebookFiles', 'lost'],
      ['ebookMetadata', 'lost'],
      ['audiobookFiles', 'track1'],
      ['audiobookFiles', 'track2'],
      ['audiobookMetadata', 'lost'],
      ['bookCovers', 'lost'],
      ['readingAnnotations', 'annotation'],
    ]) {
      expect(await idbGet(db, store, key)).toBeNull();
    }
    expect(await idbGet(db, 'ebookFiles', 'live')).toEqual({ bookId: 'live' });
    expect(await idbGet(db, 'readingAnnotations', 'moved')).toEqual({
      id: 'moved',
      bookId: 'live',
    });
    expect(await idbGet(db, 'books', 'repaired')).toEqual({ id: 'repaired' });
    expect(await idbGet(db, 'readingLogs', 'repaired-log')).toEqual({ id: 'repaired-log' });
  });

  it('rolls back all writes and removals when the transaction aborts', async () => {
    const originalDelete = IDBObjectStore.prototype.delete;
    vi.spyOn(IDBObjectStore.prototype, 'delete').mockImplementation(function (
      this: IDBObjectStore,
      key
    ) {
      const request = originalDelete.call(this, key);
      if (this.name === 'bookCovers') this.transaction.abort();
      return request;
    });
    expect(await commitOrphanCleanup(async () => db, { ...plan, annotations: [] })).toBeNull();
    expect(await idbGet(db, 'books', 'repaired')).toEqual({ id: 'repaired', value: 'before' });
    expect(await idbGet(db, 'readingLogs', 'repaired-log')).toBeNull();
    expect(await idbGet(db, 'ebookFiles', 'lost')).toEqual({ bookId: 'lost' });
    expect(await idbGet(db, 'audiobookMetadata', 'lost')).toEqual({ bookId: 'lost' });
    expect(await idbGet(db, 'bookCovers', 'lost')).toEqual({ bookId: 'lost' });
  });
});
