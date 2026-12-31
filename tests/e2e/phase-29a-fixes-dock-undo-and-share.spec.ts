import { resolve } from 'node:path';
import { expect, Locator, Page, test } from '@playwright/test';
import { Book, ReadingLog } from '../../src/app/domain/books/models/book.model';
import { ReadingAnnotation } from '../../src/app/domain/books/models/reading-annotation.model';

const SAMPLE_EPUB_PATH = resolve(__dirname, 'fixtures/sample-book.epub');

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth > doc.clientWidth;
  });
  expect(overflow).toBe(false);
}

async function assertSymmetricRowWidths(container: Locator): Promise<void> {
  const rects = await container.evaluate((el) => {
    const buttons = Array.from(el.querySelectorAll('button')).filter(
      (btn) => btn.offsetParent !== null
    );
    return buttons.map((btn) => {
      const r = btn.getBoundingClientRect();
      return {
        top: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height),
        left: Math.round(r.left),
        right: Math.round(r.right),
      };
    });
  });

  expect(rects.length).toBeGreaterThan(0);

  // Every visible button meets WCAG 2.1 AA touch target height (>= 44px)
  for (const rect of rects) {
    expect(rect.height).toBeGreaterThanOrEqual(44);
  }

  // Group buttons by row (tolerance 4px) and assert symmetric widths within each row
  const rows: (typeof rects)[] = [];
  for (const rect of rects) {
    const matchingRow = rows.find((row) => Math.abs(row[0].top - rect.top) <= 4);
    if (matchingRow) {
      matchingRow.push(rect);
    } else {
      rows.push([rect]);
    }
  }

  for (const row of rows) {
    if (row.length >= 2) {
      const firstWidth = row[0].width;
      for (const rect of row) {
        expect(Math.abs(rect.width - firstWidth)).toBeLessThanOrEqual(2);
      }
    }
  }
}

async function seedLibrary(
  page: Page,
  route: string,
  books: Book[],
  logs: ReadingLog[] = [],
  annotations: ReadingAnnotation[] = []
): Promise<void> {
  await page.goto(route);
  await page.evaluate(
    async ({ bookList, logList, annotationList }) => {
      await new Promise<void>((resolve, reject) => {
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
          if (!db.objectStoreNames.contains('readingAnnotations')) {
            const store = db.createObjectStore('readingAnnotations', { keyPath: 'id' });
            store.createIndex('by_bookId', 'bookId', { unique: false });
            store.createIndex('by_type', 'type', { unique: false });
          }
          if (!db.objectStoreNames.contains('metadataCache')) {
            db.createObjectStore('metadataCache', { keyPath: 'key' });
          }
        };
        openReq.onerror = () => reject(openReq.error);
        openReq.onsuccess = () => {
          const db = openReq.result;
          const storeNames = ['books', 'readingLogs', 'readingAnnotations'].filter((s) =>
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
            const logStore = tx.objectStore('readingLogs');
            logStore.clear();
            for (const log of logList) {
              logStore.put(log);
            }
          }
          if (db.objectStoreNames.contains('readingAnnotations')) {
            const annStore = tx.objectStore('readingAnnotations');
            annStore.clear();
            for (const ann of annotationList) {
              annStore.put(ann);
            }
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            reject(tx.error);
          };
        };
      });
    },
    { bookList: books, logList: logs, annotationList: annotations }
  );
  await page.reload();
}

async function createBookWithSampleEpub(page: Page, totalPages = 300): Promise<void> {
  await page.goto('/books');
  await expect(page.getByText('No hay libros todavía.')).toBeVisible();

  await page.getByRole('button', { name: 'Crear nuevo libro' }).click();
  await expect(page.locator('#create-modal-title')).toBeVisible();
  await page.getByTestId('create-import-ebook-btn').click();

  const attachDialog = page.locator('app-ebook-attach-modal [role="dialog"]');
  await expect(attachDialog).toBeVisible();
  await attachDialog.locator('input[type="file"]').setInputFiles(SAMPLE_EPUB_PATH);
  await expect(attachDialog.getByTestId('ebook-selected-summary')).toBeVisible({ timeout: 15000 });

  await attachDialog.getByTestId('strategy-manual-physical').click();
  await attachDialog.getByTestId('manual-physical-pages-input').fill(String(totalPages));
  await attachDialog.getByTestId('ebook-attach-confirm').click();
  await expect(attachDialog).toBeHidden();

  await expect(page.locator('#create-book-title')).toHaveValue('El Nombre del Viento Ebook');
  await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
  await expect(page.locator('#create-modal-title')).toBeHidden();
}

