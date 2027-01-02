import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, Page, test } from '@playwright/test';

const SAMPLE_MD_PATH = resolve(__dirname, 'fixtures/sample-book.md');
const SAMPLE_TXT_PATH = resolve(__dirname, 'fixtures/sample-book.txt');
const SAMPLE_PDF_PATH = resolve(__dirname, 'fixtures/sample-book.pdf');

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(overflow).toBe(false);
}

async function assertMinTouchHeight(page: Page, selector: string, minPx = 44): Promise<void> {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, `Expected bounding box for ${selector}`).not.toBeNull();
  expect(box?.height ?? 0, `Expected ${selector} height >= ${minPx}px`).toBeGreaterThanOrEqual(
    minPx
  );
}

async function importEbookAsNewBook(
  page: Page,
  filePath: string,
  expectedTitle?: string,
  manualPhysicalPages?: number
): Promise<void> {
  await page.goto('/books');
  await page.getByTestId('top-header-add-book-btn').click();
  await expect(page.locator('#create-modal-title')).toBeVisible();
  await page.getByTestId('create-import-ebook-btn').click();

  const attachDialog = page.locator('app-ebook-attach-modal [role="dialog"]');
  await expect(attachDialog).toBeVisible();
  await attachDialog.locator('input[type="file"]').setInputFiles(filePath);
  await expect(attachDialog.getByTestId('ebook-selected-summary')).toBeVisible({ timeout: 20000 });

  if (manualPhysicalPages !== undefined) {
    await attachDialog.getByTestId('strategy-manual-physical').click();
    await attachDialog.getByTestId('manual-physical-pages-input').fill(String(manualPhysicalPages));
  }

  await attachDialog.getByTestId('ebook-attach-confirm').click();
  await expect(attachDialog).toBeHidden();

  if (expectedTitle) {
    await expect(page.locator('#create-book-title')).toHaveValue(expectedTitle);
  }
  const authorInput = page.locator('#create-book-author');
  if ((await authorInput.inputValue()).trim() === '') {
    await authorInput.fill('Autor de prueba');
  }
  if (manualPhysicalPages !== undefined) {
    await expect(page.locator('#create-book-total-pages')).toHaveValue(String(manualPhysicalPages));
  }

  await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
  await expect(page.locator('#create-modal-title')).toBeHidden();
}

