import { expect, Page, test } from '@playwright/test';
import { Book } from '../../src/app/domain/books/models/book.model';

const SEED_BOOKS: Book[] = [
  {
    id: 'p31-book-1',
    title: 'El nombre del viento',
    author: 'Patrick Rothfuss',
    status: 'completed',
    totalPages: 662,
    currentPage: 662,
    rating: 5,
    tags: ['fantasía'],
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-01-15T10:00:00.000Z',
  },
  {
    id: 'p31-book-2',
    title: 'Dune',
    author: 'Frank Herbert',
    status: 'reading',
    totalPages: 688,
    currentPage: 250,
    rating: 4,
    tags: ['ciencia ficción'],
    createdAt: '2026-02-01T10:00:00.000Z',
    updatedAt: '2026-02-05T10:00:00.000Z',
  },
];

interface MockFolderFileRecord {
  bytes: number[];
  lastModified: number;
  type: string;
}

declare global {
  interface Window {
    __mockFolderFiles?: Record<string, MockFolderFileRecord>;
    __mockFolderHandles?: Record<string, unknown>;
    showDirectoryPicker?: (options?: {
      id?: string;
      mode?: 'read' | 'readwrite';
    }) => Promise<unknown>;
  }
}

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth > doc.clientWidth;
  });
  expect(overflow).toBe(false);
}

async function installMockDirectoryPicker(page: Page, folderName = 'PawlumBackups'): Promise<void> {
  await page.addInitScript((name) => {
    const files: Record<string, { bytes: number[]; lastModified: number; type: string }> = {};
    const handles: Record<string, unknown> = {};
    window.__mockFolderFiles = files;
    window.__mockFolderHandles = handles;

    const toUint8 = (data: unknown): Uint8Array => {
      if (typeof data === 'string') {
        return new TextEncoder().encode(data);
      }
      if (data instanceof Uint8Array) {
        return data;
      }
      if (data instanceof ArrayBuffer) {
        return new Uint8Array(data);
      }
      if (ArrayBuffer.isView(data)) {
        return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      }
      return new Uint8Array(0);
    };

    const makeFileHandle = (fileName: string) => ({
      kind: 'file' as const,
      name: fileName,
      async getFile(): Promise<File> {
        const entry = files[fileName];
        if (!entry) {
          throw new DOMException(`File not found: ${fileName}`, 'NotFoundError');
        }
        const bytes = new Uint8Array(entry.bytes);
        return new File([bytes], fileName, {
          type: entry.type,
          lastModified: entry.lastModified,
        });
      },
      async createWritable() {
        const chunks: Uint8Array[] = [];
        return {
          async write(chunk: unknown) {
            chunks.push(toUint8(chunk));
          },
          async close() {
            const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
            const merged = new Uint8Array(total);
            let offset = 0;
            for (const c of chunks) {
              merged.set(c, offset);
              offset += c.byteLength;
            }
            files[fileName] = {
              bytes: Array.from(merged),
              lastModified: Date.now(),
              type: fileName.endsWith('.json') ? 'application/json' : 'application/zip',
            };
          },
          async abort() {
            chunks.length = 0;
          },
        };
      },
    });

    const dirHandle = {
      kind: 'directory' as const,
      name,
      async queryPermission() {
        return 'granted' as const;
      },
      async requestPermission() {
        return 'granted' as const;
      },
      async getFileHandle(fileName: string, options?: { create?: boolean }) {
        if (!files[fileName] && !options?.create) {
          throw new DOMException(`File not found: ${fileName}`, 'NotFoundError');
        }
        return makeFileHandle(fileName);
      },
      async removeEntry(fileName: string) {
        if (!files[fileName]) {
          throw new DOMException(`File not found: ${fileName}`, 'NotFoundError');
        }
        delete files[fileName];
      },
      async *values() {
        for (const fileName of Object.keys(files)) {
          yield makeFileHandle(fileName);
        }
      },
    };

    // Intercept IDB settingsHandles store so non-native mock handles survive structured cloning
    const origPut = IDBObjectStore.prototype.put;
    const origGet = IDBObjectStore.prototype.get;
    const origDelete = IDBObjectStore.prototype.delete;
    const origClear = IDBObjectStore.prototype.clear;

    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      if (this.name === 'settingsHandles' && value && typeof value === 'object') {
        const record = value as { id: string; handle: unknown };
        handles[record.id] = record.handle;
        return origPut.call(this, { id: record.id, __mocked: true }, key);
      }
      return origPut.call(this, value, key);
    };

    IDBObjectStore.prototype.get = function (query: IDBValidKey | IDBKeyRange) {
      const req = origGet.call(this, query);
      if (this.name === 'settingsHandles') {
        const resultDesc = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'result');
        Object.defineProperty(req, 'result', {
          configurable: true,
          get() {
            const raw = resultDesc?.get?.call(this) as
              { id?: string; __mocked?: boolean } | undefined;
            if (raw && raw.__mocked && typeof raw.id === 'string' && handles[raw.id]) {
              return { id: raw.id, handle: handles[raw.id] };
            }
            return raw;
          },
        });
      }
      return req;
    };

    IDBObjectStore.prototype.delete = function (query: IDBValidKey | IDBKeyRange) {
      if (this.name === 'settingsHandles' && typeof query === 'string') {
        delete handles[query];
      }
      return origDelete.call(this, query);
    };

    IDBObjectStore.prototype.clear = function () {
      if (this.name === 'settingsHandles') {
        for (const k of Object.keys(handles)) {
          delete handles[k];
        }
      }
      return origClear.call(this);
    };

    window.showDirectoryPicker = async () => dirHandle;
  }, folderName);
}

