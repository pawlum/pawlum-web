import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, Page, test } from '@playwright/test';

const SAMPLE_EPUB_PATH = resolve(__dirname, 'fixtures/sample-book.epub');

function extractZipEntryNames(zipBuffer: Buffer): string[] {
  const names: string[] = [];
  let offset = 0;
  while (offset + 30 <= zipBuffer.length) {
    const signature = zipBuffer.readUInt32LE(offset);
    if (signature !== 0x04034b50) {
      break;
    }
    const compression = zipBuffer.readUInt16LE(offset + 8);
    const compressedSize = zipBuffer.readUInt32LE(offset + 18);
    const fileNameLength = zipBuffer.readUInt16LE(offset + 26);
    const extraLength = zipBuffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const nameEnd = nameStart + fileNameLength;
    names.push(zipBuffer.subarray(nameStart, nameEnd).toString('utf8'));
    // If data descriptor bit is used (unlikely for store/fflate without descriptor), fallback to central dir
    if (
      compression === 8 &&
      compressedSize === 0 &&
      (zipBuffer.readUInt16LE(offset + 6) & 0x08) !== 0
    ) {
      break;
    }
    offset = nameEnd + extraLength + compressedSize;
  }

  if (names.length > 0 && offset <= zipBuffer.length) {
    return names;
  }

  // Fallback: scan central directory headers (0x02014b50)
  const cdNames: string[] = [];
  let pos = 0;
  while (pos + 46 <= zipBuffer.length) {
    if (zipBuffer.readUInt32LE(pos) === 0x02014b50) {
      const fnLen = zipBuffer.readUInt16LE(pos + 28);
      const extraLen = zipBuffer.readUInt16LE(pos + 30);
      const commentLen = zipBuffer.readUInt16LE(pos + 32);
      cdNames.push(zipBuffer.subarray(pos + 46, pos + 46 + fnLen).toString('utf8'));
      pos += 46 + fnLen + extraLen + commentLen;
    } else {
      pos += 1;
    }
  }
  return cdNames;
}

async function attachSampleEpubInModal(page: Page): Promise<void> {
  const attachDialog = page.locator('app-ebook-attach-modal [role="dialog"]');
  await expect(attachDialog).toBeVisible();
  await attachDialog.locator('input[type="file"]').setInputFiles(SAMPLE_EPUB_PATH);
  await expect(attachDialog.getByTestId('ebook-selected-summary')).toBeVisible({ timeout: 15000 });
}

