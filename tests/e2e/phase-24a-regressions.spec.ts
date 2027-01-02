import { expect, Page, test } from '@playwright/test';
import { Book, ReadingLog } from '../../src/app/domain/books/models/book.model';

async function seedIndexedDb(page: Page, books: Book[], logs: ReadingLog[] = []): Promise<void> {
  await page.evaluate(
    async ({ seededBooks, seededLogs }) => {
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
          const tx = db.transaction(['books', 'readingLogs'], 'readwrite');
          const booksStore = tx.objectStore('books');
          const logsStore = tx.objectStore('readingLogs');
          booksStore.clear();
          logsStore.clear();
          for (const book of seededBooks) {
            booksStore.put(book);
          }
          for (const log of seededLogs) {
            logsStore.put(log);
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    },
    { seededBooks: books, seededLogs: logs }
  );
}

async function scrollToVisibleTestId(page: Page, testId: string) {
  const locator = page.getByTestId(testId);
  if (!(await locator.isVisible().catch(() => false))) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(100);
  }
  for (let step = 0; step < 12; step += 1) {
    if (await locator.isVisible().catch(() => false)) {
      break;
    }
    await page.evaluate(() => window.scrollBy(0, 600));
    await page.waitForTimeout(150);
  }
  await expect(locator).toBeVisible({ timeout: 10_000 });
  await locator.scrollIntoViewIfNeeded();
  return locator;
}