async function seedBooksAndOpenDataTab(page: Page, books: Book[] = []): Promise<void> {
  await page.goto('/settings?tab=data');
  await page.evaluate(async (bookList) => {
    return new Promise<void>((resolve, reject) => {
      const openReq = indexedDB.open('bookstackDB', 10);
      openReq.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        for (const storeName of [
          'books',
          'readingLogs',
          'seriesMetadata',
          'readingAnnotations',
          'metadataCache',
          'settingsHandles',
        ]) {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, { keyPath: 'id' });
          }
        }
        for (const storeName of ['ebookFiles', 'ebookMetadata', 'bookCovers']) {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, { keyPath: 'bookId' });
          }
        }
      };
      openReq.onerror = () => reject(openReq.error);
      openReq.onsuccess = () => {
        const db = openReq.result;
        const storeNames = ['books', 'readingLogs', 'seriesMetadata'].filter((s) =>
          db.objectStoreNames.contains(s)
        );
        const tx = db.transaction(storeNames, 'readwrite');
        if (db.objectStoreNames.contains('books')) {
          const store = tx.objectStore('books');
          store.clear();
          for (const item of bookList) {
            store.put(item);
          }
        }
        if (db.objectStoreNames.contains('readingLogs')) {
          tx.objectStore('readingLogs').clear();
        }
        if (db.objectStoreNames.contains('seriesMetadata')) {
          tx.objectStore('seriesMetadata').clear();
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
    });
  }, books);
  await page.reload();
  await expect(page.locator('[data-setting-id="local-folder-sync"]')).toBeVisible();
}

