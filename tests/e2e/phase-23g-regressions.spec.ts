import { expect, test } from '@playwright/test';
import { Book } from '../../src/app/domain/books/models/book.model';

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test.describe('Phase 23G Regressions: CoverBlob LRU Stability & /stats idb-cover:// Resolution', () => {
  test.beforeEach(async ({ page }) => {
    // Fixtures cover the first quarter; keep their dates in the past throughout the year.
    await page.clock.setFixedTime(new Date(new Date().getFullYear(), 5, 15, 12));
  });

  test('resolves idb-cover:// covers inside /stats Top Books and Personal Records widgets', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    const currentYear = new Date().getFullYear();
    const book: Book = {
      id: 'stats-idb-cover-book',
      title: 'El Camino de los Reyes',
      author: 'Brandon Sanderson',
      format: 'Físico',
      status: 'completed',
      currentPage: 1200,
      totalPages: 1200,
      rating: 10,
      publicationYear: 2010,
      coverUrl: 'idb-cover://stats-idb-cover-book',
      startDate: `${currentYear}-01-05`,
      endDate: `${currentYear}-02-10`,
      createdAt: `${currentYear}-01-05T10:00:00.000Z`,
      updatedAt: `${currentYear}-02-10T10:00:00.000Z`,
    };

    await page.goto('/stats');
    await page.evaluate(
      async ({ seededBook, pngBase64 }) => {
        const bytes = Uint8Array.from(atob(pngBase64), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: 'image/png' });

        await new Promise<void>((resolve, reject) => {
          const req = indexedDB.open('bookstackDB', 10);
          req.onupgradeneeded = (event) => {
            const db = (event.target as IDBOpenDBRequest).result;
            for (const storeName of ['books', 'readingLogs', 'seriesMetadata']) {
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
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction(['books', 'bookCovers'], 'readwrite');
            tx.objectStore('books').put(seededBook);
            tx.objectStore('bookCovers').put({
              bookId: seededBook.id,
              blob,
              mimeType: 'image/png',
              sizeBytes: blob.size,
              updatedAt: seededBook.updatedAt,
            });
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        });
      },
      { seededBook: book, pngBase64: TINY_PNG_BASE64 }
    );

    await page.reload();

    // Scroll in steps so @defer (on viewport) widgets hydrate as page height expands
    const topBookRow = page.getByTestId('top-book-row-longest-0');
    for (let step = 0; step < 8; step += 1) {
      if (await topBookRow.isVisible().catch(() => false)) {
        break;
      }
      await page.evaluate(() => window.scrollBy(0, 600));
      await page.waitForTimeout(150);
    }
    await expect(topBookRow).toBeVisible({ timeout: 10_000 });
    await topBookRow.scrollIntoViewIfNeeded();

    const topBookImg = topBookRow.locator('img').first();
    await expect(topBookImg).toBeVisible();
    await expect
      .poll(async () =>
        topBookImg.evaluate((img: HTMLImageElement) => ({
          complete: img.complete,
          naturalWidth: img.naturalWidth,
          src: img.currentSrc || img.src,
        }))
      )
      .toMatchObject({ complete: true, naturalWidth: 1 });
    expect(await topBookImg.getAttribute('src')).toMatch(/^blob:/);

    const recordsImg = page.locator('app-personal-records-widget img').first();
    await recordsImg.scrollIntoViewIfNeeded();
    await expect(recordsImg).toBeVisible();
    await expect
      .poll(async () =>
        recordsImg.evaluate((img: HTMLImageElement) => ({
          complete: img.complete,
          naturalWidth: img.naturalWidth,
          src: img.currentSrc || img.src,
        }))
      )
      .toMatchObject({ complete: true, naturalWidth: 1 });
    expect(await recordsImg.getAttribute('src')).toMatch(/^blob:/);
  });

  test('keeps >250 mounted idb-cover:// covers stable without LRU flickering on /books scroll', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    const totalBooks = 265;
    const books: Book[] = Array.from({ length: totalBooks }, (_, i) => ({
      id: `lru-book-${i}`,
      title: `Libro Estable ${String(i).padStart(3, '0')}`,
      author: 'Autor Test',
      format: 'Físico',
      status: 'completed',
      currentPage: 200,
      totalPages: 200,
      coverUrl: `idb-cover://lru-book-${i}`,
      createdAt: `2026-01-01T00:00:${String(i % 60).padStart(2, '0')}.000Z`,
      updatedAt: `2026-01-01T00:00:${String(i % 60).padStart(2, '0')}.000Z`,
    }));

    await page.goto('/books');
    await page.evaluate(
      async ({ seedBooks, pngBase64 }) => {
        const bytes = Uint8Array.from(atob(pngBase64), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: 'image/png' });

        await new Promise<void>((resolve, reject) => {
          const req = indexedDB.open('bookstackDB', 10);
          req.onupgradeneeded = (event) => {
            const db = (event.target as IDBOpenDBRequest).result;
            for (const storeName of ['books', 'readingLogs', 'seriesMetadata']) {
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
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction(['books', 'bookCovers'], 'readwrite');
            const bookStore = tx.objectStore('books');
            const coverStore = tx.objectStore('bookCovers');
            for (const item of seedBooks) {
              bookStore.put(item);
              coverStore.put({
                bookId: item.id,
                blob,
                mimeType: 'image/png',
                sizeBytes: blob.size,
                updatedAt: item.updatedAt,
              });
            }
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        });
      },
      { seedBooks: books, pngBase64: TINY_PNG_BASE64 }
    );

    await page.reload();
    const cardsLocator = page.locator(
      'app-book-grid-card, app-book-detailed-card, app-book-compact-row'
    );
    await expect(cardsLocator.first()).toBeVisible();

    // Scroll until all 265 cards (> MAX_OBJECT_URL_CACHE_ENTRIES = 250) are mounted
    for (let step = 0; step < 12; step += 1) {
      const count = await cardsLocator.count();
      if (count >= totalBooks) {
        break;
      }
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(120);
    }

    expect(await cardsLocator.count()).toBe(totalBooks);

    const firstImg = cardsLocator.first().locator('img');
    const lastImg = cardsLocator.last().locator('img');

    await expect
      .poll(
        async () => {
          const [firstState, lastState] = await Promise.all([
            firstImg.evaluate((img: HTMLImageElement) => ({
              complete: img.complete,
              naturalWidth: img.naturalWidth,
              src: img.getAttribute('src') ?? '',
            })),
            lastImg.evaluate((img: HTMLImageElement) => ({
              complete: img.complete,
              naturalWidth: img.naturalWidth,
              src: img.getAttribute('src') ?? '',
            })),
          ]);
          return (
            firstState.complete &&
            firstState.naturalWidth === 1 &&
            firstState.src.startsWith('blob:') &&
            lastState.complete &&
            lastState.naturalWidth === 1 &&
            lastState.src.startsWith('blob:')
          );
        },
        { timeout: 10_000 }
      )
      .toBe(true);

    // Ensure zero thrashing/flicker after settling for 300ms
    await page.waitForTimeout(300);
    expect(await firstImg.getAttribute('src')).toMatch(/^blob:/);
    expect(await lastImg.getAttribute('src')).toMatch(/^blob:/);
  });
});
