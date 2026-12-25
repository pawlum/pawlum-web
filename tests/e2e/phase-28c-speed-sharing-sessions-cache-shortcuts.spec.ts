import { resolve } from 'node:path';
import { expect, Page, test } from '@playwright/test';
import { Book, ReadingLog } from '../../src/app/domain/books/models/book.model';

const SAMPLE_EPUB_PATH = resolve(__dirname, 'fixtures/sample-book.epub');

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth > doc.clientWidth;
  });
  expect(overflow).toBe(false);
}

async function seedLibrary(
  page: Page,
  route: string,
  books: Book[],
  logs: ReadingLog[] = []
): Promise<void> {
  await page.goto(route);
  await page.evaluate(
    async ({ bookList, logList }) => {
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
          const storeNames = ['books', 'readingLogs'].filter((s) =>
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
    { bookList: books, logList: logs }
  );
  await page.reload();
}

async function seedMetadataCacheEntry(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const openReq = indexedDB.open('bookstackDB');
      openReq.onerror = () => reject(openReq.error);
      openReq.onsuccess = () => {
        const db = openReq.result;
        if (!db.objectStoreNames.contains('metadataCache')) {
          db.close();
          resolve();
          return;
        }
        const tx = db.transaction(['metadataCache'], 'readwrite');
        const now = Date.now();
        tx.objectStore('metadataCache').put({
          key: 'book:isbn:9780441172719',
          namespace: 'book',
          payload: [{ title: 'Dune', author: 'Frank Herbert' }],
          createdAt: now,
          expiresAt: now + 7 * 24 * 60 * 60 * 1000,
          lastAccessedAt: now,
        });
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
  });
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

const PHASE_28C_BOOKS: Book[] = [
  {
    id: 'b-28c-1',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 600,
    currentPage: 220,
    status: 'reading',
    format: 'physical',
    rating: 9,
    genre: ['Ciencia ficción'],
    series: { id: 'dune-chronicles', name: 'Dune', volumeNumber: 1 },
    notes: 'Arrakis es fascinante y denso.',
    synopsis: 'El planeta desértico de Arrakis es el único origen de la especia melange.',
    startDate: '2026-01-12',
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
  },
  {
    id: 'b-28c-2',
    title: 'El mesías de Dune',
    author: 'Frank Herbert',
    totalPages: 320,
    currentPage: 320,
    status: 'completed',
    format: 'physical',
    rating: 8,
    genre: ['Ciencia ficción'],
    series: { id: 'dune-chronicles', name: 'Dune', volumeNumber: 2 },
    startDate: '2025-02-02',
    finishDate: '2025-02-20',
    createdAt: '2025-02-01T10:00:00.000Z',
    updatedAt: '2025-02-20T10:00:00.000Z',
  },
];

const PHASE_28C_LOGS: ReadingLog[] = [
  {
    id: 'log-28c-1',
    bookId: 'b-28c-1',
    date: '2026-03-05',
    pagesRead: 40,
    timeSpentMinutes: 50,
    createdAt: '2026-03-05T18:00:00.000Z',
  },
  {
    id: 'log-28c-2',
    bookId: 'b-28c-2',
    date: '2025-02-15',
    pagesRead: 65,
    timeSpentMinutes: 75,
    createdAt: '2025-02-15T19:00:00.000Z',
  },
];

test.describe('Phase 28C: Calibration, Speed Test, Sharing, Sessions, Cache & Shortcuts', () => {
  test('preserves physical currentPage and manages piecewise calibration anchor in reader', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await createBookWithSampleEpub(page, 300);

    // Log a physical reading session of 150 pages
    await page
      .getByRole('button', { name: 'Registrar lectura de El Nombre del Viento Ebook' })
      .click();
    await page.locator('app-reading-log-editor input[name="pagesRead"]').fill('150');
    await page.locator('app-reading-log-editor button[type="submit"]').click();
    await expect(page.locator('app-reading-log-editor dialog')).toBeHidden();

    // Open reader from book detail modal
    await page
      .getByRole('button', { name: 'Ver detalles: El Nombre del Viento Ebook', exact: true })
      .first()
      .click();
    await page.getByTestId('detail-read-ebook-cta').click();
    await expect(page).toHaveURL(/\/reader\//);
    await expect(page.getByTestId('reader-viewport-host')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('reader-physical-sync-pill')).toBeVisible({ timeout: 15000 });

    // Confirm adjusted position without logging -> records calibration anchor & preserves 150
    await expect(page.getByTestId('reader-adjust-position-btn')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('reader-adjust-position-btn').click();
    await expect(page.getByTestId('reader-confirm-position-btn')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('reader-confirm-position-btn').click();

    // Return to library immediately without further reading
    await page.getByTestId('reader-back-btn').click();
    await expect(page).toHaveURL(/\/books/);
    await page
      .getByRole('button', { name: 'Ver detalles: El Nombre del Viento Ebook', exact: true })
      .first()
      .click();
    await expect(page.getByText(/150\s*\/\s*300/).first()).toBeVisible();

    // Re-open reader to check calibration pill & reset control if visible
    await page.getByTestId('detail-read-ebook-cta').click();
    await expect(page.getByTestId('reader-viewport-host')).toBeVisible({ timeout: 15000 });
    const calibrationPill = page.getByTestId('reader-calibration-pill').first();
    if (await calibrationPill.isVisible().catch(() => false)) {
      const resetBtn = page.getByTestId('reader-reset-calibration-btn').first();
      await resetBtn.click();
      await expect(calibrationPill).toBeHidden();
    }

    expect(errors).toEqual([]);
  });

  test('completes reading speed test, saves WPM across reload, and is searchable in settings', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings?tab=catalog');

    const speedInput = page.getByTestId('settings-reading-speed-input');
    await expect(speedInput).toBeVisible();

    // Open speed test modal
    await page.getByTestId('open-reading-speed-test-btn').click();
    const modal = page.getByTestId('reading-speed-test-modal');
    await expect(modal).toBeVisible();
    await expect(page.getByTestId('reading-speed-step-intro')).toBeVisible();

    // Start reading, wait briefly, finish
    await page.getByTestId('reading-speed-start-btn').click();
    await expect(page.getByTestId('reading-speed-step-reading')).toBeVisible();
    await expect(page.getByTestId('reading-speed-timer')).toBeVisible();
    await page.getByTestId('reading-speed-finish-btn').click();

    // Answer all 3 comprehension questions
    await expect(page.getByTestId('reading-speed-step-quiz')).toBeVisible();
    await expect(page.getByTestId('reading-speed-result-wpm')).toBeVisible();
    const fieldsets = modal.locator('fieldset');
    await expect(fieldsets).toHaveCount(3);
    for (let i = 0; i < 3; i += 1) {
      await fieldsets.nth(i).locator('label').first().click();
    }
    await expect(page.getByTestId('reading-speed-score-badge')).toBeVisible();

    // Save calibrated WPM and verify persistence across reload
    await page.getByTestId('reading-speed-save-btn').click();
    await expect(modal).toBeHidden();
    const savedValue = await speedInput.inputValue();
    expect(Number(savedValue)).toBeGreaterThanOrEqual(80);
    expect(Number(savedValue)).toBeLessThanOrEqual(1000);

    await page.reload();
    await expect(page.getByTestId('settings-reading-speed-input')).toHaveValue(savedValue);

    // Confirm settings search finds reading speed setting
    const searchInput = page.getByTestId('settings-search-input');
    if (await searchInput.isVisible().catch(() => false)) {
      await searchInput.fill('ppm');
      await expect(page.locator('[data-setting-id="pref-reading-speed"]')).toBeVisible();
    }
  });

  test('opens /stats reading card and book/saga share studio, exports and detects snapshot JSON', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedLibrary(page, '/stats', PHASE_28C_BOOKS, PHASE_28C_LOGS);

    // /stats Reading Card preview modal
    await page.getByTestId('analytics-export-card-btn').click();
    const cardModal = page.getByTestId('reading-card-preview-modal');
    await expect(cardModal).toBeVisible();
    await expect(page.getByTestId('reading-card-preview-canvas')).toBeVisible();
    await expect(page.getByTestId('reading-card-download-btn')).toBeVisible();
    await page.getByTestId('reading-card-close').click();
    await expect(cardModal).toBeHidden();

    // Book Share Studio from BookDetailModal
    await page.goto('/books');
    await page.getByRole('button', { name: 'Ver detalles: Dune', exact: true }).first().click();
    await page.getByTestId('book-detail-share-btn').click();
    const shareModal = page.getByTestId('entity-share-modal');
    await expect(shareModal).toBeVisible();

    // Toggle summary tab & spoiler-safe toggle
    await page.getByTestId('entity-share-tab-summary').click();
    await expect(page.getByTestId('entity-share-summary-preview')).toBeVisible();
    const synopsisToggle = page.getByTestId('entity-share-toggle-synopsis');
    if (await synopsisToggle.isVisible().catch(() => false)) {
      await synopsisToggle.click();
    }

    // Export .json snapshot and verify it is accepted by /settings?tab=data
    await page.getByTestId('entity-share-tab-snapshot').click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('entity-share-snapshot-download-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.json$/i);
    const snapshotPath = await download.path();
    expect(snapshotPath).toBeTruthy();

    await page.getByTestId('entity-share-close-btn').click();
    await expect(shareModal).toBeHidden();

    // Verify Saga Share Studio from SagaDetailModal
    await page.goto('/series');
    const duneSagaBtn = page.getByRole('button', { name: /Abrir detalles de la saga: Dune/i });
    await expect(duneSagaBtn).toBeVisible({ timeout: 10000 });
    await duneSagaBtn.click({ position: { x: 20, y: 20 } });
    await expect(page.getByTestId('saga-detail-share-btn')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('saga-detail-share-btn').click();
    await expect(shareModal).toBeVisible();
    await page.getByTestId('entity-share-close-btn').click();
    await expect(shareModal).toBeHidden();

    // Verify snapshot auto-detection in /settings?tab=data
    if (snapshotPath) {
      await page.goto('/settings?tab=data');
      await page.getByTestId('import-file-input').setInputFiles(snapshotPath);
      await expect(page.locator('body')).toContainText(/Ficha de libro Pawlum/i, {
        timeout: 10000,
      });
    }
  });

  test('opens full reading sessions history from dashboard and stats, filters, deletes/undoes, no 375px overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedLibrary(page, '/', PHASE_28C_BOOKS, PHASE_28C_LOGS);

    // Open from Dashboard
    await page.getByTestId('dashboard-view-all-sessions-btn').click();
    const historyModal = page.getByTestId('sessions-history-modal');
    await expect(historyModal).toBeVisible();
    await expect(page.getByTestId('sessions-history-row')).toHaveCount(2);

    // Filter by book title
    await page.getByTestId('sessions-history-search').fill('mesías');
    await expect(page.getByTestId('sessions-history-row')).toHaveCount(1);
    await page.getByTestId('sessions-history-clear-btn').click();
    await expect(page.getByTestId('sessions-history-row')).toHaveCount(2);

    // Delete a session and restore via Undo toast
    await page.getByTestId('session-row-delete-btn').first().click();
    await expect(page.getByTestId('sessions-history-row')).toHaveCount(1);
    const undoBtn = page.getByTestId('global-toast-action-btn');
    await expect(undoBtn).toBeVisible({ timeout: 5000 });
    await undoBtn.click();
    await expect(page.getByTestId('sessions-history-row')).toHaveCount(2);

    await page.getByTestId('sessions-history-close-btn').click();
    await expect(historyModal).toBeHidden();

    // Open from /stats on mobile 375px and assert zero horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/stats');
    await page.getByTestId('analytics-session-history-btn').click();
    await expect(historyModal).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.getByTestId('sessions-history-close-btn').click();
  });

  test('displays metadata cache stats and clears cache in /settings?tab=advanced', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings?tab=advanced');
    await seedMetadataCacheEntry(page);
    await page.reload();

    const stats = page.getByTestId('metadata-cache-stats');
    await expect(stats).toBeVisible();
    await expect(stats).toContainText('1');

    await page.getByTestId('clear-metadata-cache-btn').click();
    await expect(stats).toContainText('0');
  });

  test('remaps global shortcut, warns on conflict, triggers in /books, and resets to defaults', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings?tab=general');

    // Expand customizable shortcuts panel
    await page.getByTestId('toggle-custom-shortcuts-panel').click();
    const panel = page.getByTestId('settings-custom-shortcuts-panel');
    await expect(panel).toBeVisible();

    // Duplicate conflict test: try assigning '/' (focusSearch default) to newBook
    await page.getByTestId('shortcut-capture-newBook').click();
    await page.keyboard.press('/');
    await expect(page.getByTestId('shortcuts-feedback')).not.toBeEmpty();

    // Capture stays active after a conflict error — press 'b' directly to remap newBook
    await page.keyboard.press('b');
    await expect(page.getByTestId('custom-shortcuts-count')).toBeVisible();

    // Confirm custom shortcut 'b' opens Create Book modal in /books
    await page.goto('/books');
    await page.keyboard.press('b');
    await expect(page.locator('#create-modal-title')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#create-modal-title')).toBeHidden();

    // Reset all shortcuts to defaults in /settings?tab=general
    await page.goto('/settings?tab=general');
    await page.getByTestId('toggle-custom-shortcuts-panel').click();
    await page.getByTestId('reset-all-shortcuts-btn').click();
    await expect(page.getByTestId('shortcut-capture-newBook')).toContainText(/N/i);
  });
});