test.describe('Phase 24A Regressions', () => {
  test.beforeEach(async ({ page }) => {
    // Fixtures cover the first quarter; keep their dates in the past throughout the year.
    await page.clock.setFixedTime(new Date(new Date().getFullYear(), 5, 15, 12));
  });

  test('keeps tablet theme toggle strictly within viewport bounds across 768px, 820px, and 1024px', async ({
    page,
  }) => {
    const viewports = [
      { width: 768, height: 1024 },
      { width: 820, height: 1180 },
      { width: 1024, height: 768 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.goto('/');
      const sidebar = page.locator('aside.dock-shell-vertical');
      await expect(sidebar).toBeVisible();

      const themeToggle = sidebar.getByRole('button', { name: /Cambiar a tema/i }).first();
      await expect(themeToggle).toBeVisible();

      const box = await themeToggle.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
        expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
      }

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasHorizontalOverflow).toBe(false);
    }
  });

  test('keeps Dashboard (/) and /stats annual pages in exact hybrid parity', async ({ page }) => {
    const currentYear = new Date().getFullYear();
    const books: Book[] = [
      {
        id: 'parity-completed-no-logs',
        title: 'Completed Without Logs',
        author: 'Author A',
        format: 'Físico',
        status: 'completed',
        currentPage: 420,
        totalPages: 420,
        startDate: `${currentYear}-01-10`,
        endDate: `${currentYear}-02-10`,
        createdAt: `${currentYear}-01-10T10:00:00.000Z`,
        updatedAt: `${currentYear}-02-10T10:00:00.000Z`,
      },
      {
        id: 'parity-reading-with-log',
        title: 'Reading With Log',
        author: 'Author B',
        format: 'eBook',
        status: 'reading',
        currentPage: 150,
        totalPages: 500,
        startDate: `${currentYear}-03-01`,
        createdAt: `${currentYear}-03-01T10:00:00.000Z`,
        updatedAt: `${currentYear}-03-05T10:00:00.000Z`,
      },
    ];
    const logs: ReadingLog[] = [
      {
        id: 'parity-log-1',
        bookId: 'parity-reading-with-log',
        date: `${currentYear}-03-05`,
        pagesRead: 150,
        minutesRead: 90,
        createdAt: `${currentYear}-03-05T10:00:00.000Z`,
      },
    ];

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await seedIndexedDb(page, books, logs);
    await page.reload();

    const annualCard = page.locator('app-annual-goal-card');
    await expect(annualCard).toBeVisible();
    await expect(annualCard).toContainText('570 /');

    await page.goto('/stats');
    const pagesKpi = page.getByTestId('kpi-card-pages-read');
    await expect(pagesKpi).toBeVisible();
    await expect(pagesKpi).toContainText('570');
  });

  test('supports multi-format (Physical + eBook) in creation, /books filter, and /stats distribution', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');

    await page.getByRole('button', { name: 'Crear nuevo libro' }).click();
    await expect(page.locator('#create-modal-title')).toBeVisible();
    const dialog = page.locator('app-book-create-modal');

    await page.locator('#create-book-title').fill('Multi-Format Odyssey');
    await page.locator('#create-book-author').fill('Ada Lovelace');
    await page.locator('#create-book-total-pages').fill('320');

    const physicalPill = dialog.getByTestId('format-pill-Físico');
    const ebookPill = dialog.getByTestId('format-pill-Ebook');
    if ((await physicalPill.getAttribute('aria-pressed')) !== 'true') {
      await physicalPill.click();
    }
    if ((await ebookPill.getAttribute('aria-pressed')) !== 'true') {
      await ebookPill.click();
    }
    await expect(physicalPill).toHaveAttribute('aria-pressed', 'true');
    await expect(ebookPill).toHaveAttribute('aria-pressed', 'true');

    await dialog.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Multi-Format Odyssey' })).toBeVisible();

    // Filter by Ebook -> matches
    await page.getByRole('button', { name: 'Abrir filtros avanzados' }).click();
    const filterModal = page.getByRole('dialog', { name: 'Filtros avanzados' });
    await expect(filterModal).toBeVisible();
    await filterModal.getByRole('button', { name: 'Ebook', exact: true }).click();
    await filterModal.getByRole('button', { name: /Ver 1 libro/i }).click();
    await expect(filterModal).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Multi-Format Odyssey' })).toBeVisible();

    // Clear and filter by Físico -> also matches
    await page.getByRole('button', { name: /Quitar filtro Formato/i }).click();
    await page.getByRole('button', { name: 'Abrir filtros avanzados' }).click();
    await expect(filterModal).toBeVisible();
    await filterModal.getByRole('button', { name: 'Físico', exact: true }).click();
    await filterModal.getByRole('button', { name: /Ver 1 libro/i }).click();
    await expect(filterModal).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Multi-Format Odyssey' })).toBeVisible();

    // Check /stats format distribution counts both formats
    await page.goto('/stats');
    const physicalLegend = await scrollToVisibleTestId(page, 'format-legend-item-physical');
    const ebookLegend = await scrollToVisibleTestId(page, 'format-legend-item-ebook');
    await expect(physicalLegend).toContainText('1');
    await expect(ebookLegend).toContainText('1');
  });

  test('verifies Hall of Fame scope/ties, enriched Heatmap drill-down, and Book/Saga shortcuts', async ({
    page,
  }) => {
    const currentYear = new Date().getFullYear();
    const books: Book[] = [
      {
        id: 'book-pending-long',
        title: 'Unread Tome',
        author: 'Giant Author',
        format: 'Físico',
        status: 'pending',
        currentPage: 0,
        totalPages: 1400,
        createdAt: `${currentYear}-01-02T10:00:00.000Z`,
        updatedAt: `${currentYear}-01-02T10:00:00.000Z`,
      },
      {
        id: 'book-ten-1',
        title: 'Masterpiece One',
        author: 'Author One',
        format: 'Físico',
        status: 'completed',
        currentPage: 300,
        totalPages: 300,
        rating: 10,
        series: { id: 'chronicles', name: 'Chronicles', volumeNumber: 1 },
        startDate: `${currentYear}-01-05`,
        endDate: `${currentYear}-01-15`,
        createdAt: `${currentYear}-01-05T10:00:00.000Z`,
        updatedAt: `${currentYear}-01-15T10:00:00.000Z`,
      },
      {
        id: 'book-ten-2',
        title: 'Masterpiece Two',
        author: 'Author Two',
        format: 'eBook',
        status: 'completed',
        currentPage: 350,
        totalPages: 350,
        rating: 10,
        series: { id: 'chronicles', name: 'Chronicles', volumeNumber: 2 },
        startDate: `${currentYear}-01-16`,
        endDate: `${currentYear}-01-20`,
        createdAt: `${currentYear}-01-16T10:00:00.000Z`,
        updatedAt: `${currentYear}-01-20T10:00:00.000Z`,
      },
    ];
    const logs: ReadingLog[] = [
      {
        id: 'heatmap-log-1',
        bookId: 'book-ten-1',
        date: `${currentYear}-02-10`,
        pagesRead: 85,
        minutesRead: 45,
        createdAt: `${currentYear}-02-10T10:00:00.000Z`,
      },
    ];

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/stats');
    await seedIndexedDb(page, books, logs);
    await page.reload();

    // 1. Hall of Fame scope: unread long book excluded in completed mode, shown in all-library mode
    const longestWidget = await scrollToVisibleTestId(page, 'top-longest-books-widget');
    await expect(longestWidget).not.toContainText('Unread Tome');
    await page.getByTestId('top-books-scope-all-longest').click();
    await expect(longestWidget).toContainText('Unread Tome');

    const longestRecordCard = await scrollToVisibleTestId(page, 'record-card-longest-book');
    await expect(longestRecordCard).not.toContainText('Unread Tome');
    await page.getByTestId('records-scope-all').click();
    await expect(longestRecordCard).toContainText('Unread Tome');

    // 2. Hall of Fame ties: Personal Records +1 tied badge opens drill-down with all tied 10/10 books
    const tiedBadge = await scrollToVisibleTestId(page, 'record-tied-badge-highest-rated');
    await expect(tiedBadge).toContainText('+1');
    await tiedBadge.click();
    const drilldownPanel = page.getByTestId('analytics-drilldown-panel');
    await expect(drilldownPanel).toBeVisible();
    await expect(drilldownPanel).toContainText('Masterpiece One');
    await expect(drilldownPanel).toContainText('Masterpiece Two');
    await page.keyboard.press('Escape');
    await expect(drilldownPanel).toBeHidden();

    // 3. Enriched Heatmap drill-down + Saga shortcut from modal
    const heatmapCell = await scrollToVisibleTestId(page, `heatmap-cell-${currentYear}-02-10`);
    await heatmapCell.click();
    await expect(drilldownPanel).toBeVisible();
    await expect(page.getByTestId('drilldown-date-summary')).toContainText('85');
    await expect(page.getByTestId('drilldown-book-context-pages-book-ten-1')).toContainText('85');

    await page.getByTestId('drilldown-saga-link-book-ten-1').click();
    await expect(page).toHaveURL(/\/series\?saga=chronicles/i);
    await expect(page.locator('app-saga-detail-modal .modal-panel')).toBeVisible();

    // 4. Direct Saga shortcut & Book shortcut from /stats
    await page.goto('/stats');
    const sagaLink = await scrollToVisibleTestId(page, 'saga-link-chronicles');
    await sagaLink.click();
    await expect(page).toHaveURL(/\/series\?saga=chronicles/i);
    await expect(page.locator('app-saga-detail-modal .modal-panel')).toBeVisible();

    await page.goto('/stats');
    const topRatedRow = await scrollToVisibleTestId(page, 'top-book-row-highest-rated-0');
    await topRatedRow.click();
    await expect(page.locator('app-book-detail-modal .modal-panel')).toBeVisible();
  });
});
