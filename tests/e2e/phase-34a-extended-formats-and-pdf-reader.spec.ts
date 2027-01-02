import { resolve } from 'node:path';
import { expect, Page, test } from '@playwright/test';

const SAMPLE_PDF_PATH = resolve(__dirname, 'fixtures/sample-book.pdf');
const SAMPLE_MD_PATH = resolve(__dirname, 'fixtures/sample-book.md');
const SAMPLE_TXT_PATH = resolve(__dirname, 'fixtures/sample-book.txt');

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(overflow).toBe(false);
}

async function importEbookAsNewBook(
  page: Page,
  fileInput: string | { name: string; mimeType: string; buffer: Buffer },
  expectedTitle?: string,
  manualPhysicalPages?: number
): Promise<void> {
  await page.goto('/books');
  await page.getByTestId('top-header-add-book-btn').click();
  await expect(page.locator('#create-modal-title')).toBeVisible();
  await page.getByTestId('create-import-ebook-btn').click();

  const attachDialog = page.locator('app-ebook-attach-modal [role="dialog"]');
  await expect(attachDialog).toBeVisible();
  await attachDialog.locator('input[type="file"]').setInputFiles(fileInput);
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

async function openReaderByTitle(page: Page, title: string): Promise<void> {
  await page
    .getByRole('button', { name: `Ver detalles: ${title}`, exact: true })
    .first()
    .click();
  await expect(page.getByTestId('detail-read-ebook-cta')).toBeVisible();
  await page.getByTestId('detail-read-ebook-cta').click();
  await expect(page).toHaveURL(/\/reader\//);
}

test.describe('Phase 34A Extended eBook Formats & Lazy PDF Reader E2E', () => {
  test('imports .md and .txt eBooks, opens in reader with TOC navigation, and sanitizes .html XSS', async ({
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

    // 1. Markdown import + TOC navigation (extractor uses first `#` heading as title)
    await importEbookAsNewBook(page, SAMPLE_MD_PATH, 'Capitulo 1: Despertar');
    await openReaderByTitle(page, 'Capitulo 1: Despertar');
    await expect(page.getByTestId('reader-viewport-host')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('reader-progress-badge')).toBeVisible({ timeout: 15000 });

    await page.getByTestId('reader-toc-btn').click();
    await expect(page.getByTestId('reader-toc-drawer')).toBeVisible();
    await expect(page.getByTestId('reader-toc-item').first()).toBeVisible();
    const mdTocCount = await page.getByTestId('reader-toc-item').count();
    expect(mdTocCount).toBeGreaterThanOrEqual(2);
    await page.getByTestId('reader-toc-item').nth(1).click();
    await assertNoHorizontalOverflow(page);

    // 2. Plain text import + reader open
    await importEbookAsNewBook(page, SAMPLE_TXT_PATH);
    await openReaderByTitle(page, 'sample-book');
    await expect(page.getByTestId('reader-progress-badge')).toBeVisible({ timeout: 15000 });

    // 3. HTML XSS sanitization verification
    const maliciousHtml = Buffer.from(
      `<!doctype html><html><head><title>Safe HTML Test</title></head><body>` +
        `<script>window.__xssExecuted = true;</script>` +
        `<img src="x" onerror="window.__xssExecuted = true">` +
        `<h1>Chapter Safe</h1><p>This sanitized paragraph renders safely.</p>` +
        `</body></html>`,
      'utf8'
    );
    await importEbookAsNewBook(
      page,
      { name: 'safe-xss-check.html', mimeType: 'text/html', buffer: maliciousHtml },
      'Safe HTML Test'
    );
    await openReaderByTitle(page, 'Safe HTML Test');
    await expect(page.getByTestId('reader-progress-badge')).toBeVisible({ timeout: 15000 });

    const xssFlag = await page.evaluate(
      () => (window as unknown as { __xssExecuted?: boolean }).__xssExecuted
    );
    expect(xssFlag).toBeFalsy();
    expect(
      consoleErrors.filter((e) => /Content Security Policy|Refused to execute/i.test(e))
    ).toHaveLength(0);
  });

  test('renders PDF lazily with zoom, outline TOC, search, bookmarks, theme filters, totalPages preservation & mobile parity', async ({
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

    // Attach PDF to a new book while setting manual physical totalPages = 320
    await importEbookAsNewBook(page, SAMPLE_PDF_PATH, 'Manual de Lectura Pawlum', 320);

    // Verify Book.totalPages stayed 320 in details modal, then open PDF reader
    await page
      .getByRole('button', { name: 'Ver detalles: Manual de Lectura Pawlum', exact: true })
      .first()
      .click();
    await expect(page.getByTestId('detail-read-ebook-cta')).toBeVisible();
    await expect(page.locator('app-book-detail-modal')).toContainText('320');
    await page.getByTestId('detail-read-ebook-cta').click();
    await expect(page).toHaveURL(/\/reader\//);
    const readerUrl = page.url();

    // Verify canvas renders via lazy pdfjs-dist worker
    await expect(page.getByTestId('pdf-reader-viewport')).toBeVisible({ timeout: 15000 });
    const canvas = page.getByTestId('pdf-reader-canvas');
    await expect(canvas).toBeVisible({ timeout: 15000 });
    await expect
      .poll(async () =>
        canvas.evaluate((el) => ({
          w: (el as HTMLCanvasElement).width,
          h: (el as HTMLCanvasElement).height,
        }))
      )
      .toEqual(expect.objectContaining({ w: expect.any(Number), h: expect.any(Number) }));
    const dims = await canvas.evaluate((el) => ({
      w: (el as HTMLCanvasElement).width,
      h: (el as HTMLCanvasElement).height,
    }));
    expect(dims.w).toBeGreaterThan(100);
    expect(dims.h).toBeGreaterThan(100);

    // Text layer container mounted
    await expect(page.getByTestId('pdf-reader-text-layer')).toBeAttached();
    await expect(page.getByTestId('reader-progress-badge')).toHaveText('0%');
    await assertNoHorizontalOverflow(page);

    // Outline/TOC navigation to page 3
    await page.getByTestId('reader-toc-btn').click();
    await expect(page.getByTestId('reader-toc-drawer')).toBeVisible();
    const tocItems = page.getByTestId('reader-toc-item');
    await expect(tocItems).toHaveCount(3);
    await tocItems.nth(2).click();
    await expect(page.getByTestId('reader-progress-badge')).toHaveText('100%');

    // In-PDF search jumps to page 2 (50% progress for 3-page PDF)
    await page.getByTestId('reader-search-btn').click();
    await expect(page.getByTestId('reader-search-drawer')).toBeVisible();
    await page.getByTestId('reader-search-input').fill('Constelacion');
    const searchItems = page.getByTestId('reader-search-item');
    await expect(searchItems.first()).toBeVisible({ timeout: 10000 });
    await searchItems.first().click();
    await expect(page.getByTestId('reader-progress-badge')).toHaveText('50%');
    await page.getByTestId('reader-search-close-btn').click();

    // Bookmark page 2
    await page.getByTestId('reader-bookmarks-btn').click();
    await expect(page.getByTestId('reader-bookmarks-drawer')).toBeVisible();
    await page.getByTestId('reader-bookmark-toggle-btn').click();
    await expect(page.locator('[data-testid^="reader-bookmark-item-"]')).toHaveCount(1);
    await page.getByTestId('reader-bookmarks-close-btn').click();

    // Appearance panel: PDF zoom controls visible, typography hidden, theme filter applied
    await page.getByTestId('reader-appearance-btn').click();
    await expect(page.getByTestId('reader-appearance-panel')).toBeVisible();
    await expect(page.getByTestId('reader-pdf-zoom-section')).toBeVisible();
    await expect(page.getByTestId('reader-font-serif')).toHaveCount(0);

    // Check WCAG >=44px touch target on PDF zoom buttons
    const fitPageBox = await page.getByTestId('reader-pdf-zoom-fit-page').boundingBox();
    expect(fitPageBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await page.getByTestId('reader-pdf-zoom-fit-page').click();
    await expect(page.getByTestId('reader-pdf-zoom-fit-page')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.getByTestId('reader-pdf-zoom-increase').click();
    await page.getByTestId('reader-theme-sepia').click();
    await expect(canvas).toHaveCSS('filter', /sepia/);
    await page.getByTestId('reader-theme-midnight').click();
    await expect(canvas).toHaveCSS('filter', /invert/);
    await page.getByTestId('reader-appearance-close').click();

    // Reload restores saved PDF page 2 position (50%)
    await page.waitForTimeout(1000);
    await page.goto(readerUrl);
    await expect(page.getByTestId('pdf-reader-canvas')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('reader-progress-badge')).toHaveText('50%');

    // Mobile viewport check (375x812) — zero horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.getByTestId('pdf-reader-viewport')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Verify Book.totalPages remained preserved at 320 after reading PDF
    await page.getByTestId('reader-back-btn').click();
    await expect(page).toHaveURL(/\/books/);
    await page
      .getByRole('button', { name: 'Ver detalles: Manual de Lectura Pawlum', exact: true })
      .first()
      .click();
    await expect(page.locator('app-book-detail-modal')).toContainText('320');

    // Zero console/CSP/page errors
    expect(consoleErrors).toEqual([]);
  });
});