test.describe('Phase 34B Local eBook Format Converter E2E', () => {
  test('converts .md to .epub in BookDetailModal, downloads, replaces linked eBook preserving totalPages, and opens in reader', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });

    // Seed a book with sample-book.md attached and physical totalPages = 250
    await importEbookAsNewBook(page, SAMPLE_MD_PATH, 'Capitulo 1: Despertar', 250);

    // Open Book Detail Modal
    await page
      .getByRole('button', { name: 'Ver detalles: Capitulo 1: Despertar', exact: true })
      .first()
      .click();
    await expect(page.getByTestId('detail-ebook-format-badge')).toContainText(/md/i);
    await expect(page.locator('app-book-detail-modal')).toContainText('250');

    // Open lazy Converter Modal
    await page.getByTestId('detail-convert-ebook-btn').click();
    const modal = page.getByTestId('ebook-converter-modal');
    await expect(modal).toBeVisible({ timeout: 15000 });
    await assertNoHorizontalOverflow(page);

    // Select EPUB target and convert
    await page.getByTestId('converter-target-epub').click();
    await expect(page.getByTestId('converter-target-epub')).toHaveAttribute('aria-pressed', 'true');
    await assertMinTouchHeight(page, '[data-testid="converter-start-btn"]');
    await page.getByTestId('converter-start-btn').click();

    await expect(page.getByTestId('converter-modal-result')).toBeVisible({ timeout: 25000 });
    await expect(page.getByTestId('converter-download-btn')).toBeVisible();
    await expect(page.getByTestId('converter-replace-btn')).toBeVisible();

    // Verify download triggers a non-empty .epub file
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('converter-download-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.epub$/);
    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();
    if (downloadedPath) {
      const info = await stat(downloadedPath);
      expect(info.size).toBeGreaterThan(0);
    }

    // Replace linked eBook, confirm warning dialog, and verify modal closes, format updates to EPUB, totalPages preserved
    await page.getByTestId('converter-replace-btn').click();
    const confirmDialog = page.locator('app-confirm-dialog [role="alertdialog"]');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.locator('button').last().click();
    await expect(confirmDialog).toBeHidden();
    await expect(modal).toBeHidden({ timeout: 20000 });
    await expect(page.getByTestId('detail-ebook-format-badge')).toContainText(/epub/i);
    await expect(page.locator('app-book-detail-modal')).toContainText('250');

    // Open the newly converted EPUB in the reader
    await page.getByTestId('detail-read-ebook-cta').click();
    await expect(page).toHaveURL(/\/reader\//);
    await expect(page.getByTestId('reader-viewport-host')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('reader-progress-badge')).toBeVisible({ timeout: 15000 });

    // Mobile check on reader after conversion
    await page.setViewportSize({ width: 375, height: 812 });
    await assertNoHorizontalOverflow(page);

    expect(consoleErrors).toEqual([]);
  });

  test('shows PDF exclusion notice without PDF -> EPUB option in BookDetailModal and handles mobile viewports', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });

    await importEbookAsNewBook(page, SAMPLE_PDF_PATH, 'Manual de Lectura Pawlum', 320);

    await page
      .getByRole('button', { name: 'Ver detalles: Manual de Lectura Pawlum', exact: true })
      .first()
      .click();
    await expect(page.getByTestId('detail-ebook-format-badge')).toContainText(/pdf/i);

    await page.getByTestId('detail-convert-ebook-btn').click();
    const modal = page.getByTestId('ebook-converter-modal');
    await expect(modal).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('converter-pdf-notice')).toBeVisible();
    await expect(page.getByTestId('converter-target-epub')).toHaveCount(0);
    await expect(page.getByTestId('converter-start-btn')).toHaveCount(0);
    await expect(page.getByTestId('converter-open-reader-btn')).toBeVisible();

    // Responsive symmetry & overflow check on converter modal
    for (const vp of [
      { width: 375, height: 812 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(vp);
      await assertNoHorizontalOverflow(page);
      await assertMinTouchHeight(page, '[data-testid="converter-open-reader-btn"]');
    }

    await page.getByTestId('converter-modal-close-btn').click();
    await expect(modal).toBeHidden();

    expect(consoleErrors).toEqual([]);
  });

  test('runs standalone converter in /settings?tab=data via Settings Search, downloads .pdf, checks PDF notice & limitations toggle across viewports', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });

    // Discover converter via Settings Search
    await page.goto('/settings');
    await page.getByTestId('settings-search-input').fill('conversor');
    const searchResult = page.getByTestId('settings-search-result-ebook-converter');
    await expect(searchResult).toBeVisible();
    await searchResult.click();

    await expect(page).toHaveURL(/tab=data/);
    const panel = page.getByTestId('settings-ebook-converter-panel');
    await expect(panel).toBeVisible({ timeout: 15000 });
    await assertNoHorizontalOverflow(page);

    // Limitations toggle
    await expect(page.getByTestId('converter-panel-limitations-note')).toHaveCount(0);
    await assertMinTouchHeight(page, '[data-testid="converter-panel-limitations-toggle"]');
    await page.getByTestId('converter-panel-limitations-toggle').click();
    await expect(page.getByTestId('converter-panel-limitations-note')).toBeVisible();
    await page.getByTestId('converter-panel-limitations-toggle').click();
    await expect(page.getByTestId('converter-panel-limitations-note')).toHaveCount(0);

    // PDF exclusion check in standalone panel
    await page.getByTestId('converter-panel-file-input').setInputFiles(SAMPLE_PDF_PATH);
    await expect(page.getByTestId('converter-panel-pdf-notice')).toBeVisible();
    await expect(page.getByTestId('converter-panel-target-epub')).toHaveCount(0);
    await expect(page.getByTestId('converter-panel-convert-btn')).toHaveCount(0);
    await page.getByTestId('converter-panel-clear-btn').click();
    await expect(page.getByTestId('converter-panel-dropzone')).toBeVisible();

    // TXT -> PDF conversion and download
    await page.getByTestId('converter-panel-file-input').setInputFiles(SAMPLE_TXT_PATH);
    await expect(page.getByTestId('converter-panel-source-badge')).toContainText(/txt/i);
    await page.getByTestId('converter-panel-target-pdf').click();
    await expect(page.getByTestId('converter-panel-target-pdf')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await assertMinTouchHeight(page, '[data-testid="converter-panel-convert-btn"]');
    await page.getByTestId('converter-panel-convert-btn').click();

    await expect(page.getByTestId('converter-panel-result')).toBeVisible({ timeout: 25000 });
    await expect(page.getByTestId('converter-panel-download-btn')).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('converter-panel-download-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();
    if (downloadedPath) {
      const info = await stat(downloadedPath);
      expect(info.size).toBeGreaterThan(0);
    }

    // Mobile viewports check (375x812 and 320x568)
    for (const vp of [
      { width: 375, height: 812 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(vp);
      await assertNoHorizontalOverflow(page);
      await assertMinTouchHeight(page, '[data-testid="converter-panel-download-btn"]');
    }

    expect(consoleErrors).toEqual([]);
  });
});
