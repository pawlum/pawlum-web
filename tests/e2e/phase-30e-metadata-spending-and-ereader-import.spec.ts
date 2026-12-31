import { expect, test, type Page } from '@playwright/test';

const VIEWPORTS = [
  { width: 320, height: 740, label: '320px' },
  { width: 375, height: 812, label: '375px' },
  { width: 412, height: 915, label: '412px (Pixel 10)' },
  { width: 1280, height: 800, label: '1280px' },
] as const;

const TODAY_ISO = new Date().toISOString().slice(0, 10);

const KOREADER_LUA_FIXTURE = `return {
  ["doc_props"] = {
    ["title"] = "Dune",
    ["authors"] = "Frank Herbert",
    ["identifiers"] = "isbn:978-0-441-17271-9",
  },
  ["doc_pages"] = 600,
  ["percent_finished"] = 0.55,
  ["summary"] = {
    ["status"] = "reading",
    ["modified"] = "${TODAY_ISO}",
  },
  ["bookmarks"] = {
    [1] = {
      ["text"] = "Fear is the mind-killer.",
      ["note"] = "Iconic Bene Gesserit litany",
      ["chapter"] = "Chapter 1",
      ["pageno"] = 18,
      ["datetime"] = "${TODAY_ISO} 21:00:00",
    },
    [2] = {
      ["text"] = "He who controls the spice controls the universe.",
      ["chapter"] = "Chapter 4",
      ["pageno"] = 120,
      ["datetime"] = "${TODAY_ISO} 22:15:00",
    },
  },
}`;

const KOBO_TXT_FIXTURE = `Project Hail Mary (Andy Weir)

Chapter: Chapter 1
I am a scientist. Now I am a scientist with amnesia.
Note: Great opening voice.

Jazz hands!`;

async function assertNoOverflow(page: Page, context: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth, `Horizontal overflow on ${context}`).toBeLessThanOrEqual(
    metrics.innerWidth
  );
}

function attachErrorCollectors(page: Page): { consoleErrors: string[]; pageErrors: string[] } {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      // Ignore benign network errors when offline/external covers are absent in test env
      if (!text.includes('net::ERR_')) {
        consoleErrors.push(text);
      }
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  return { consoleErrors, pageErrors };
}

