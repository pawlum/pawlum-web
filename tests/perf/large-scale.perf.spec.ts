import { expect, test } from '@playwright/test';
import { Book, ReadingLog } from '../../src/app/domain/books/models/book.model';

const SEED_BOOK_COUNT = 1_500;
const SEED_LOG_COUNT = 3_000;

function generateSeedData(
  bookCount: number,
  logCount: number
): {
  books: Book[];
  logs: ReadingLog[];
} {
  const statuses: Book['status'][] = ['completed', 'reading', 'pending', 'abandoned'];
  const formats = ['Físico', 'Ebook', 'Audiolibro'] as const;
  const genres = ['Fantasía', 'Ciencia ficción', 'Historia', 'Ensayo', 'Clásicos'] as const;

  const books: Book[] = [];
  for (let i = 0; i < bookCount; i += 1) {
    const status = statuses[i % statuses.length];
    const totalPages = 200 + ((i * 29) % 600);
    const currentPage =
      status === 'completed' ? totalPages : status === 'pending' ? 0 : Math.floor(totalPages / 2);
    const month = String((i % 12) + 1).padStart(2, '0');
    const day = String((i % 28) + 1).padStart(2, '0');
    const createdAt = `2025-${month}-${day}T10:00:00.000Z`;
    const sagaIdx = i % 120;

    books.push({
      id: `e2e-perf-book-${i}`,
      title: `Stress Library Volume ${i}`,
      author: `Author ${(i % 150) + 1}`,
      publisher: `Press ${(i % 30) + 1}`,
      publicationYear: 1990 + (i % 36),
      totalPages,
      currentPage,
      status,
      format: formats[i % formats.length],
      rating: status === 'completed' ? 4 : undefined,
      genre: [genres[i % genres.length]],
      series:
        i % 3 === 0
          ? {
              id: `e2e-saga-${sagaIdx}`,
              name: `Stress Saga ${sagaIdx}`,
              volumeNumber: (i % 10) + 1,
            }
          : undefined,
      startDate: status !== 'pending' ? `2025-${month}-01` : undefined,
      endDate: status === 'completed' ? `2025-${month}-${day}` : undefined,
      createdAt,
      updatedAt: createdAt,
    });
  }

  const logs: ReadingLog[] = [];
  for (let i = 0; i < logCount; i += 1) {
    const year = 2024 + (i % 3);
    const month = String((i % 12) + 1).padStart(2, '0');
    const day = String((i % 28) + 1).padStart(2, '0');
    const date = `${year}-${month}-${day}`;
    logs.push({
      id: `e2e-perf-log-${i}`,
      bookId: `e2e-perf-book-${i % bookCount}`,
      date,
      pagesRead: 15 + (i % 50),
      timeSpentMinutes: 20 + (i % 60),
      createdAt: `${date}T19:00:00.000Z`,
    });
  }

  return { books, logs };
}