const PHASE_29A_BOOKS: Book[] = [
  {
    id: 'b-29a-1',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 600,
    currentPage: 220,
    status: 'reading',
    format: 'physical',
    genres: ['Ciencia ficción'],
    tags: [],
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
    startDate: '2026-02-01',
    synopsis: 'Una épica de política, ecología y poder en Arrakis.',
  },
];

const PHASE_29A_LOGS: ReadingLog[] = [
  {
    id: 'log-29a-1',
    bookId: 'b-29a-1',
    date: '2026-03-01',
    pagesRead: 40,
    durationMinutes: 60,
    createdAt: '2026-03-01T10:00:00.000Z',
  },
];

const PHASE_29A_ANNOTATIONS: ReadingAnnotation[] = [
  {
    id: 'ann-29a-1',
    bookId: 'b-29a-1',
    type: 'quote',
    content: 'No debo tener miedo. El miedo es el asesino de la mente.',
    pageNumber: 42,
    createdAt: '2026-02-15T12:00:00.000Z',
    updatedAt: '2026-02-15T12:00:00.000Z',
  },
];

test.describe('Phase 29A: Storage Inspector, Dock Undo/Redo & Symmetric Share Modals', () => {
  test('renders readable ebook storage row with /books deep-link and zero overflow across viewports', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await createBookWithSampleEpub(page, 300);

    await page.goto('/settings?tab=data');
    await page.getByTestId('toggle-ebook-manager-btn').click();

    const row = page.locator('[data-testid^="ebook-storage-row-"]').first();
    await expect(row).toBeVisible();

    const bookLink = page.locator('[data-testid^="ebook-storage-book-link-"]').first();
    await expect(bookLink).toBeVisible();
    await expect(bookLink).toContainText('El Nombre del Viento Ebook');

    // Check readability and zero horizontal overflow on 320px, 375px, 1280px
    for (const width of [320, 375, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(bookLink).toBeVisible();
      await assertNoHorizontalOverflow(page);
      await expect
        .poll(async () => (await bookLink.boundingBox())?.width ?? 0)
        .toBeGreaterThan(100);
    }

    // Navigate via deep-link to /books?bookId=<id>
    await bookLink.click();
    await expect(page).toHaveURL(/\/books\?bookId=/);
  });

  test('renders flanking mobile undo/redo buttons beside dock in bottom and top positions with zero overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedLibrary(page, '/books', PHASE_29A_BOOKS, PHASE_29A_LOGS);

    // Perform an undoable mutation so mobile Undo/Redo buttons appear
    await page.getByTestId('top-header-add-book-btn').click();
    await page.locator('#create-book-title').fill('El Imperio Final');
    await page.locator('#create-book-author').fill('Brandon Sanderson');
    await page.locator('#create-book-total-pages').fill('541');
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();

    const wrapper = page.getByTestId('mobile-dock-flank-wrapper');
    const undoBtn = page.getByTestId('mobile-undo-btn');
    const redoBtn = page.getByTestId('mobile-redo-btn');
    const dockShell = page.getByTestId('mobile-dock-shell');

    await expect(wrapper).toHaveAttribute('data-dock-position', 'bottom');
    await expect(undoBtn).toBeVisible();
    await expect(redoBtn).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // At 375px (<= 409px), Undo/Redo stack cleanly above the bottom dock
    const undoBox375 = await undoBtn.boundingBox();
    const dockBox375 = await dockShell.boundingBox();
    const redoBox375 = await redoBtn.boundingBox();
    expect(undoBox375).not.toBeNull();
    expect(dockBox375).not.toBeNull();
    expect(redoBox375).not.toBeNull();
    expect(undoBox375!.y + undoBox375!.height).toBeLessThanOrEqual(dockBox375!.y + 1);
    expect(redoBox375!.y + redoBox375!.height).toBeLessThanOrEqual(dockBox375!.y + 1);

    // At 412px (>= 410px), Undo/Redo flank the dock horizontally
    await page.setViewportSize({ width: 412, height: 812 });
    const undoBox = await undoBtn.boundingBox();
    const dockBox = await dockShell.boundingBox();
    const redoBox = await redoBtn.boundingBox();
    expect(undoBox).not.toBeNull();
    expect(dockBox).not.toBeNull();
    expect(redoBox).not.toBeNull();
    expect(undoBox!.x + undoBox!.width).toBeLessThanOrEqual(dockBox!.x + 1);
    expect(redoBox!.x).toBeGreaterThanOrEqual(dockBox!.x + dockBox!.width - 1);

    // Move dock to top via overflow menu and verify flanking alignment remains intact
    await page.locator('[data-mobile-menu-root]').first().click();
    await page.getByRole('menuitem', { name: /arriba/i }).click();
    await expect(wrapper).toHaveAttribute('data-dock-position', 'top');
    await expect(undoBtn).toBeVisible();
    await expect(redoBtn).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Verify 320px zero horizontal overflow
    await page.setViewportSize({ width: 320, height: 700 });
    await assertNoHorizontalOverflow(page);
  });

  test('validates EntityShareModal snapshot/ebook tabs and symmetric action bars across all 3 share modals', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await createBookWithSampleEpub(page, 300);

    // 1. EntityShareModal (Card, Snapshot, eBook tabs)
    await page
      .getByRole('button', { name: 'Ver detalles: El Nombre del Viento Ebook', exact: true })
      .first()
      .click();
    await page.getByTestId('book-detail-share-btn').click();

    const shareModal = page.getByTestId('entity-share-modal');
    await expect(shareModal).toBeVisible();

    for (const width of [320, 375, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await assertNoHorizontalOverflow(page);
      await assertSymmetricRowWidths(page.getByTestId('entity-share-card-actions'));
    }

    // Snapshot tab: Download + Copy JSON without error
    await page.getByTestId('entity-share-tab-snapshot').click();
    for (const width of [320, 375, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await assertNoHorizontalOverflow(page);
      await assertSymmetricRowWidths(page.getByTestId('entity-share-snapshot-actions'));
    }

    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('entity-share-snapshot-download-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.json$/i);

    await page.getByTestId('entity-share-snapshot-copy-btn').click();
    await expect(page.getByTestId('entity-share-feedback')).toBeVisible();

    // eBook tab: Download/Share without error + symmetric row widths
    await page.getByTestId('entity-share-tab-ebook').click();
    await expect(page.getByTestId('entity-share-ebook-legal-notice')).toBeVisible();
    for (const width of [320, 375, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await assertNoHorizontalOverflow(page);
      await assertSymmetricRowWidths(page.getByTestId('entity-share-ebook-actions'));
    }

    await page.getByTestId('entity-share-close-btn').click();
    await expect(shareModal).toBeHidden();

    // 2. ReadingCardPreviewModal symmetric grid across viewports
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedLibrary(page, '/stats', PHASE_29A_BOOKS, PHASE_29A_LOGS, PHASE_29A_ANNOTATIONS);
    await page.getByTestId('analytics-export-card-btn').click();
    const readingCardModal = page.getByTestId('reading-card-preview-modal');
    await expect(readingCardModal).toBeVisible();

    for (const width of [320, 375, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await assertNoHorizontalOverflow(page);
      await assertSymmetricRowWidths(page.getByTestId('reading-card-actions'));
    }
    await page.getByTestId('reading-card-close').click();
    await expect(readingCardModal).toBeHidden();

    // 3. QuoteCardPreviewModal symmetric grid across viewports
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');
    await page.getByRole('button', { name: 'Ver detalles: Dune', exact: true }).first().click();
    await page.getByTestId('annotations-filter-quote').click();
    await page.locator('[data-testid^="annotation-export-card-"]').first().click();

    const quoteCardModal = page.getByTestId('quote-card-preview-modal');
    await expect(quoteCardModal).toBeVisible();
    for (const width of [320, 375, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await assertNoHorizontalOverflow(page);
      await assertSymmetricRowWidths(page.getByTestId('quote-card-actions'));
    }
    await page.getByTestId('quote-card-close').click();
    await expect(quoteCardModal).toBeHidden();

    expect(errors).toEqual([]);
  });
});
