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
    id: 'b-active',
    title: 'Libro Activo 28A',
    author: 'Autora Uno',
    totalPages: 320,
    currentPage: 120,
    status: 'reading',
    format: 'Físico',
    series: { id: 'saga-28a', name: 'Saga 28A', volumeNumber: 1 },
    seriesInfo: { seriesName: 'Saga 28A', orderInSeries: 1 },
    createdAt: '2026-04-01T10:00:00.000Z',
    updatedAt: '2026-04-10T10:00:00.000Z',
  },
  {
    id: 'b-discarded',
    title: 'Libro Descartado 28A',
    author: 'Autor Dos',
    totalPages: 450,
    currentPage: 0,
    status: 'discarded',
    discardReason: 'No encaja',
    createdAt: '2026-04-02T10:00:00.000Z',
    updatedAt: '2026-04-11T10:00:00.000Z',
  },
];

for (const viewport of [
  { name: 'mobile-375', width: 375, height: 667 },
  { name: 'desktop-1280', width: 1280, height: 800 },
]) {
  test.describe(`Phase 28A UI polish & About (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('verifies zero horizontal overflow across key routes and trademark disclaimers', async ({
      page,
    }) => {
      await seedBooks(page, '/books', SAMPLE_BOOKS);

      // /books: discarded book appears in "All" with count & badge
      await expect(page.locator('main').getByText('Libro Activo 28A')).toBeVisible();
      await expect(page.locator('main').getByText('Libro Descartado 28A')).toBeVisible();
      await assertNoHorizontalOverflow(page);

      // /stats: discarded book remains excluded
      await page.goto('/stats');
      await expect(page.getByText('Libro Descartado 28A')).toBeHidden();
      await assertNoHorizontalOverflow(page);

      // /series
      await page.goto('/series');
      await expect(page.getByText('Saga 28A')).toBeVisible();
      await assertNoHorizontalOverflow(page);

      // /settings?tab=catalog
      await page.goto('/settings?tab=catalog');
      await assertNoHorizontalOverflow(page);

      // /settings?tab=data + trademark disclaimer
      await page.goto('/settings?tab=data');
      await expect(page.getByTestId('external-trademark-disclaimer')).toBeVisible();
      await assertNoHorizontalOverflow(page);

      // /about: author card, local avatar, 6 OSS links, trademark disclaimer
      await page.goto('/about');
      await expect(page.getByTestId('about-author-avatar-frame').locator('img')).toBeVisible();
      const ossSection = page.getByTestId('about-oss-section');
      await expect(ossSection).toBeVisible();
      await expect(ossSection.locator('a')).toHaveCount(6);
      await expect(page.getByTestId('about-feedback-link')).toBeVisible();
      await expect(page.getByTestId('about-trademark-disclaimer')).toBeVisible();
      await assertNoHorizontalOverflow(page);
    });

    test('verifies UiSelect viewport bounds, filter modals, and BookDetailModal Lend CTA row', async ({
      page,
    }) => {
      await seedBooks(page, '/books', SAMPLE_BOOKS);

      // Open UiSelect without clipping outside viewport
      if (viewport.width <= 375) {
        await page.locator('#catalog-mobile-status-select').click();
        const listbox = page.locator('#catalog-mobile-status-select-listbox');
        await expect(listbox).toBeVisible();
        const box = await listbox.boundingBox();
        expect(box).not.toBeNull();
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(viewport.height);
        await page.keyboard.press('Escape');
      } else {
        await page.locator('#catalog-sort-select').click();
        const listbox = page.locator('#catalog-sort-select-listbox');
        await expect(listbox).toBeVisible();
        const box = await listbox.boundingBox();
        expect(box).not.toBeNull();
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(viewport.height);
        await page.keyboard.press('Escape');
      }

      // Open CatalogAdvancedFiltersModal
      await page.getByRole('button', { name: 'Abrir filtros avanzados' }).click();
      await expect(page.getByRole('dialog', { name: 'Filtros avanzados' })).toBeVisible();
      await assertNoHorizontalOverflow(page);
      await page.keyboard.press('Escape');

      // Open SeriesAdvancedFiltersModal
      await page.goto('/series');
      await page.getByRole('button', { name: 'Abrir filtros avanzados de sagas' }).click();
      await expect(page.getByRole('dialog', { name: 'Filtros avanzados de sagas' })).toBeVisible();
      await assertNoHorizontalOverflow(page);
      await page.keyboard.press('Escape');

      // Verify BookDetailModal Lend CTA sits inline inside secondary actions row
      await page.goto('/books');
      await page.getByRole('button', { name: 'Ver detalles: Libro Activo 28A' }).first().click();
      const secondaryActions = page.getByTestId('detail-secondary-actions');
      await expect(secondaryActions).toBeVisible();
      await expect(secondaryActions.getByTestId('detail-lend-book-btn')).toBeVisible();
      await assertNoHorizontalOverflow(page);
    });
  });
}