test.describe('Opt-In Browser Performance & Large-Scale Stress Suite', () => {
  test(`renders /books, /stats, and /series smoothly with ${SEED_BOOK_COUNT} books and ${SEED_LOG_COUNT} logs`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    const { books, logs } = generateSeedData(SEED_BOOK_COUNT, SEED_LOG_COUNT);

    // Seed IndexedDB v10 on lightweight /about route before visiting heavy views
    await page.goto('/about');
    await page.evaluate(
      async ({ seedBooks, seedLogs }) => {
        await new Promise<void>((resolve, reject) => {
          const deleteReq = indexedDB.deleteDatabase('bookstackDB');
          deleteReq.onsuccess = () => resolve();
          deleteReq.onerror = () => reject(deleteReq.error);
          deleteReq.onblocked = () => reject(new Error('Database deletion blocked'));
        });

        await new Promise<void>((resolve, reject) => {
          const openReq = indexedDB.open('bookstackDB', 10);
          openReq.onupgradeneeded = (event) => {
            const db = (event.target as IDBOpenDBRequest).result;
            for (const storeName of ['books', 'readingLogs', 'seriesMetadata']) {
              if (!db.objectStoreNames.contains(storeName)) {
                db.createObjectStore(storeName, { keyPath: 'id' });
              }
            }
            const tx = (event.target as IDBOpenDBRequest).transaction;
            if (tx) {
              const booksStore = tx.objectStore('books');
              if (!booksStore.indexNames.contains('by_status')) {
                booksStore.createIndex('by_status', 'status', { unique: false });
              }
              const logsStore = tx.objectStore('readingLogs');
              if (!logsStore.indexNames.contains('by_bookId')) {
                logsStore.createIndex('by_bookId', 'bookId', { unique: false });
              }
              if (!logsStore.indexNames.contains('by_date')) {
                logsStore.createIndex('by_date', 'date', { unique: false });
              }
            }
            for (const storeName of ['ebookFiles', 'ebookMetadata', 'bookCovers']) {
              if (!db.objectStoreNames.contains(storeName)) {
                db.createObjectStore(storeName, { keyPath: 'bookId' });
              }
            }
            const annotations = db.createObjectStore('readingAnnotations', { keyPath: 'id' });
            annotations.createIndex('by_bookId', 'bookId');
            annotations.createIndex('by_type', 'type');
            const cache = db.createObjectStore('metadataCache', { keyPath: 'key' });
            cache.createIndex('by_expiresAt', 'expiresAt');
            cache.createIndex('by_lastAccessedAt', 'lastAccessedAt');
            db.createObjectStore('settingsHandles', { keyPath: 'id' });
            const audio = db.createObjectStore('audiobookFiles', { keyPath: 'id' });
            audio.createIndex('by_bookId', 'bookId');
            db.createObjectStore('audiobookMetadata', { keyPath: 'bookId' });
          };
          openReq.onerror = () => reject(openReq.error);
          openReq.onsuccess = () => {
            const db = openReq.result;
            const tx = db.transaction(['books', 'readingLogs'], 'readwrite');
            const bookStore = tx.objectStore('books');
            for (const book of seedBooks) {
              bookStore.put(book);
            }
            const logStore = tx.objectStore('readingLogs');
            for (const log of seedLogs) {
              logStore.put(log);
            }
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        });
      },
      { seedBooks: books, seedLogs: logs }
    );

    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');

    // 1. Measure /books initial load + progressive windowing
    const booksStart = Date.now();
    await page.goto('/books', { waitUntil: 'domcontentloaded' });
    await expect(
      page.locator('app-book-grid-card, app-book-detailed-card, app-book-compact-row').first()
    ).toBeVisible({
      timeout: 15_000,
    });
    const booksLoadMs = Date.now() - booksStart;

    const initialRenderedCards = await page
      .locator('app-book-grid-card, app-book-detailed-card, app-book-compact-row')
      .count();

    // Progressive windowing MUST keep initial mounted DOM cards bounded (not all 1,500)
    expect(initialRenderedCards).toBeGreaterThan(0);
    expect(initialRenderedCards).toBeLessThanOrEqual(72);

    const booksMetrics = await cdp.send('Performance.getMetrics');
    const booksHeapMb =
      (booksMetrics.metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0) / (1024 * 1024);
    const booksDomNodes = booksMetrics.metrics.find((m) => m.name === 'Nodes')?.value ?? 0;

    console.info(
      `[e2e-perf] /books (${SEED_BOOK_COUNT} books): load=${booksLoadMs}ms, renderedCards=${initialRenderedCards}, domNodes=${booksDomNodes}, heap=${booksHeapMb.toFixed(1)}MB`
    );

    expect(booksDomNodes).toBeGreaterThan(0);
    expect(booksDomNodes).toBeLessThanOrEqual(4_500);

    // 2. Interactive search responsiveness
    const searchInput = page.locator('#catalog-search-input, input[type="search"]').first();
    await expect(searchInput).toBeVisible();
    const searchStart = Date.now();
    await searchInput.fill('Stress Library Volume 1499');
    await expect(page.getByText('Stress Library Volume 1499')).toBeVisible({ timeout: 5_000 });
    const searchMs = Date.now() - searchStart;
    console.info(`[e2e-perf] /books search filter: ${searchMs}ms`);
    await searchInput.fill('');

    // 3. Measure /stats with 1,500 books + 3,000 logs
    const statsStart = Date.now();
    await page.goto('/stats', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toBeVisible();
    await page.waitForTimeout(300);
    const statsLoadMs = Date.now() - statsStart;
    const statsMetrics = await cdp.send('Performance.getMetrics');
    const statsHeapMb =
      (statsMetrics.metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0) / (1024 * 1024);
    console.info(`[e2e-perf] /stats: load=${statsLoadMs}ms, heap=${statsHeapMb.toFixed(1)}MB`);

    // 4. Measure /series with 120 sagas
    const seriesStart = Date.now();
    await page.goto('/series', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('app-saga-bento-card').first()).toBeVisible({ timeout: 15_000 });
    const seriesLoadMs = Date.now() - seriesStart;
    const seriesDomNodes = (await cdp.send('Performance.getMetrics')).metrics.find(
      (m) => m.name === 'Nodes'
    )?.value;
    console.info(`[e2e-perf] /series: load=${seriesLoadMs}ms, domNodes=${seriesDomNodes ?? 'n/a'}`);

    expect(seriesDomNodes).toBeDefined();
    expect(seriesDomNodes!).toBeLessThanOrEqual(12_000);

    // Budget assertions (generous for quiet/low-power CPUs, strict against severe stalls)
    expect(booksLoadMs).toBeLessThan(10_000);
    expect(searchMs).toBeLessThan(2_000);
    expect(statsLoadMs).toBeLessThan(10_000);
    expect(seriesLoadMs).toBeLessThan(10_000);
    expect(consoleErrors).toEqual([]);
  });
});