async function createFullMetadataBook(page: Page): Promise<void> {
  const addTrigger = page.getByRole('button', {
    name: /Añadir mi primer libro|Añadir libro|Crear nuevo libro/i,
  });
  await addTrigger.first().click();
  await expect(page.locator('#create-modal-title')).toBeVisible();

  // Touch & clear required title on About, then switch to Advanced to verify tab error badge
  await page.locator('#create-book-title').fill('x');
  await page.locator('#create-book-title').fill('');
  await page.locator('#create-book-title').blur();
  await page.getByTestId('book-form-tab-advanced').click();
  await expect(page.getByTestId('book-form-panel-advanced')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Añadir libro', exact: true })).toBeDisabled();
  await expect(page.getByTestId('book-form-tab-error-about')).toBeVisible();

  // Switch to About tab and fill core fields
  await page.getByTestId('book-form-tab-about').click();
  await expect(page.getByTestId('book-form-panel-about')).toBeVisible();
  await page.locator('#create-book-title').fill('Dune');
  await page.locator('#create-book-author').fill('Frank Herbert');
  await page.locator('#create-book-total-pages').fill('600');
  await page.locator('#create-book-total-chapters').fill('48');

  // Switch to Publishing tab
  await page.getByTestId('book-form-tab-publishing').click();
  await expect(page.getByTestId('book-form-panel-publishing')).toBeVisible();
  await page.locator('#create-book-publisher').fill('Debolsillo');
  await page.locator('#create-book-isbn').fill('978-0-441-17271-9');
  await page.locator('#create-book-asin').fill('B00B7NPRY8');
  await page.locator('#create-book-language').fill('es');
  const translatorInput = page.locator('#create-book-translators');
  await translatorInput.fill('Domingo Santos');
  await translatorInput.press('Enter');

  // Switch to Advanced tab
  await page.getByTestId('book-form-tab-advanced').click();
  await expect(page.getByTestId('book-form-panel-advanced')).toBeVisible();
  await page.getByTestId('literary-category-fiction').click();
  await page.locator('#create-book-ownership').click();
  await page.locator('#create-book-ownership-listbox [role="option"][data-value="owned"]').click();
  await page.locator('#create-book-purchase-price').fill('24.50');
  await page.locator('#create-book-purchase-currency').click();
  await page
    .locator('#create-book-purchase-currency-listbox [role="option"][data-value="EUR"]')
    .click();
  await page.locator('#create-book-purchase-date').fill(TODAY_ISO);

  // Check overflow on create modal at desktop width before saving
  await assertNoOverflow(page, 'Create Book modal (1280px)');

  await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
  await expect(page.locator('#create-modal-title')).toBeHidden();
}

test.describe('Phase 30E: 3-Tab Metadata Sheet, Ownership Spending & Local eReader Import', () => {
  test('3-tab book metadata persists across reload and displays in BookDetailModal + /stats spending widget', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await createFullMetadataBook(page);

    // Reload to verify IndexedDB persistence and open BookDetailModal from /books
    await page.goto('/books');
    await page.reload();
    const duneDetailBtn = page
      .getByRole('button', { name: 'Ver detalles: Dune', exact: true })
      .first();
    await expect(duneDetailBtn).toBeVisible();

    // Open BookDetailModal and assert all Phase 30E fields render
    await duneDetailBtn.click();
    const detailPanel = page.locator('app-book-detail-modal .modal-panel');
    await expect(detailPanel).toBeVisible();
    await expect(page.getByTestId('detail-asin')).toContainText('B00B7NPRY8');
    await expect(page.getByTestId('detail-language')).toContainText('es');
    await expect(page.getByTestId('detail-translators')).toContainText('Domingo Santos');
    await expect(page.getByTestId('detail-literary-category')).toBeVisible();
    await expect(page.getByTestId('detail-ownership-status')).toBeVisible();
    await expect(page.getByTestId('detail-purchase-info')).toContainText(/24[,.]50/);
    await page.keyboard.press('Escape');
    await expect(detailPanel).toBeHidden();

    // Navigate to /stats and scroll to trigger @defer (on viewport) for Ownership & Spending widget
    await page.goto('/stats');
    const spendingWidget = page.getByTestId('ownership-spending-widget');
    for (let step = 0; step < 6; step++) {
      if ((await spendingWidget.count()) > 0) break;
      await page.evaluate((y) => window.scrollTo(0, y), (step + 1) * 900);
      await page.waitForTimeout(150);
    }
    await spendingWidget.scrollIntoViewIfNeeded();
    await expect(spendingWidget).toBeVisible();
    await expect(page.getByTestId('ownership-row-owned')).toContainText('1');
    await expect(page.getByTestId('spend-period-value')).toContainText(/24[,.]50/);
    await expect(page.getByTestId('spend-alltime-value')).toContainText(/24[,.]50/);

    // Responsive overflow audit on /stats
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await spendingWidget.scrollIntoViewIfNeeded();
      await assertNoOverflow(page, `/stats Ownership & Spending @ ${vp.label}`);
    }

    expect(consoleErrors, 'Console errors during metadata & stats flow').toEqual([]);
    expect(pageErrors, 'Page errors during metadata & stats flow').toEqual([]);
  });

  test('local KOReader .lua import matches existing book, deduplicates re-import, and Kobo .txt imports cleanly', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Create target book for matching
    await createFullMetadataBook(page);

    // Go to /settings?tab=data and open eReader import modal
    await page.goto('/settings?tab=data');
    const importBtn = page.getByTestId('import-source-ereader-btn');
    await importBtn.scrollIntoViewIfNeeded();
    await expect(importBtn).toBeVisible();
    await importBtn.click();

    const modal = page.getByTestId('ereader-import-modal');
    await expect(modal).toBeVisible();

    // Upload KOReader .lua fixture
    await page.getByTestId('ereader-import-file-input').setInputFiles({
      name: 'Dune.lua',
      mimeType: 'text/plain',
      buffer: Buffer.from(KOREADER_LUA_FIXTURE, 'utf-8'),
    });

    await expect(page.getByTestId('ereader-import-preview')).toBeVisible();
    await expect(page.getByTestId('ereader-summary-books')).toContainText('1');
    await expect(page.getByTestId('ereader-summary-new-annotations')).toContainText('2');
    await expect(page.getByTestId('ereader-summary-duplicates')).toContainText('0');

    // Commit import
    await page.getByTestId('ereader-commit-btn').click();
    await expect(page.getByTestId('ereader-import-done')).toBeVisible();
    await expect(page.getByTestId('ereader-done-annotations')).toContainText('2');

    // Re-import the exact same .lua file to verify deduplication (0 new / 2 duplicates)
    await page.getByTestId('ereader-import-another-btn').click();
    await page.getByTestId('ereader-import-file-input').setInputFiles({
      name: 'Dune.lua',
      mimeType: 'text/plain',
      buffer: Buffer.from(KOREADER_LUA_FIXTURE, 'utf-8'),
    });
    await expect(page.getByTestId('ereader-import-preview')).toBeVisible();
    await expect(page.getByTestId('ereader-summary-new-annotations')).toContainText('0');
    await expect(page.getByTestId('ereader-summary-duplicates')).toContainText('2');

    // Check overflow on eReader import modal at all viewports
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertNoOverflow(page, `eReader import modal @ ${vp.label}`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    // Import Kobo .txt highlights fixture
    await page.getByTestId('ereader-back-btn').click();
    await page.getByTestId('ereader-import-file-input').setInputFiles({
      name: 'project-hail-mary.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(KOBO_TXT_FIXTURE, 'utf-8'),
    });
    await expect(page.getByTestId('ereader-import-preview')).toBeVisible();
    await expect(page.getByTestId('ereader-summary-books')).toContainText('1');
    await expect(page.getByTestId('ereader-summary-new-annotations')).toContainText('2');
    await page.getByTestId('ereader-commit-btn').click();
    await expect(page.getByTestId('ereader-import-done')).toBeVisible();
    await expect(page.getByTestId('ereader-done-created')).toContainText('1');
    await page.getByTestId('ereader-done-btn').click();
    await expect(modal).toBeHidden();

    // Verify imported KOReader highlights appear in Dune's BookDetailModal
    await page.goto('/books');
    const duneDetailBtn = page
      .getByRole('button', { name: 'Ver detalles: Dune', exact: true })
      .first();
    await expect(duneDetailBtn).toBeVisible();
    await duneDetailBtn.click();
    const detailPanel = page.locator('app-book-detail-modal .modal-panel');
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toContainText('Fear is the mind-killer.');
    await expect(detailPanel).toContainText('He who controls the spice controls the universe.');

    expect(consoleErrors, 'Console errors during eReader import flow').toEqual([]);
    expect(pageErrors, 'Page errors during eReader import flow').toEqual([]);
  });

  test('3-tab Create Book modal has zero horizontal overflow across viewports', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const addTrigger = page.getByRole('button', {
      name: /Añadir mi primer libro|Añadir libro|Crear nuevo libro/i,
    });
    await addTrigger.first().click();
    await expect(page.locator('#create-modal-title')).toBeVisible();

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.getByTestId('book-form-tab-about').click();
      await assertNoOverflow(page, `Create Book About tab @ ${vp.label}`);
      await page.getByTestId('book-form-tab-publishing').click();
      await assertNoOverflow(page, `Create Book Publishing tab @ ${vp.label}`);
      await page.getByTestId('book-form-tab-advanced').click();
      await assertNoOverflow(page, `Create Book Advanced tab @ ${vp.label}`);
    }

    await page.locator('#create-book-purchase-price').fill('-1');
    const badge = page.getByTestId('book-form-tab-error-advanced');
    await expect(badge).toHaveText('1');
    await expect(badge).toHaveAttribute('aria-label', /1/);
    await assertNoOverflow(page, 'Create Book validation badge');
  });
});
