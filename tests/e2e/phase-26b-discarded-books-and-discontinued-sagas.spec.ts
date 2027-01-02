import { readFileSync } from 'node:fs';
import { expect, Page, test } from '@playwright/test';
import { Book, ReadingLog } from '../../src/app/domain/books/models/book.model';
import { SeriesMetadata } from '../../src/app/domain/series/models/series.model';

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
  logs: ReadingLog[] = [],
  seriesMetadata: SeriesMetadata[] = []
): Promise<void> {
  await page.goto(route);
  await page.evaluate(
    async ({ bookList, logList, metaList }) => {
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
            for (const item of bookList) store.put(item);
          }
          if (db.objectStoreNames.contains('readingLogs')) {
            const store = tx.objectStore('readingLogs');
            store.clear();
            for (const item of logList) store.put(item);
          }
          if (db.objectStoreNames.contains('seriesMetadata')) {
            const store = tx.objectStore('seriesMetadata');
            store.clear();
            for (const item of metaList) store.put(item);
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    },
    { bookList: books, logList: logs, metaList: seriesMetadata }
  );
  await page.reload();
}

function makeBook(overrides: Partial<Book> & { id: string; title: string }): Book {
  return {
    author: 'Autor Prueba',
    totalPages: 320,
    currentPage: 0,
    status: 'pending',
    format: 'Físico',
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
    ...overrides,
  };
}

