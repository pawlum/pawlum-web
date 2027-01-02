import { expect, test } from '@playwright/test';
import { Book, ReadingLog } from '../../src/app/domain/books/models/book.model';

test.describe('Phase 23D Regressions: PWA Manifest, Dynamic Titles, Skip Link, Shortcuts & Undo', () => {
  test('exposes valid PWA shortcuts and file_handlers in manifest.webmanifest', async ({
    request,
  }) => {
    const response = await request.get('/manifest.webmanifest');
    expect(response.ok()).toBe(true);

    const manifest = (await response.json()) as {
      shortcuts?: Array<{ name?: string; url?: string }>;
      file_handlers?: Array<{ action?: string; accept?: Record<string, string[]> }>;
    };

    expect(Array.isArray(manifest.shortcuts)).toBe(true);
    expect(manifest.shortcuts!.length).toBeGreaterThanOrEqual(2);
    expect(manifest.shortcuts!.some((item) => item.url?.includes('action=add'))).toBe(true);

    expect(Array.isArray(manifest.file_handlers)).toBe(true);
    expect(manifest.file_handlers!.length).toBeGreaterThanOrEqual(1);
    const allExtensions = manifest.file_handlers!.flatMap((handler) =>
      Object.values(handler.accept ?? {}).flat()
    );
    expect(allExtensions).toContain('.epub');
    expect(allExtensions).toContain('.cbz');
  });

  test('updates localized <title> dynamically across routes and on language switch', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    const expectedSpanishTitles: Array<{ path: string; title: string }> = [
      { path: '/', title: 'Inicio · Pawlum' },
      { path: '/books', title: 'Biblioteca · Pawlum' },
      { path: '/series', title: 'Sagas · Pawlum' },
      { path: '/stats', title: 'Estadísticas · Pawlum' },
      { path: '/settings', title: 'Ajustes · Pawlum' },
      { path: '/about', title: 'Acerca de · Pawlum' },
    ];

    for (const entry of expectedSpanishTitles) {
      await page.goto(entry.path);
      await expect(page).toHaveTitle(entry.title);
    }

    // Switch locale on /settings and verify <title> updates immediately without reload
    await page.goto('/settings');
    await page.locator('#settings-language').click();
    await page.locator('#settings-language-listbox [role="option"][data-value="en"]').click();
    await expect(page).toHaveTitle('Settings · Pawlum');

    await page.goto('/books');
    await expect(page).toHaveTitle('Library · Pawlum');
  });

  test('focuses Skip-to-Main link on first Tab and jumps to #main-content across viewports', async ({
    page,
  }) => {
    for (const viewport of [
      { width: 1280, height: 800 },
      { width: 375, height: 812 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/');

      await page.keyboard.press('Tab');
      const skipLink = page.locator('[data-testid="skip-to-main-link"]');
      await expect(skipLink).toBeFocused();

      await page.keyboard.press('Enter');
      await expect(page.locator('#main-content')).toBeFocused();
    }
  });

  test('supports Ctrl+K Command Palette, N / ? shortcuts, and keyboardShortcutsEnabled toggle', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    const seededBook: Book = {
      id: 'shortcut-book-1',
      title: 'El Nombre del Viento',
      author: 'Patrick Rothfuss',
      format: 'Físico',
      status: 'reading',
      currentPage: 150,
      totalPages: 650,
      createdAt: '2026-03-01T10:00:00.000Z',
      updatedAt: '2026-03-02T10:00:00.000Z',
    };

    await page.goto('/about');
    await page.evaluate(async (book) => {
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('bookstackDB');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['books'], 'readwrite');
          tx.objectStore('books').put(book);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    }, seededBook);

    await page.goto('/');

    // Ctrl+K opens Command Palette, filters books, and navigates on Enter
    await page.keyboard.press('Control+k');
    const paletteDialog = page.locator('[data-testid="command-palette-dialog"]');
    await expect(paletteDialog).toBeVisible();

    const paletteInput = page.locator('[data-testid="command-palette-input"]');
    await expect(paletteInput).toBeFocused();
    await paletteInput.fill('El Nombre del Viento');
    await expect(page.locator('[data-testid="command-palette-item-0"]')).toContainText(
      'El Nombre del Viento'
    );
    await page.keyboard.press('Enter');
    await expect(paletteDialog).toBeHidden();
    await expect(page).toHaveURL(/\/books/);

    // The selected book opens in a detail dialog; close it before using global shortcuts.
    await expect(page.locator('app-book-detail-modal [role="dialog"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('app-book-detail-modal [role="dialog"]')).toBeHidden();

    // ? opens Command Palette shortcuts cheatsheet, Escape closes it
    await page.keyboard.press('?');
    await expect(page.locator('[data-testid="command-palette-shortcuts-view"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(paletteDialog).toBeHidden();

    // / from / navigates to /books and focuses #catalog-search-input
    await page.goto('/');
    await page.keyboard.press('/');
    await expect(page).toHaveURL(/\/books/);
    await expect(page.locator('#catalog-search-input')).toBeFocused();
    await page.locator('#catalog-search-input').blur();

    // N opens Create Book modal
    await page.keyboard.press('n');
    await expect(page.locator('#create-modal-title')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#create-modal-title')).toBeHidden();

    // Disable keyboardShortcutsEnabled in Settings -> N must no longer open Create Book modal
    await page.goto('/settings');
    const shortcutsToggle = page.locator('[data-testid="keyboard-shortcuts-toggle"]');
    await expect(shortcutsToggle).toHaveAttribute('aria-checked', 'true');
    await shortcutsToggle.click();
    await expect(shortcutsToggle).toHaveAttribute('aria-checked', 'false');

    await page.goto('/books');
    await page.keyboard.press('n');
    await expect(page.locator('#create-modal-title')).toBeHidden();
  });

  test('shows 5-second Undo toast on book deletion and restores book with reading logs', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    const book: Book = {
      id: 'undo-book-1',
      title: 'Dune Undo Test',
      author: 'Frank Herbert',
      format: 'Físico',
      status: 'reading',
      currentPage: 80,
      totalPages: 500,
      createdAt: '2026-03-01T10:00:00.000Z',
      updatedAt: '2026-03-02T10:00:00.000Z',
    };

    const log: ReadingLog = {
      id: 'undo-log-1',
      bookId: 'undo-book-1',
      date: '2026-03-02',
      pagesRead: 40,
      minutesSpent: 35,
      createdAt: '2026-03-02T10:00:00.000Z',
    };

    await page.goto('/about');
    await page.evaluate(
      async ({ seededBook, seededLog }) => {
        await new Promise<void>((resolve, reject) => {
          const req = indexedDB.open('bookstackDB');
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction(['books', 'readingLogs'], 'readwrite');
            tx.objectStore('books').put(seededBook);
            tx.objectStore('readingLogs').put(seededLog);
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        });
      },
      { seededBook: book, seededLog: log }
    );

    await page.goto('/books');
    await expect(
      page.getByRole('button', { name: 'Ver detalles: Dune Undo Test', exact: true }).first()
    ).toBeVisible();

    await page.getByRole('button', { name: 'Eliminar Dune Undo Test' }).click();
    const confirmDialog = page.locator('app-confirm-dialog [role="alertdialog"]');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Eliminar', exact: true }).click();
    await expect(confirmDialog).toBeHidden();

    // Verify Undo toast appears and restores the book + its reading log
    const toast = page.locator('[data-testid="global-toast"]');
    const undoBtn = page.locator('[data-testid="global-toast-action-btn"]');
    await expect(toast).toBeVisible();
    await expect(undoBtn).toBeVisible();
    await undoBtn.click();

    await expect(
      page.getByRole('button', { name: 'Ver detalles: Dune Undo Test', exact: true }).first()
    ).toBeVisible();

    const restoredLogExists = await page.evaluate(async () => {
      return await new Promise<boolean>((resolve, reject) => {
        const req = indexedDB.open('bookstackDB');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['readingLogs'], 'readonly');
          const getReq = tx.objectStore('readingLogs').get('undo-log-1');
          getReq.onsuccess = () => {
            db.close();
            resolve(Boolean(getReq.result));
          };
          getReq.onerror = () => reject(getReq.error);
        };
      });
    });
    expect(restoredLogExists).toBe(true);
  });
});
