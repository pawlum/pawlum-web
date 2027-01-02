import { expect, Page, test } from '@playwright/test';
import { Book } from '../../src/app/domain/books/models/book.model';

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth > doc.clientWidth;
  });
  expect(overflow).toBe(false);
}

async function seedBooks(page: Page, route: string, books: Book[]): Promise<void> {
  await page.goto(route);
  await page.evaluate(async (bookList) => {
    return new Promise<void>((resolve, reject) => {
      const openReq = indexedDB.open('bookstackDB', 10);
      openReq.onupgradeneeded = (event) => {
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

const SAMPLE_BOOKS: Book[] = [
  {
    id: 'b-2026',
    title: 'El nombre del viento',
    author: 'Patrick Rothfuss',
    totalPages: 880,
    currentPage: 880,
    status: 'completed',
    format: 'Físico',
    rating: 5,
    startDate: '2026-01-05',
    endDate: '2026-02-12',
    synopsis: 'Una crónica épica de Kvothe.',
    createdAt: '2026-01-05T10:00:00.000Z',
    updatedAt: '2026-02-12T18:00:00.000Z',
  },
  {
    id: 'b-2024',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 600,
    currentPage: 600,
    status: 'completed',
    format: 'Digital',
    rating: 5,
    startDate: '2024-03-01',
    endDate: '2024-04-01',
    createdAt: '2024-03-01T10:00:00.000Z',
    updatedAt: '2024-04-01T18:00:00.000Z',
  },
];

test.describe('Phase 27C — Editorial Spatial UI & Custom Select', () => {
  for (const viewport of [
    { name: 'desktop', width: 1280, height: 800 },
    { name: 'mobile', width: 375, height: 812 },
  ]) {
    test(`UiSelectComponent replaces native selects and supports keyboard + dismissal (${viewport.name})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await seedBooks(page, '/books', SAMPLE_BOOKS);

      // No native <select> elements in /books toolbar
      await expect(page.locator('select')).toHaveCount(0);

      const sortTrigger = page.locator('#catalog-sort-select');
      await expect(sortTrigger).toBeVisible();
      await sortTrigger.click();

      const listbox = page.locator('#catalog-sort-select-listbox');
      await expect(listbox).toBeVisible();

      // Keyboard ArrowDown + Enter selects an option and closes
      await sortTrigger.press('ArrowDown');
      await sortTrigger.press('Enter');
      await expect(listbox).toBeHidden();

      // Re-open and dismiss with Escape
      await sortTrigger.click();
      await expect(listbox).toBeVisible();
      await sortTrigger.press('Escape');
      await expect(listbox).toBeHidden();

      // Re-open and dismiss with outside click
      await sortTrigger.click();
      await expect(listbox).toBeVisible();
      await page.locator('h1').first().click();
      await expect(listbox).toBeHidden();

      await assertNoHorizontalOverflow(page);
    });

    test(`/stats unified 4-option segmented period bar & action buttons (${viewport.name})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await seedBooks(page, '/stats', SAMPLE_BOOKS);

      const periodBar = page.getByTestId('analytics-period-bar');
      await expect(periodBar).toBeVisible();

      await expect(periodBar.getByTestId('period-btn-current-year')).toBeVisible();
      await expect(periodBar.getByTestId('period-btn-last-12-months')).toBeVisible();
      await expect(periodBar.getByTestId('period-btn-all-time')).toBeVisible();

      const yearSelect = periodBar.getByTestId('period-year-select');
      await expect(yearSelect).toBeVisible();

      // Select 2024 from the integrated 4th segment
      await yearSelect.click();
      const option2024 = page.locator(
        '#analytics-year-select-listbox [role="option"][data-value="2024"]'
      );
      await expect(option2024).toBeVisible();
      await option2024.click();

      await expect(yearSelect).toHaveClass(/bg-accent/);
      await expect(yearSelect).toHaveClass(/text-white/);

      await expect(page.getByTestId('analytics-customize-btn')).toBeVisible();
      await assertNoHorizontalOverflow(page);
    });

    test(`/settings?tab=data 2-row portability layout & symmetric icon (${viewport.name})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await seedBooks(page, '/settings?tab=data', SAMPLE_BOOKS);

      const exportPanel = page.locator('app-backup-export-panel');
      const importPanel = page.locator('app-backup-import-panel');
      await expect(exportPanel).toBeVisible();
      await expect(importPanel).toBeVisible();

      const exportBox = await exportPanel.boundingBox();
      const importBox = await importPanel.boundingBox();
      expect(exportBox).not.toBeNull();
      expect(importBox).not.toBeNull();
      // 2-row layout: Import panel sits cleanly below Export panel
      expect(importBox!.y).toBeGreaterThan(exportBox!.y + exportBox!.height - 4);

      await assertNoHorizontalOverflow(page);
    });
  }

  test('BookDetailModal renders side-by-side cover+title on mobile (375px) and wide 2-column on desktop (1280px)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedBooks(page, '/books', SAMPLE_BOOKS);

    await page
      .getByRole('button', { name: 'Ver detalles: El nombre del viento', exact: true })
      .first()
      .click();
    const detailPanel = page.locator('app-book-detail-modal .modal-panel');
    await expect(detailPanel).toBeVisible();

    const titleEl = detailPanel.locator('h2').first();
    const titleBox = await titleEl.boundingBox();
    expect(titleBox).not.toBeNull();
    // Side-by-side header on mobile: title starts to the right of the cover (x > 110)
    expect(titleBox!.x).toBeGreaterThan(100);
    await assertNoHorizontalOverflow(page);

    // Switch to 1280px desktop and verify wide max-w-5xl panel
    await page.setViewportSize({ width: 1280, height: 800 });
    const panelBox = await detailPanel.boundingBox();
    expect(panelBox).not.toBeNull();
    expect(panelBox!.width).toBeGreaterThan(800);
    await assertNoHorizontalOverflow(page);
  });

  test('BookCreateModal renders wide 2-column layout on desktop (1280px) and zero overflow on mobile (375px)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedBooks(page, '/books', SAMPLE_BOOKS);

    await page.getByRole('button', { name: 'Crear nuevo libro', exact: true }).first().click();
    const dialogPanel = page.locator('app-book-create-modal .modal-panel');
    await expect(dialogPanel).toBeVisible();

    const desktopBox = await dialogPanel.boundingBox();
    expect(desktopBox).not.toBeNull();
    expect(desktopBox!.width).toBeGreaterThan(720);
    await assertNoHorizontalOverflow(page);

    await page.setViewportSize({ width: 375, height: 812 });
    await assertNoHorizontalOverflow(page);
  });
});