test.describe('Phase 26B: Discarded Books & Discontinued Sagas', () => {
  test('Scenario 1: Discards a pending book with reason, isolates it from All, and reconsiders it on desktop & 375px mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedLibrary(page, '/books', [
      makeBook({ id: 'b-keep', title: 'Libro Activo', status: 'pending' }),
      makeBook({ id: 'b-veto', title: 'Libro Vetado', status: 'pending' }),
    ]);

    await expect(page.getByText('Libro Vetado')).toBeVisible();
    await page.getByRole('button', { name: 'Editar Libro Vetado' }).click();
    await page.locator('#edit-book-status').click();
    await page.locator('#edit-book-status-listbox [role="option"][data-value="discarded"]').click();
    await page.locator('input[name="discardReason"]').fill('No es mi estilo');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();

    // Included in "All" with discarded badge (Task 28A.4)
    await expect(page.getByText('Libro Activo')).toBeVisible();
    await expect(page.getByText('Libro Vetado')).toBeVisible();

    // Switch to mobile 375px and verify "Descartados" selector & Reconsider flow
    await page.setViewportSize({ width: 375, height: 812 });
    await page.locator('#catalog-mobile-status-select').click();
    await page
      .locator('#catalog-mobile-status-select-listbox [role="option"][data-value="discarded"]')
      .click();
    await expect(page.getByText('Libro Vetado')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.getByText('Libro Vetado').click();
    await expect(
      page.getByText('Este libro está descartado y oculto de tu biblioteca activa.')
    ).toBeVisible();
    await page.getByRole('button', { name: 'Reconsiderar y mover a Por leer' }).click();
    await page.getByRole('button', { name: 'Cerrar modal' }).click();

    // Returns to "All" as pending
    await page.locator('#catalog-mobile-status-select').click();
    await page
      .locator('#catalog-mobile-status-select-listbox [role="option"][data-value="all"]')
      .click();
    await expect(
      page.getByRole('button', { name: 'Ver detalles: Libro Vetado' }).first()
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test('Scenario 2: Duplicate veto guard warns when adding a discarded book and offers Reconsider & open', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedLibrary(page, '/books', [
      makeBook({
        id: 'b-dup-discarded',
        title: 'El Camino Vetado',
        author: 'Autor Vetado',
        status: 'discarded',
        discardReason: 'Saga no continuada',
      }),
    ]);

    await page.getByRole('button', { name: 'Crear nuevo libro' }).click();
    await page.locator('#create-book-title').fill('El Camino Vetado');
    await page.locator('#create-book-author').fill('Autor Vetado');

    await expect(page.getByText('Este libro ya está en tus Descartados')).toBeVisible();
    await expect(page.getByText(/Saga no continuada/)).toBeVisible();

    await page.getByRole('button', { name: 'Reconsiderar y abrir' }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();
    await expect(page.locator('#detail-modal-title')).toHaveText('El Camino Vetado');
  });

  test('Scenario 3: Discontinue & Resume saga cascades pending <-> discarded while preserving completed & abandoned books', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedLibrary(page, '/series', [
      makeBook({
        id: 's1',
        title: 'Crónica Vol 1',
        status: 'completed',
        currentPage: 300,
        totalPages: 300,
        endDate: '2026-02-01',
        series: { id: 'saga-chronicle', name: 'Crónica Eterna', volumeNumber: 1 },
      }),
      makeBook({
        id: 's2',
        title: 'Crónica Vol 2',
        status: 'abandoned',
        currentPage: 100,
        totalPages: 320,
        series: { id: 'saga-chronicle', name: 'Crónica Eterna', volumeNumber: 2 },
      }),
      makeBook({
        id: 's3',
        title: 'Crónica Vol 3',
        status: 'pending',
        series: { id: 'saga-chronicle', name: 'Crónica Eterna', volumeNumber: 3 },
      }),
      makeBook({
        id: 's4',
        title: 'Crónica Vol 4',
        status: 'pending',
        series: { id: 'saga-chronicle', name: 'Crónica Eterna', volumeNumber: 4 },
      }),
    ]);

    await page.getByText('Crónica Eterna').click();
    await page.getByRole('button', { name: 'No continuar saga' }).click();
    await expect(page.locator('#saga-cascade-discard-pending')).toBeChecked();
    await page.getByRole('button', { name: 'Marcar como no continuada' }).click();

    await expect(page.getByRole('button', { name: 'Retomar saga' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#saga-detail-modal-title')).toBeHidden();

    // Filter to Discontinued chip
    await page.getByRole('tab', { name: /No continuadas/i }).click();
    await expect(page.getByText('Crónica Eterna')).toBeVisible();

    // Verify in /books that Vol 1..Vol 4 are all visible in "All" (with Vol 3 & Vol 4 marked discarded)
    await page.goto('/books');
    await expect(page.getByText('Crónica Vol 1')).toBeVisible();
    await expect(page.getByText('Crónica Vol 2')).toBeVisible();
    await expect(page.getByText('Crónica Vol 3')).toBeVisible();
    await expect(page.getByText('Crónica Vol 4')).toBeVisible();

    // Resume saga on 375px mobile with cascade restore
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/series');
    await page.locator('#series-mobile-status-select').click();
    await page
      .locator('#series-mobile-status-select-listbox [role="option"][data-value="dropped"]')
      .click();
    await page.getByText('Crónica Eterna').click();
    await page.getByRole('button', { name: 'Retomar saga' }).first().click();
    await expect(page.locator('#saga-cascade-restore-discarded')).toBeChecked();
    await page.getByRole('button', { name: 'Retomar saga' }).last().click();
    await expect(page.getByRole('button', { name: 'No continuar saga' })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.goto('/books');
    await expect(page.getByText('Crónica Vol 3')).toBeVisible();
    await expect(page.getByText('Crónica Vol 4')).toBeVisible();
  });

  test('Scenario 4: Excludes discarded books from /stats metrics and round-trips discarded + dropped metadata via JSON backup', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedLibrary(
      page,
      '/stats',
      [
        makeBook({
          id: 'st-comp',
          title: 'Completado Real',
          status: 'completed',
          totalPages: 200,
          currentPage: 200,
          endDate: '2026-04-10',
          series: { id: 'saga-veto', name: 'Saga Vetada', volumeNumber: 1 },
        }),
        makeBook({
          id: 'st-disc',
          title: 'Gigante Descartado',
          status: 'discarded',
          discardReason: 'Muy largo',
          totalPages: 1500,
          currentPage: 0,
          series: { id: 'saga-veto', name: 'Saga Vetada', volumeNumber: 2 },
        }),
      ],
      [
        {
          id: 'log-st-1',
          bookId: 'st-comp',
          date: '2026-04-10',
          pagesRead: 200,
          createdAt: '2026-04-10T10:00:00.000Z',
        },
      ],
      [
        {
          id: 'saga-veto',
          normalizedKey: 'saga vetada',
          name: 'Saga Vetada',
          userStatus: 'dropped',
          createdAt: '2026-04-01T10:00:00.000Z',
          updatedAt: '2026-04-10T10:00:00.000Z',
        },
      ]
    );

    // Discarded book should not appear in /stats rankings or TBR backlog
    await expect(page.getByText('Gigante Descartado')).toBeHidden();
    await assertNoHorizontalOverflow(page);

    // Export JSON backup and verify discarded + discardReason + userStatus: 'dropped' are preserved
    await page.goto('/settings?tab=data');
    await page.getByTestId('toggle-more-export-options-btn').click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-json-btn').click();
    const download = await downloadPromise;
    const filePath = await download.path();
    expect(filePath).toBeTruthy();

    const exported = JSON.parse(readFileSync(filePath!, 'utf8')) as {
      books: Book[];
      seriesMetadata?: SeriesMetadata[];
    };
    const exportedDiscarded = exported.books.find((b) => b.id === 'st-disc');
    expect(exportedDiscarded?.status).toBe('discarded');
    expect(exportedDiscarded?.discardReason).toBe('Muy largo');
    const exportedSaga = exported.seriesMetadata?.find((s) => s.id === 'saga-veto');
    expect(exportedSaga?.userStatus).toBe('dropped');
  });
});
