import { resolve } from 'node:path';
import { expect, Page, test } from '@playwright/test';

const SAMPLE_EPUB_PATH = resolve(__dirname, 'fixtures/sample-book.epub');

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
}

async function createBasicBook(
  page: Page,
  title: string,
  author: string,
  pages: number
): Promise<void> {
  await page.goto('/books');
  await page.getByRole('button', { name: 'Crear nuevo libro' }).click();
  await expect(page.locator('#create-modal-title')).toBeVisible();

  await page.locator('#create-book-title').fill(title);
  await page.locator('#create-book-author').fill(author);
  await page.locator('#create-book-total-pages').fill(String(pages));
  await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
  await expect(page.locator('#create-modal-title')).toBeHidden();
}

async function createBookWithSampleEpub(page: Page, totalPages = 300): Promise<void> {
  await page.goto('/books');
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

async function openBookDetail(page: Page, title: string): Promise<void> {
  await page
    .getByRole('button', { name: `Ver detalles: ${title}`, exact: true })
    .first()
    .click();
  const placeholder = page.getByTestId('detail-annotations-placeholder');
  const section = page.getByTestId('book-annotations-section');
  await expect(placeholder.or(section)).toBeVisible();
  await expect(async () => {
    if ((await section.count()) === 0) {
      await placeholder.scrollIntoViewIfNeeded({ timeout: 1000 });
    }
    await expect(section).toBeVisible({ timeout: 1000 });
  }).toPass();
}

test.describe('Phase 25B: Unified Annotations, Recall Widget & Quote Cards E2E', () => {
  test('supports annotations CRUD, filtering, favorites, recall widget, settings toggle, and PNG quote card modal on desktop and mobile', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await createBasicBook(page, 'El Nombre del Viento', 'Patrick Rothfuss', 800);
    await openBookDetail(page, 'El Nombre del Viento');

    // 1. Add a Quote
    await page.getByTestId('annotations-add-btn').click();
    await page.locator('#annotation-type-select').click();
    await page
      .locator('#annotation-type-select-listbox [role="option"][data-value="quote"]')
      .click();
    await page.locator('#annotation-page-input').fill('42');
    await page.locator('#annotation-chapter-input').fill('Prólogo');
    await page
      .locator('#annotation-content-textarea')
      .fill('Hay tres cosas que todo hombre sabio teme.');
    await page.locator('#annotation-commentary-input').fill('Frase inolvidable');
    await page.getByTestId('annotations-save-btn').click();

    // 2. Add a Note
    await page.getByTestId('annotations-add-btn').click();
    await page.locator('#annotation-type-select').click();
    await page
      .locator('#annotation-type-select-listbox [role="option"][data-value="note"]')
      .click();
    await page.locator('#annotation-page-input').fill('88');
    await page
      .locator('#annotation-content-textarea')
      .fill('Recordar la estructura narrativa en tres días.');
    await page.getByTestId('annotations-save-btn').click();

    // 3. Add a Bookmark
    await page.getByTestId('annotations-add-btn').click();
    await page.locator('#annotation-type-select').click();
    await page
      .locator('#annotation-type-select-listbox [role="option"][data-value="bookmark"]')
      .click();
    await page.locator('#annotation-page-input').fill('120');
    await page.locator('#annotation-content-textarea').fill('Llegada a la Posada');
    await page.getByTestId('annotations-save-btn').click();

    await expect(page.locator('[data-testid^="annotation-item-"]')).toHaveCount(3);

    // 4. Filter by Quote, Note, Bookmark, All
    await page.getByTestId('annotations-filter-quote').click();
    await expect(page.locator('[data-testid^="annotation-item-"]')).toHaveCount(1);
    await expect(page.getByText('Hay tres cosas que todo hombre sabio teme.')).toBeVisible();

    await page.getByTestId('annotations-filter-note').click();
    await expect(page.locator('[data-testid^="annotation-item-"]')).toHaveCount(1);
    await expect(page.getByText('Recordar la estructura narrativa en tres días.')).toBeVisible();

    await page.getByTestId('annotations-filter-bookmark').click();
    await expect(page.locator('[data-testid^="annotation-item-"]')).toHaveCount(1);
    await expect(page.getByText('Llegada a la Posada')).toBeVisible();

    await page.getByTestId('annotations-filter-all').click();
    await expect(page.locator('[data-testid^="annotation-item-"]')).toHaveCount(3);

    // 5. Favorite Quote & Edit Note
    await page.getByTestId('annotations-filter-quote').click();
    await page.locator('[data-testid^="annotation-fav-"]').first().click();

    await page.getByTestId('annotations-filter-note').click();
    await page.locator('[data-testid^="annotation-edit-"]').first().click();
    await page.locator('#annotation-content-textarea').fill('Nota editada sobre los tres días.');
    await page.getByTestId('annotations-save-btn').click();
    await expect(page.getByText('Nota editada sobre los tres días.')).toBeVisible();

    // 6. Export Quote Card from BookDetailModal (@defer modal)
    await page.getByTestId('annotations-filter-quote').click();
    await page.locator('[data-testid^="annotation-export-card-"]').first().click();

    const quoteModal = page.getByTestId('quote-card-preview-modal');
    await expect(quoteModal).toBeVisible();
    const canvas = page.getByTestId('quote-card-preview-canvas');
    await expect(canvas).toBeVisible();
    const canvasSize = await canvas.evaluate((el) => {
      const c = el as HTMLCanvasElement;
      return { width: c.width, height: c.height };
    });
    expect(canvasSize.width).toBeGreaterThan(0);
    expect(canvasSize.height).toBeGreaterThan(0);

    // Switch across 4 visual styles and 3 aspect ratios
    await page.getByTestId('quote-card-style-editorial-dark').click();
    await page.getByTestId('quote-card-style-cover-tint').click();
    await page.getByTestId('quote-card-style-warm-paper').click();
    await page.getByTestId('quote-card-style-editorial-light').click();

    await page.getByTestId('quote-card-ratio-4:5').click();
    await page.getByTestId('quote-card-ratio-9:16').click();
    await page.getByTestId('quote-card-ratio-1:1').click();

    // Trigger PNG download
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('quote-card-download-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.png$/i);

    await page.getByTestId('quote-card-close').click();
    await expect(quoteModal).toBeHidden();

    // 7. Reload page and verify IndexedDB v7 persistence
    await page.reload();
    await openBookDetail(page, 'El Nombre del Viento');
    await expect(page.locator('[data-testid^="annotation-item-"]')).toHaveCount(3);
    await expect(page.getByText('Nota editada sobre los tres días.')).toBeVisible();

    // Close detail modal and navigate to Dashboard
    await page.keyboard.press('Escape');
    await page.goto('/');

    // 8. Dashboard Recall Widget
    const recallWidget = page.getByTestId('quote-recall-widget');
    await expect(recallWidget).toBeVisible();
    await expect(page.getByTestId('quote-recall-book-title')).toHaveText('El Nombre del Viento');

    // Shuffle across Quote & Note
    await page.getByTestId('quote-recall-shuffle-btn').click();
    await expect(page.getByTestId('quote-recall-content')).toBeVisible();

    // Open Quote Card Modal from Recall Widget
    await page.getByTestId('quote-recall-export-btn').click();
    await expect(quoteModal).toBeVisible();

    // Check mobile 375px zero horizontal overflow inside Quote Card Modal + Dashboard
    await page.setViewportSize({ width: 375, height: 812 });
    await assertNoHorizontalOverflow(page);
    await page.getByTestId('quote-card-close').click();
    await expect(quoteModal).toBeHidden();
    await assertNoHorizontalOverflow(page);

    // 9. Disable Recall Widget in /settings?tab=general and verify hidden on /
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings?tab=general');
    const recallToggle = page.getByTestId('toggle-dashboard-quote-recall');
    await expect(recallToggle).toHaveAttribute('aria-checked', 'true');
    await recallToggle.click();
    await expect(recallToggle).toHaveAttribute('aria-checked', 'false');

    await page.goto('/');
    await expect(page.getByTestId('quote-recall-widget')).toBeHidden();

    expect(consoleErrors).toEqual([]);
  });

  test('syncs EPUB reader bookmarks bidirectionally with BookDetailModal and supports ?cfi= jump', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await createBookWithSampleEpub(page, 300);
    await openBookDetail(page, 'El Nombre del Viento Ebook');

    // Open reader from BookDetailModal
    await page.getByTestId('detail-read-ebook-cta').click();
    await expect(page).toHaveURL(/\/reader\//);
    await expect(page.getByTestId('reader-progress-badge')).toBeVisible({ timeout: 15000 });

    // Create a CFI bookmark inside /reader/:id
    await page.getByTestId('reader-bookmarks-btn').click();
    await expect(page.getByTestId('reader-bookmarks-drawer')).toBeVisible();
    await page.getByTestId('reader-bookmark-toggle-btn').click();
    await expect(page.getByTestId('reader-bookmarks-count')).toHaveText('1');
    await page.getByTestId('reader-bookmarks-close-btn').click();

    // Return to /books and verify bookmark synced into BookDetailModal
    await page.goto('/books');
    await openBookDetail(page, 'El Nombre del Viento Ebook');
    await expect(page.locator('[data-testid^="annotation-item-"]')).toHaveCount(1);

    // Click "Ir al lector" (?cfi= deep-link) and verify reader opens with ?cfi=
    const jumpBtn = page.locator('[data-testid^="annotation-reader-jump-"]').first();
    await expect(jumpBtn).toBeVisible();
    await jumpBtn.click();
    await expect(page).toHaveURL(/\/reader\/.+\?cfi=/);
    await expect(page.getByTestId('reader-viewport-host')).toBeVisible({ timeout: 15000 });
  });
});
