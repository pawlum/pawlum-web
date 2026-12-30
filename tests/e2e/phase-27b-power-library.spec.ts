import { expect, Page, test } from '@playwright/test';
import { Book } from '../../src/app/domain/books/models/book.model';

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth > doc.clientWidth;
  });
  expect(overflow).toBe(false);
}

async function seedBooksInIndexedDb(
  page: Page,
  books: Book[],
  targetUrl = '/books'
): Promise<void> {
  await page.goto(targetUrl);
  await page.evaluate(async (bookList) => {
    return new Promise<void>((resolve, reject) => {
      const openReq = indexedDB.open('bookstackDB', 10);
      openReq.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        for (const storeName of ['books', 'readingLogs', 'seriesMetadata', 'readingAnnotations']) {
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
}

function makeSeedBook(overrides: Partial<Book> & { id: string; title: string }): Book {
  return {
    author: 'Frank Herbert',
    status: 'pending',
    totalPages: 400,
    currentPage: 0,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

test.describe('Phase 27B: Power Library (Rereads, Bulk Edit, Shelves, Lending & Portability)', () => {
  test('starts a reread, persists readHistory across reloads, and updates /stats', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    const currentYear = new Date().getFullYear();
    const book = makeSeedBook({
      id: 'e2e-reread-book',
      title: 'Dune Reread',
      status: 'completed',
      totalPages: 688,
      currentPage: 688,
      rating: 10,
      startDate: `${currentYear}-01-05`,
      endDate: `${currentYear}-01-20`,
    });

    await seedBooksInIndexedDb(page, [book], '/books');

    const rereadCard = page
      .getByRole('heading', { name: 'Ver detalles: Dune Reread', exact: true })
      .getByRole('button', { name: 'Ver detalles: Dune Reread', exact: true });
    await rereadCard.click();
    await expect(page.getByTestId('detail-start-reread-btn')).toBeVisible();
    await page.getByTestId('detail-start-reread-btn').click();

    await expect(page.getByTestId('detail-read-history-section')).toBeVisible();
    await expect(page.getByTestId('detail-read-history-count')).toContainText('1');

    // Reload and verify readHistory persists in IndexedDB
    await page.reload();
    await rereadCard.click();
    await expect(page.getByTestId('detail-read-history-section')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('detail-read-history-count')).toContainText('1');

    // Verify /stats reflects historical completed read count
    await page.goto('/stats');
    await expect(page.locator('main')).toContainText('1');
  });

  test('multi-selects books on 375px mobile, bulk-assigns shelf and status with zero overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });

    const books: Book[] = [
      makeSeedBook({ id: 'e2e-bulk-1', title: 'Bulk Book Alpha', status: 'pending' }),
      makeSeedBook({ id: 'e2e-bulk-2', title: 'Bulk Book Beta', status: 'pending' }),
    ];

    await seedBooksInIndexedDb(page, books, '/books');

    await page.getByTestId('catalog-selection-mode-toggle').click();
    await expect(page.getByTestId('catalog-bulk-action-bar')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.getByTestId('bulk-select-all-visible').click();
    await expect(page.getByTestId('bulk-selected-count')).toContainText('2');

    // Bulk-assign custom shelf
    await page.getByTestId('bulk-action-shelf').click();
    await expect(page.getByTestId('bulk-shelf-panel')).toBeVisible();
    await page.locator('#bulk-shelf-input').fill('Favorites');
    await page.getByTestId('bulk-shelf-submit').click();

    // Bulk-assign status
    await page.getByTestId('bulk-action-status').click();
    await expect(page.getByTestId('bulk-status-panel')).toBeVisible();
    await page.getByTestId('bulk-status-option-completed').click();

    await assertNoHorizontalOverflow(page);
    await page.getByTestId('bulk-done-button').click();

    // Reload and verify ACID persistence on BookDetailModal
    await page.reload();
    await page.getByText('Bulk Book Alpha').first().click();
    await expect(page.getByTestId('detail-shelves-list')).toContainText('Favorites');
  });

  test('lends a book, filters by Currently lent, verifies card badge, and marks returned in 1 click', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    const books: Book[] = [
      makeSeedBook({
        id: 'e2e-loan-1',
        title: 'Lent Book One',
        status: 'completed',
        currentPage: 400,
      }),
      makeSeedBook({ id: 'e2e-loan-2', title: 'Shelf Book Two', status: 'pending' }),
    ];

    await seedBooksInIndexedDb(page, books, '/books');

    await page.getByText('Lent Book One').first().click();
    await page.getByTestId('detail-lend-book-btn').click();
    await expect(page.getByTestId('detail-lend-form')).toBeVisible();

    await page.locator('#detail-lend-borrower').fill('Elena');
    await page.getByTestId('detail-save-loan-btn').click();

    await expect(page.getByTestId('detail-loan-banner')).toContainText('Elena');

    // Close detail modal via Escape and verify card badge
    await page.keyboard.press('Escape');
    await expect(
      page.locator(
        '[data-testid="grid-lent-pill"], [data-testid="detailed-lent-pill"], [data-testid="compact-lent-pill"]'
      )
    ).toBeVisible();

    // Open Advanced Filters modal and enable "Currently lent"
    await page.getByRole('button', { name: /filtros avanzados|advanced filters/i }).click();
    await page.locator('#advanced-filters-lent-only').check();
    await page.keyboard.press('Escape');

    await expect(page.getByText('Lent Book One')).toBeVisible();
    await expect(page.getByText('Shelf Book Two')).toBeHidden();

    // Mark as returned in 1 click
    await page.getByText('Lent Book One').first().click();
    await page.getByTestId('detail-mark-returned-btn').click();
    await expect(page.getByTestId('detail-loan-banner')).toBeHidden();
  });

  test('preserves readHistory, shelves, and loan across .ZIP backup export and import', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    const richBook = makeSeedBook({
      id: 'e2e-zip-27b',
      title: 'Portability Saga',
      status: 'reading',
      currentPage: 150,
      shelves: ['Favorites', 'Sci-Fi'],
      loan: {
        borrower: 'Marcos',
        lentDate: '2026-04-05',
        notes: 'First edition',
      },
      readHistory: [
        {
          id: 'rh-zip-1',
          startDate: '2024-03-01',
          finishDate: '2024-03-18',
          rating: 9,
          notes: 'Great reread',
        },
      ],
    });

    await seedBooksInIndexedDb(page, [richBook], '/settings?tab=data');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-zip-btn').click(),
    ]);
    const zipPath = await download.path();
    expect(zipPath).toBeTruthy();

    // Clear library before re-importing
    await seedBooksInIndexedDb(page, [], '/settings?tab=data');

    await page.getByTestId('import-file-input').setInputFiles(zipPath!);
    await expect(page.getByTestId('import-preview-panel')).toBeVisible();
    await page.getByTestId('import-mode-overwrite').click();
    await page.getByTestId('confirm-import-btn').click();
    await expect(page.getByTestId('portability-status-banner')).toBeVisible();

    await page.goto('/books');
    await page.locator('main').getByText('Portability Saga').first().click();
    await expect(page.getByTestId('detail-shelves-list')).toContainText('Favorites');
    await expect(page.getByTestId('detail-loan-banner')).toContainText('Marcos');
    await expect(page.getByTestId('detail-read-history-section')).toBeVisible();
    await expect(page.getByTestId('detail-read-history-count')).toContainText('1');
  });
});
