import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  createZipArchive,
  readZipArchive,
} from '../../src/app/features/settings/utils/zip-archive.utils';
import { Book } from '../../src/app/domain/books/models/book.model';

// 1x1 solid PNG data URL (valid image bytes so <img> loads with naturalWidth === 1)
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test.describe('Phase 23C Regressions: IndexedDB v5 bookCovers, Multi-Tab Sync, SHA-256 Integrity & Orphan Cleanup', () => {
  test('migrates legacy base64 coverUrl from IndexedDB v4 to v5 bookCovers and renders across /, /books, and /series', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    const legacyBook: Book = {
      id: 'v4-migrated-book',
      title: 'El Archivo de las Tormentas',
      author: 'Brandon Sanderson',
      series: {
        id: 'archivo-tormentas',
        name: 'El Archivo de las Tormentas',
        volumeNumber: 1,
      },
      format: 'Físico',
      status: 'reading',
      currentPage: 120,
      totalPages: 400,
      coverUrl: TINY_PNG_DATA_URL,
      createdAt: '2026-03-01T10:00:00.000Z',
      updatedAt: '2026-03-02T10:00:00.000Z',
    };

    // Seed an explicit IndexedDB v4 database (without bookCovers store) before Angular boots
    await page.route('**/__e2e_seed__', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' })
    );
    await page.goto('/__e2e_seed__');
    await page.evaluate(async (book) => {
      await new Promise<void>((resolve, reject) => {
        const deleteReq = indexedDB.deleteDatabase('bookstackDB');
        deleteReq.onsuccess = () => resolve();
        deleteReq.onerror = () => reject(deleteReq.error);
      });

      await new Promise<void>((resolve, reject) => {
        const openReq = indexedDB.open('bookstackDB', 4);
        openReq.onupgradeneeded = (event) => {
          const db = (event.target as IDBOpenDBRequest).result;
          for (const storeName of ['books', 'readingLogs', 'seriesMetadata']) {
            if (!db.objectStoreNames.contains(storeName)) {
              db.createObjectStore(storeName, { keyPath: 'id' });
            }
          }
          for (const storeName of ['ebookFiles', 'ebookMetadata']) {
            if (!db.objectStoreNames.contains(storeName)) {
              db.createObjectStore(storeName, { keyPath: 'bookId' });
            }
          }
        };
        openReq.onerror = () => reject(openReq.error);
        openReq.onsuccess = () => {
          const db = openReq.result;
          const tx = db.transaction(['books'], 'readwrite');
          tx.objectStore('books').put(book);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    }, legacyBook);

    // Reloading onto / triggers IndexedDB v6 upgrade + legacy cover migration
    await page.goto('/');
    await expect(page.getByText('El Archivo de las Tormentas').first()).toBeVisible();

    const dashboardCover = page.locator('img[alt*="El Archivo de las Tormentas"]').first();
    await expect(dashboardCover).toBeVisible();
    await expect
      .poll(async () =>
        dashboardCover.evaluate((img: HTMLImageElement) => ({
          complete: img.complete,
          naturalWidth: img.naturalWidth,
          src: img.currentSrc || img.src,
        }))
      )
      .toMatchObject({ complete: true, naturalWidth: 1 });
    const dashboardSrc = await dashboardCover.getAttribute('src');
    expect(dashboardSrc).toMatch(/^blob:/);

    // Verify IndexedDB v6 schema + migrated coverUrl & bookCovers Blob entry
    const dbSnapshot = await page.evaluate(async () => {
      return new Promise<{
        version: number;
        hasBookCoversStore: boolean;
        bookCoverUrl: string | undefined;
        blobSize: number;
      }>((resolve, reject) => {
        const req = indexedDB.open('bookstackDB');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const hasBookCoversStore = db.objectStoreNames.contains('bookCovers');
          const tx = db.transaction(['books', 'bookCovers'], 'readonly');
          const bookReq = tx.objectStore('books').get('v4-migrated-book');
          const coverReq = tx.objectStore('bookCovers').get('v4-migrated-book');
          tx.oncomplete = () => {
            const bookVal = bookReq.result as { coverUrl?: string } | undefined;
            const coverVal = coverReq.result as { blob?: Blob } | undefined;
            db.close();
            resolve({
              version: db.version,
              hasBookCoversStore,
              bookCoverUrl: bookVal?.coverUrl,
              blobSize: coverVal?.blob?.size ?? 0,
            });
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    });

    expect(dbSnapshot.version).toBe(10);
    expect(dbSnapshot.hasBookCoversStore).toBe(true);
    expect(dbSnapshot.bookCoverUrl).toBe('idb-cover://v4-migrated-book');
    expect(dbSnapshot.blobSize).toBeGreaterThan(0);

    // Verify migrated cover renders cleanly on /books and /series
    await page.goto('/books');
    const booksCover = page.locator('img[alt*="El Archivo de las Tormentas"]').first();
    await expect(booksCover).toBeVisible();
    await expect
      .poll(async () =>
        booksCover.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)
      )
      .toBe(true);

    await page.goto('/series');
    const seriesCover = page.locator('img[alt*="El Archivo de las Tormentas"]').first();
    await expect(seriesCover).toBeVisible();
    await expect
      .poll(async () =>
        seriesCover.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)
      )
      .toBe(true);
  });

  test('synchronizes book creation and edits across two open tabs via BroadcastChannel without reload', async ({
    context,
  }) => {
    const page1 = await context.newPage();
    await page1.setViewportSize({ width: 1280, height: 800 });
    await page1.goto('/books');
    await expect(page1.getByText('No hay libros todavía.')).toBeVisible();

    const page2 = await context.newPage();
    await page2.setViewportSize({ width: 1280, height: 800 });
    await page2.goto('/books');
    await expect(page2.getByText('No hay libros todavía.')).toBeVisible();

    // Create a book in Tab 2
    await page2.getByRole('button', { name: 'Crear nuevo libro' }).click();
    await expect(page2.locator('#create-modal-title')).toBeVisible();
    await page2.locator('#create-book-title').fill('Sincronía Interdimensional');
    await page2.locator('#create-book-author').fill('Autora Broadcast');
    await page2.locator('#create-book-total-pages').fill('320');
    await page2.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page2.locator('#create-modal-title')).toBeHidden();

    // Tab 1 receives BroadcastChannel notification and displays the book automatically
    await expect(
      page1
        .getByRole('button', { name: 'Ver detalles: Sincronía Interdimensional', exact: true })
        .first()
    ).toBeVisible();

    // Edit the book in Tab 2
    await page2
      .getByRole('button', { name: 'Ver detalles: Sincronía Interdimensional', exact: true })
      .first()
      .click();
    const detailPanel2 = page2.locator('app-book-detail-modal .modal-panel');
    await expect(detailPanel2).toBeVisible();
    await detailPanel2.getByRole('button', { name: 'Editar libro', exact: true }).click();
    await page2.locator('#edit-book-title').fill('Sincronía Interdimensional v2');
    await page2.getByRole('button', { name: 'Guardar cambios' }).click();

    // Tab 1 reflects the updated title automatically without reload
    await expect(
      page1
        .getByRole('button', { name: 'Ver detalles: Sincronía Interdimensional v2', exact: true })
        .first()
    ).toBeVisible();

    await page2.close();
    await page1.close();
  });

  test('displays passphrase strength meter, verifies .ZIP SHA-256 manifest, blocks tampered .ZIP, and cleans orphan assets', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    // Seed 1 book + 1 orphan bookCover entry
    await page.goto('/books');
    await page.getByRole('button', { name: 'Crear nuevo libro' }).click();
    await page.locator('#create-book-title').fill('Libro Verificado SHA256');
    await page.locator('#create-book-author').fill('Autora Criptográfica');
    await page.locator('#create-book-total-pages').fill('210');
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();

    await page.evaluate(async () => {
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('bookstackDB', 10);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['bookCovers'], 'readwrite');
          tx.objectStore('bookCovers').put({
            bookId: 'orphan-cover-999',
            blob: new Blob(['orphan-image-bytes'], { type: 'image/png' }),
            mimeType: 'image/png',
            sizeBytes: 18,
            updatedAt: '2026-03-01T00:00:00.000Z',
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    });

    await page.goto('/settings?tab=data');

    // 1. Passphrase strength meter transitions from weak to strong
    const encryptionSwitch = page.getByTestId('pref-backup-encryption');
    await encryptionSwitch.click();
    const passwordInput = page.getByTestId('export-encryption-password');
    await passwordInput.fill('abc');
    const strengthMeter = page.getByTestId('password-strength-meter');
    await expect(strengthMeter).toBeVisible();
    expect(Number(await strengthMeter.getAttribute('aria-valuenow'))).toBeLessThanOrEqual(1);

    await passwordInput.fill('Correct-Horse-Battery-99!');
    await expect(strengthMeter).toHaveAttribute('aria-valuenow', '4');

    // Disable encryption so we export an unencrypted .ZIP with SHA-256 integrity.json
    await passwordInput.fill('');
    await encryptionSwitch.click();

    // 2. Export .ZIP and verify SHA-256 verified badge on import preview
    const zipDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-zip-btn').click();
    const zipDownload = await zipDownloadPromise;
    const zipPath = await zipDownload.path();
    expect(zipPath).toBeTruthy();
    const zipBuffer = readFileSync(zipPath!);

    await page.getByTestId('import-file-input').setInputFiles({
      name: zipDownload.suggestedFilename(),
      mimeType: 'application/zip',
      buffer: zipBuffer,
    });

    await expect(page.getByTestId('import-preview-panel')).toBeVisible();
    await expect(page.getByTestId('zip-integrity-verified')).toBeVisible();
    await expect(page.getByTestId('confirm-import-btn')).toBeEnabled();

    // 3. Tamper backup.json inside the .ZIP archive and verify tamper detection blocks import
    const entriesMap = await readZipArchive(new Uint8Array(zipBuffer));
    const originalBooksBytes = entriesMap.get('backup.json');
    expect(originalBooksBytes).toBeDefined();
    const originalBooksJson = new TextDecoder().decode(originalBooksBytes!);
    const tamperedBooksJson = originalBooksJson.replace(
      'Libro Verificado SHA256',
      'Libro Manipulado'
    );
    entriesMap.set('backup.json', new TextEncoder().encode(tamperedBooksJson));
    const tamperedZipBytes = await createZipArchive(
      Array.from(entriesMap.entries()).map(([path, data]) => ({ path, data }))
    );

    await page.getByTestId('import-file-input').setInputFiles({
      name: 'tampered-backup.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from(tamperedZipBytes),
    });

    await expect(page.getByTestId('import-preview-panel')).toBeVisible();
    await expect(page.getByTestId('zip-integrity-corrupted')).toBeVisible();
    await expect(page.getByTestId('confirm-import-btn')).toBeDisabled();

    // 4. Clean up orphan bookCovers entry via Data Health Inspector
    const orphanIssue = page.getByTestId('data-health-issue-orphan-assets-cleanup');
    await expect(orphanIssue).toBeVisible();
    await page.getByTestId('data-health-fix-btn-orphan-assets-cleanup').click();
    await expect(orphanIssue).toBeHidden();
  });
});
