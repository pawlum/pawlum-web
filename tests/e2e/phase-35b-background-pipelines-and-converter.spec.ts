import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, Page, test } from '@playwright/test';

const SAMPLE_MD_PATH = resolve(__dirname, 'fixtures/sample-book.md');

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(overflow).toBe(false);
}

async function assertMinTouchTarget(page: Page, selector: string, minPx = 44): Promise<void> {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, `Expected bounding box for ${selector}`).not.toBeNull();
  expect(box?.height ?? 0, `Expected ${selector} height >= ${minPx}px`).toBeGreaterThanOrEqual(
    minPx
  );
  expect(box?.width ?? 0, `Expected ${selector} width >= ${minPx}px`).toBeGreaterThanOrEqual(minPx);
}

function attachErrorCollector(page: Page): string[] {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  return consoleErrors;
}

async function importEbookAsNewBook(
  page: Page,
  filePathOrPayload: string | { name: string; mimeType: string; buffer: Buffer },
  expectedTitle?: string
): Promise<void> {
  await page.goto('/books');
  await page.getByTestId('top-header-add-book-btn').click();
  await expect(page.locator('#create-modal-title')).toBeVisible();
  await page.getByTestId('create-import-ebook-btn').click();

  const attachDialog = page.locator('app-ebook-attach-modal [role="dialog"]');
  await expect(attachDialog).toBeVisible();
  await attachDialog.locator('input[type="file"]').setInputFiles(filePathOrPayload);
  await expect(attachDialog.getByTestId('ebook-selected-summary')).toBeVisible({ timeout: 20000 });

  await attachDialog.getByTestId('ebook-attach-confirm').click();
  await expect(attachDialog).toBeHidden();

  if (expectedTitle) {
    await expect(page.locator('#create-book-title')).toHaveValue(expectedTitle);
  }
  const authorInput = page.locator('#create-book-author');
  if ((await authorInput.inputValue()).trim() === '') {
    await authorInput.fill('Autor de prueba');
  }

  await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
  await expect(page.locator('#create-modal-title')).toBeHidden();
}

function buildLongMarkdownFixture(title: string, chapterCount = 40): Buffer {
  const paragraph =
    'El viento cruzaba la biblioteca silenciosa mientras las páginas antiguas crujían suavemente bajo la luz ámbar de la lámpara de lectura. Cada capítulo abría una nueva puerta hacia mundos desconocidos llenos de misterio, memoria y quietud.';
  const sections = [`# ${title}`, ''];
  for (let i = 1; i <= chapterCount; i++) {
    sections.push(`## Capítulo ${i}`);
    sections.push('');
    for (let p = 0; p < 8; p++) {
      sections.push(paragraph);
      sections.push('');
    }
  }
  return Buffer.from(sections.join('\n'), 'utf8');
}