test.describe('Phase 31: Local Folder Auto-Backup Sync', () => {
  test('links mocked folder, syncs both rolling and dated ZIP backups, restores into import workspace, and unlinks', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await installMockDirectoryPicker(page, 'PawlumBackups');
    await seedBooksAndOpenDataTab(page, SEED_BOOKS);

    // 1. Link folder
    await page.getByTestId('folder-sync-link-btn').click();
    await expect(page.getByTestId('folder-sync-folder-name')).toHaveText('PawlumBackups');
    await expect(page.getByTestId('folder-sync-permission-badge')).toContainText('Permiso activo');

    // 2. Switch strategy to 'both' via ui-select
    await page.getByTestId('folder-sync-strategy-select').click();
    await page.locator('[role="option"][data-value="both"]').click();
    await expect(page.getByTestId('folder-sync-max-snapshots-select')).toBeVisible();

    // 3. Sync now -> writes rolling + dated ZIP
    await page.getByTestId('folder-sync-now-btn').click();
    const today = new Date().toISOString().slice(0, 10);
    const expectedDatedName = `pawlum-backup-${today}.zip`;

    await expect
      .poll(async () => page.evaluate(() => Object.keys(window.__mockFolderFiles ?? {})))
      .toContain('pawlum-backup.zip');

    const writtenFiles = await page.evaluate(() => Object.keys(window.__mockFolderFiles ?? {}));
    expect(writtenFiles).toContain('pawlum-backup.zip');
    expect(writtenFiles).toContain(expectedDatedName);

    // Verify status banner / last sync timestamp updated
    const panel = page.locator('[data-setting-id="local-folder-sync"]');
    await expect(panel).not.toContainText('Última sincronización: Nunca');
    await expect(panel).toContainText(/Última sincronización:\s+\d/);

    // 4. Restore from folder -> opens <app-import-workspace> with 2 books preview
    await page.getByTestId('folder-sync-restore-btn').click();
    const previewPanel = page.getByTestId('import-preview-panel');
    await expect(previewPanel).toBeVisible();
    await expect(previewPanel.locator('dd').first()).toHaveText('2');

    // Cancel import preview so we can cleanly unlink
    await page.getByTestId('cancel-import-btn').click();
    await expect(previewPanel).toBeHidden();

    // 5. Unlink folder
    await page.getByTestId('folder-sync-unlink-btn').click();
    await expect(page.getByTestId('folder-sync-link-btn')).toBeVisible();
  });

  test('shows unsupported notice and working fallback ZIP download button when showDirectoryPicker is unavailable', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.addInitScript(() => {
      Object.defineProperty(window, 'showDirectoryPicker', {
        value: undefined,
        configurable: true,
        writable: true,
      });
    });

    await seedBooksAndOpenDataTab(page, SEED_BOOKS);

    await expect(page.getByTestId('folder-sync-unsupported-card')).toBeVisible();
    const fallbackBtn = page.getByTestId('folder-sync-fallback-download-btn');
    await expect(fallbackBtn).toBeVisible();
    await expect(fallbackBtn).toBeEnabled();

    const downloadPromise = page.waitForEvent('download');
    await fallbackBtn.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.zip$/i);
  });

  test('finds local-folder-sync via settings search for "carpeta"', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await installMockDirectoryPicker(page);
    await page.goto('/settings');

    const searchInput = page.getByTestId('settings-search-input');
    await searchInput.fill('carpeta');

    const resultBtn = page.getByTestId('settings-search-result-local-folder-sync');
    await expect(resultBtn).toBeVisible();
    await resultBtn.click();

    await expect(page.locator('[data-setting-id="local-folder-sync"]')).toBeVisible();
  });

  test('maintains zero horizontal overflow across 320px, 375px, 412px, and 1280px viewports', async ({
    page,
  }) => {
    await installMockDirectoryPicker(page, 'MyVeryLongSyncedBackupFolderName');
    await seedBooksAndOpenDataTab(page, SEED_BOOKS);
    await page.getByTestId('folder-sync-link-btn').click();
    await expect(page.getByTestId('folder-sync-folder-name')).toBeVisible();

    // Expand strategy to 'both' so maxSnapshots dropdown is also rendered
    await page.getByTestId('folder-sync-strategy-select').click();
    await page.locator('[role="option"][data-value="both"]').click();
    await expect(page.getByTestId('folder-sync-max-snapshots-select')).toBeVisible();

    const viewports = [
      { width: 320, height: 667 },
      { width: 375, height: 812 },
      { width: 412, height: 915 },
      { width: 1280, height: 800 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await assertNoHorizontalOverflow(page);
    }
  });
});