test.describe('Phase 22A eBook Storage, Metadata Extraction & ZIP Portability E2E', () => {
  test('creates a book from sample-book.epub with manual physical pages and shows catalog badge', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');
    await expect(page.getByText('No hay libros todavía.')).toBeVisible();

    // Open Create Book modal -> Import from eBook
    await page.getByRole('button', { name: 'Crear nuevo libro' }).click();
    await expect(page.locator('#create-modal-title')).toBeVisible();
    await page.getByTestId('create-import-ebook-btn').click();

    await attachSampleEpubInModal(page);

    const attachDialog = page.locator('app-ebook-attach-modal [role="dialog"]');
    await expect(attachDialog.getByTestId('ebook-selected-summary')).toContainText('epub');
    await expect(attachDialog.getByTestId('ebook-page-strategy')).toBeVisible();

    // Verify eBook estimate option exists, then switch to manual physical pages (872)
    await expect(attachDialog.getByTestId('strategy-ebook-estimate')).toBeVisible();
    await attachDialog.getByTestId('strategy-manual-physical').click();
    await attachDialog.getByTestId('manual-physical-pages-input').fill('872');
    await attachDialog.getByTestId('ebook-attach-confirm').click();

    await expect(attachDialog).toBeHidden();

    // Confirm form fields were pre-filled from EPUB metadata and manual physical pages
    await expect(page.locator('#create-book-title')).toHaveValue('El Nombre del Viento Ebook');
    await expect(page.locator('#create-book-author')).toHaveValue('Patrick Rothfuss');
    await expect(page.locator('#create-book-total-pages')).toHaveValue('872');

    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();

    // Verify book card and eBook badge appear in catalog
    await expect(
      page
        .getByRole('button', { name: 'Ver detalles: El Nombre del Viento Ebook', exact: true })
        .first()
    ).toBeVisible();
    await expect(page.getByText('0 / 872 págs.')).toBeVisible();
    await expect(page.getByTestId('detailed-ebook-pill').first()).toContainText(/epub/i);
  });

  test('attaches sample-book.epub to existing book preserving physical totalPages (450)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');

    // Create a physical book with 450 pages
    await page.getByRole('button', { name: 'Crear nuevo libro' }).click();
    await page.locator('#create-book-title').fill('El Temor de un Hombre Sabio');
    await page.locator('#create-book-author').fill('Patrick Rothfuss');
    await page.locator('#create-book-total-pages').fill('450');
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();

    // Open Detail modal and attach eBook
    await page
      .getByRole('button', { name: 'Ver detalles: El Temor de un Hombre Sabio', exact: true })
      .first()
      .click();
    const detailPanel = page.locator('app-book-detail-modal .modal-panel');
    await expect(detailPanel).toBeVisible();
    await detailPanel.getByTestId('detail-attach-ebook-btn').click();

    await attachSampleEpubInModal(page);

    const attachDialog = page.locator('app-ebook-attach-modal [role="dialog"]');
    await expect(attachDialog.getByTestId('ebook-diff-section')).toBeVisible();

    // totalPages diff checkbox must NOT be pre-checked when ebookPreservePhysicalPages is true
    const totalPagesDiffCheckbox = attachDialog.locator(
      '[data-testid="diff-field-totalPages"] input[type="checkbox"]'
    );
    if ((await totalPagesDiffCheckbox.count()) > 0) {
      await expect(totalPagesDiffCheckbox).not.toBeChecked();
    }

    await attachDialog.getByTestId('ebook-attach-confirm').click();
    await expect(attachDialog).toBeHidden();

    // Verify detail modal shows attached eBook badge and preserves 450 physical pages
    await expect(detailPanel.getByTestId('detail-ebook-format-badge')).toContainText(/epub/i);
    await expect(detailPanel).toContainText('450');
  });

  test('persists eBook catalog preferences and executes Delete eBook file only in StorageQuotaInspector', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    // 1. Update eBook preferences in /settings?tab=catalog and verify reload persistence
    await page.goto('/settings?tab=catalog');
    const policySelect = page.getByTestId('ebook-merge-policy-select');
    await expect(policySelect).toBeVisible();
    await policySelect.click();
    await page
      .locator('#settings-ebook-merge-policy-listbox [role="option"][data-value="never"]')
      .click();

    const preservePagesToggle = page.getByTestId('toggle-ebook-preserve-physical-pages');
    await preservePagesToggle.click();

    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.getByTestId('ebook-merge-policy-select')).toHaveAttribute(
      'data-value',
      'never'
    );
    await expect(page.getByTestId('toggle-ebook-preserve-physical-pages')).toHaveAttribute(
      'aria-checked',
      'false'
    );

    // 2. Create a book with attached eBook
    await page.goto('/books');
    await page.getByTestId('top-header-add-book-btn').click();
    await page.getByTestId('create-import-ebook-btn').click();
    await attachSampleEpubInModal(page);
    await page
      .locator('app-ebook-attach-modal [role="dialog"]')
      .getByTestId('ebook-attach-confirm')
      .click();
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();

    // 3. Inspect eBook storage in /settings?tab=data and delete eBook file only
    await page.goto('/settings?tab=data');
    await expect(page.getByTestId('storage-card-ebooks')).toBeVisible();
    await expect(page.getByTestId('ebook-manager-count')).toContainText('1');

    await page.getByTestId('toggle-ebook-manager-btn').click();
    const deleteButtons = page.locator('[data-testid^="delete-ebook-file-"]');
    await expect(deleteButtons).toHaveCount(1);
    await deleteButtons.first().click();

    const confirmDialog = page.locator('app-confirm-dialog [role="alertdialog"]');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Eliminar archivo', exact: true }).click();
    await expect(confirmDialog).toBeHidden();

    await expect(page.getByTestId('ebook-delete-feedback')).toBeVisible();
    await expect(page.getByTestId('ebook-manager-count')).toContainText('0');
    await expect(page.getByTestId('ebook-manager-empty')).toBeVisible();

    // 4. Verify the book metadata record remains intact in /books without eBook pill
    await page.goto('/books');
    await expect(
      page
        .getByRole('button', { name: 'Ver detalles: El Nombre del Viento Ebook', exact: true })
        .first()
    ).toBeVisible();
    await expect(page.getByTestId('detailed-ebook-pill')).toHaveCount(0);
  });

  test('round-trips full ZIP backup with eBooks and exports structured Author/Saga eBook ZIP', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');

    // Create Book 1 (Saga book with eBook) via eBook import
    await page.getByRole('button', { name: 'Crear nuevo libro' }).click();
    await page.getByTestId('create-import-ebook-btn').click();
    await attachSampleEpubInModal(page);
    await page
      .locator('app-ebook-attach-modal [role="dialog"]')
      .getByTestId('ebook-attach-confirm')
      .click();
    // Ensure series toggle is enabled and series fields are filled for structured export path check
    await page.getByTestId('book-form-tab-publishing').click();
    const seriesCheckbox = page.locator('#create-book-series-enabled');
    if (!(await seriesCheckbox.isChecked())) {
      await page.locator('label[for="create-book-series-enabled"]').click();
    }
    await page.locator('#create-book-series-name').fill('Cronica del Asesino');
    await page.locator('#create-book-series-volume').fill('1');
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();

    // Create Book 2 (Standalone book with eBook)
    await page.getByRole('button', { name: 'Crear nuevo libro' }).click();
    await page.locator('#create-book-title').fill('Elantris Standalone');
    await page.locator('#create-book-author').fill('Brandon Sanderson');
    await page.locator('#create-book-total-pages').fill('520');
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();

    await page
      .getByRole('button', { name: 'Ver detalles: Elantris Standalone', exact: true })
      .first()
      .click();
    const detailPanel = page.locator('app-book-detail-modal .modal-panel');
    await detailPanel.getByTestId('detail-attach-ebook-btn').click();
    await attachSampleEpubInModal(page);
    const attachDialog = page.locator('app-ebook-attach-modal [role="dialog"]');
    await attachDialog.getByTestId('diff-attach-only').click();
    await attachDialog.getByTestId('ebook-attach-confirm').click();
    await expect(attachDialog).toBeHidden();
    await detailPanel.getByRole('button', { name: 'Cerrar' }).first().click();

    // 1. Export Structured eBook Library .ZIP and verify Author/Saga folder layout
    await page.goto('/settings?tab=data');
    await page.getByTestId('toggle-more-export-options-btn').click();
    await expect(page.getByTestId('export-ebook-library-card')).toBeVisible();
    await expect(page.getByTestId('export-ebook-library-stats')).toContainText('2');

    const structuredDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-ebook-library-btn').click();
    const structuredDownload = await structuredDownloadPromise;
    expect(structuredDownload.suggestedFilename()).toMatch(/\.zip$/i);
    const structuredBuffer = readFileSync((await structuredDownload.path())!);
    const structuredEntries = extractZipEntryNames(structuredBuffer);

    expect(structuredEntries).toContain(
      'Patrick Rothfuss/Cronica del Asesino/01 - El Nombre del Viento Ebook.epub'
    );
    expect(structuredEntries).toContain('Brandon Sanderson/Elantris Standalone.epub');

    // 2. Export Full .ZIP backup (with eBooks) -> Delete all data -> Import .ZIP
    const fullZipDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-zip-with-ebooks-btn').click();
    const fullZipDownload = await fullZipDownloadPromise;
    const fullZipBuffer = readFileSync((await fullZipDownload.path())!);

    // Delete all eBooks via StorageQuotaInspector so we prove ZIP import restores binaries
    await page.getByTestId('toggle-ebook-manager-btn').click();
    const confirmDialog = page.locator('app-confirm-dialog [role="alertdialog"]');

    await page.locator('[data-testid^="delete-ebook-file-"]').first().click();
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Eliminar archivo', exact: true }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(page.getByTestId('ebook-manager-count')).toContainText('1');

    await page.locator('[data-testid^="delete-ebook-file-"]').first().click();
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Eliminar archivo', exact: true }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(page.getByTestId('ebook-manager-count')).toContainText('0');

    // Import the full .ZIP backup in Overwrite mode
    await page.getByTestId('import-file-input').setInputFiles({
      name: fullZipDownload.suggestedFilename(),
      mimeType: 'application/zip',
      buffer: fullZipBuffer,
    });

    await expect(page.getByTestId('import-preview-panel')).toBeVisible();
    await expect(page.getByTestId('import-preview-ebooks-count')).toContainText('2');
    await page.getByTestId('import-mode-overwrite').click();
    const autoEnrichCheckbox = page.getByTestId('import-auto-enrich-checkbox');
    if (await autoEnrichCheckbox.isChecked()) {
      await autoEnrichCheckbox.uncheck();
    }
    await page.getByTestId('confirm-import-btn').click();
    await expect(confirmDialog).toBeVisible();
    await confirmDialog
      .getByRole('button', { name: 'Sobrescribir biblioteca', exact: true })
      .click();
    await expect(confirmDialog).toBeHidden();
    await expect(page.getByTestId('portability-status-banner')).toBeVisible();

    // Confirm both eBooks were restored in IndexedDB
    await page.getByTestId('storage-refresh-btn').click();
    await expect(page.getByTestId('ebook-manager-count')).toContainText('2');
  });

  test('maintains zero horizontal overflow at 375px mobile viewport on eBook modal and settings', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });

    await page.goto('/books');
    await page.getByTestId('top-header-add-book-btn').click();
    await page.getByTestId('create-import-ebook-btn').click();
    await attachSampleEpubInModal(page);

    const modalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(modalOverflow).toBe(false);

    await page.goto('/settings?tab=catalog');
    await expect(page.getByTestId('ebook-merge-policy-select')).toBeVisible();
    const catalogOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(catalogOverflow).toBe(false);

    await page.goto('/settings?tab=data');
    await expect(page.getByTestId('export-zip-with-ebooks-btn')).toBeVisible();
    const dataOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(dataOverflow).toBe(false);
  });
});