test.describe('Phase 35B Background Pipelines & Converter E2E', () => {
  test('minimizes .md -> .epub conversion to background, shows pill & panel actions, and supports Escape, backdrop close, and clear finished on desktop', async ({
    page,
  }) => {
    const consoleErrors = attachErrorCollector(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    const longMd = buildLongMarkdownFixture('Cronica de Prueba Larga', 45);
    await importEbookAsNewBook(page, {
      name: 'cronica-larga.md',
      mimeType: 'text/markdown',
      buffer: longMd,
    });

    await page
      .getByRole('button', { name: /Ver detalles:/i })
      .first()
      .click();
    await expect(page.getByTestId('detail-ebook-format-badge')).toContainText(/md/i);

    await page.getByTestId('detail-convert-ebook-btn').click();
    const modal = page.getByTestId('ebook-converter-modal');
    await expect(modal).toBeVisible({ timeout: 15000 });

    await page.getByTestId('converter-target-epub').click();
    await page.getByTestId('converter-start-btn').click();

    // Minimize to background if still in progress; otherwise close once complete
    const minimizeBtn = page.getByTestId('ebook-converter-minimize-btn');
    const resultBox = page.getByTestId('converter-modal-result');
    await expect(minimizeBtn.or(resultBox)).toBeVisible({ timeout: 15000 });

    if (await minimizeBtn.isVisible()) {
      await minimizeBtn.click({ timeout: 3000 }).catch(() => {
        // Fast worker may finish and detach minimize button mid-click.
      });
    }
    if (await modal.isVisible()) {
      const closeBtn = page.getByTestId('converter-modal-close-btn');
      if (await closeBtn.isVisible()) {
        await closeBtn.click();
      }
    }
    await expect(modal).toBeHidden({ timeout: 10000 });

    // Close detail modal so header pill & panel are clickable
    await page.keyboard.press('Escape');
    await expect(page.locator('app-book-detail-modal')).toHaveCount(0, { timeout: 5000 });

    // Header pill must be visible on /books
    const headerPill = page.getByTestId('background-tasks-pill-header');
    await expect(headerPill).toBeVisible({ timeout: 15000 });

    // Open panel and wait for completion
    await headerPill.click();
    const panel = page.getByTestId('background-tasks-panel');
    await expect(panel).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const taskItem = panel.locator('[data-testid^="bg-task-item-"]').first();
    await expect(taskItem).toHaveAttribute('data-task-status', 'completed', { timeout: 25000 });

    // Completed .epub conversion exposes Download + Replace eBook (2 actions)
    const actionBtns = taskItem.getByTestId('bg-task-action-btn');
    await expect(actionBtns).toHaveCount(2);

    // Trigger download from background task panel and confirm non-empty .epub
    const downloadPromise = page.waitForEvent('download');
    await actionBtns.first().click();
    const download = await downloadPromise;
    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.epub$/);
    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();
    if (downloadedPath) {
      const info = await stat(downloadedPath);
      expect(info.size).toBeGreaterThan(0);
    }

    // Close panel via Escape
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();

    // Reopen and close via backdrop click
    await headerPill.click();
    await expect(panel).toBeVisible();
    await page.getByTestId('background-tasks-backdrop').click({ position: { x: 20, y: 20 } });
    await expect(panel).toBeHidden();

    // Reopen and clear finished tasks (auto-closes panel & hides pill when no tasks remain)
    await headerPill.click();
    await expect(panel).toBeVisible();
    const clearBtn = page.getByTestId('bg-task-clear-btn');
    await expect(clearBtn).toBeVisible();
    await clearBtn.click();
    await expect(panel).toBeHidden();
    await expect(headerPill).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
  });

  test('renders Download-only action (no Replace eBook) for .rtf conversion on mobile bottom-sheet with >=44px touch targets', async ({
    page,
  }) => {
    const consoleErrors = attachErrorCollector(page);
    await page.setViewportSize({ width: 375, height: 812 });

    await importEbookAsNewBook(page, SAMPLE_MD_PATH, 'Capitulo 1: Despertar');
    await assertNoHorizontalOverflow(page);

    await page
      .getByRole('button', { name: 'Ver detalles: Capitulo 1: Despertar', exact: true })
      .first()
      .click();
    await page.getByTestId('detail-convert-ebook-btn').click();
    const modal = page.getByTestId('ebook-converter-modal');
    await expect(modal).toBeVisible({ timeout: 15000 });

    await page.getByTestId('converter-target-rtf').click();
    await page.getByTestId('converter-start-btn').click();

    await expect(page.getByTestId('converter-modal-result')).toBeVisible({ timeout: 25000 });
    await expect(page.getByTestId('converter-rtf-download-only-notice')).toBeVisible();
    await expect(page.getByTestId('converter-replace-btn')).toHaveCount(0);

    await page.getByTestId('converter-modal-close-btn').click();
    await expect(modal).toBeHidden({ timeout: 10000 });

    // Close detail modal so background pill & bottom-sheet are cleanly accessible
    await page.keyboard.press('Escape');

    const headerPill = page.getByTestId('background-tasks-pill-header');
    await expect(headerPill).toBeVisible({ timeout: 10000 });
    await headerPill.click();

    const panel = page.getByTestId('background-tasks-panel');
    await expect(panel).toBeVisible();

    const taskItem = panel.locator('[data-testid^="bg-task-item-"]').first();
    await expect(taskItem).toHaveAttribute('data-task-status', 'completed', { timeout: 15000 });

    // Download only for .rtf — no Replace eBook action
    const actionBtns = taskItem.getByTestId('bg-task-action-btn');
    await expect(actionBtns).toHaveCount(1);

    // Touch targets & zero horizontal overflow at 375x812 and 320x568
    for (const vp of [
      { width: 375, height: 812 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(vp);
      await assertNoHorizontalOverflow(page);
      await assertMinTouchTarget(page, '[data-testid="bg-task-close-btn"]');
      await assertMinTouchTarget(page, '[data-testid="bg-task-action-btn"]');
    }

    await page.getByTestId('bg-task-close-btn').click();
    await expect(panel).toBeHidden();

    expect(consoleErrors).toEqual([]);
  });

  test('tracks .ZIP backup export via floating pill on headerless /settings?tab=data and allows navigation & clearing under reduced motion', async ({
    page,
  }) => {
    const consoleErrors = attachErrorCollector(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto('/settings?tab=data');
    await assertNoHorizontalOverflow(page);

    const exportZipBtn = page.getByTestId('export-zip-btn');
    await expect(exportZipBtn).toBeVisible();

    // Prevent the 5s default auto-dismiss from clearing the pill mid-assertion on fast exports
    const downloadPromise = page.waitForEvent('download', { timeout: 10000 });
    await exportZipBtn.click();

    // Header is hidden on /settings, so floating fallback pill must appear
    await expect(page.getByTestId('background-tasks-pill-header')).toHaveCount(0);
    const floatingPill = page.getByTestId('background-tasks-pill-floating');
    await expect(floatingPill).toBeVisible({ timeout: 10000 });

    const download = await downloadPromise;
    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.zip$/);

    // Mobile 320x568 with reduced motion check
    await page.setViewportSize({ width: 320, height: 568 });
    await assertNoHorizontalOverflow(page);

    await floatingPill.click();
    const panel = page.getByTestId('background-tasks-panel');
    await expect(panel).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await assertMinTouchTarget(page, '[data-testid="bg-task-close-btn"]');

    const taskItem = panel.locator('[data-testid^="bg-task-item-"]').first();
    await expect(taskItem).toHaveAttribute('data-task-status', 'completed', { timeout: 15000 });

    // Verify SPA navigation is never blocked while task center holds a completed task
    await page.getByTestId('bg-task-close-btn').click();
    await expect(panel).toBeHidden();
    await page.locator('app-bottom-nav').getByRole('link', { name: 'Libros' }).click();
    await expect(page).toHaveURL(/\/books/);
    await assertNoHorizontalOverflow(page);

    // Header pill persists on /books until dismissed/cleared
    const headerPill = page.getByTestId('background-tasks-pill-header');
    await expect(headerPill).toBeVisible();
    await headerPill.click();
    await expect(panel).toBeVisible();
    await page.getByTestId('bg-task-clear-btn').click();
    await expect(panel).toBeHidden();
    await expect(headerPill).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
  });
});
