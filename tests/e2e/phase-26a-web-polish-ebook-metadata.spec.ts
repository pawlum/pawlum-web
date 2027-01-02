import { resolve } from 'node:path';
import { expect, Page, test } from '@playwright/test';

const SAMPLE_EPUB_PATH = resolve(__dirname, 'fixtures/sample-book.epub');

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth > doc.clientWidth;
  });
  expect(overflow).toBe(false);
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
  await page.getByTestId('top-header-add-book-btn').click();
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

async function selectSampleTextInReaderIframe(page: Page): Promise<string> {
  await page.waitForFunction(
    () => {
      const foliate = document.querySelector('foliate-view') as
        | (HTMLElement & {
            renderer?: HTMLElement & {
              getContents?: () => Array<{ doc?: Document | null }>;
            };
          })
        | null;
      const contents = foliate?.renderer?.getContents?.() ?? [];
      return contents.some((entry) => (entry.doc?.body?.textContent?.trim().length ?? 0) >= 8);
    },
    { timeout: 15000 }
  );

  return page.evaluate(() => {
    const foliate = document.querySelector('foliate-view') as
      | (HTMLElement & {
          renderer?: HTMLElement & {
            getContents?: () => Array<{ doc?: Document | null }>;
          };
        })
      | null;
    const contents = foliate?.renderer?.getContents?.() ?? [];
    const doc =
      contents.find((entry) => (entry.doc?.body?.textContent?.trim().length ?? 0) >= 8)?.doc ??
      null;
    if (!doc || !doc.defaultView) {
      throw new Error('Could not locate foliate-view chapter iframe document');
    }

    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    let targetNode: Text | null = null;
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      if ((node.textContent ?? '').trim().length >= 8) {
        targetNode = node;
        break;
      }
    }
    if (!targetNode) {
      throw new Error('Could not find non-empty text node in reader iframe');
    }

    const text = targetNode.textContent ?? '';
    const startOffset = Math.max(0, text.search(/\S/));
    const endOffset = Math.min(text.length, startOffset + 18);

    const range = doc.createRange();
    range.setStart(targetNode, startOffset);
    range.setEnd(targetNode, endOffset);

    const selection = doc.defaultView.getSelection();
    if (!selection) {
      throw new Error('Selection API unavailable inside reader iframe');
    }
    selection.removeAllRanges();
    selection.addRange(range);

    return selection.toString().trim();
  });
}

test.describe('Phase 26A: Web Polish, eBook UX, Metadata & Settings Auto-Sync E2E', () => {
  test('mobile 375px BookDetailModal eBook card fits with >=44px touch targets and the unified scrim', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await createBookWithSampleEpub(page, 300);

    await page
      .getByRole('button', { name: 'Ver detalles: El Nombre del Viento Ebook', exact: true })
      .first()
      .click();

    const ebookCard = page.getByTestId('detail-ebook-card');
    await expect(ebookCard).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const replaceBtn = page.getByTestId('detail-replace-ebook-btn');
    const removeBtn = page.getByTestId('detail-remove-ebook-btn');
    await expect(replaceBtn).toBeVisible();
    await expect(removeBtn).toBeVisible();

    const replaceBox = await replaceBtn.boundingBox();
    const removeBox = await removeBtn.boundingBox();
    expect(replaceBox).not.toBeNull();
    expect(removeBox).not.toBeNull();
    if (replaceBox && removeBox) {
      expect(replaceBox.height).toBeGreaterThanOrEqual(44);
      expect(removeBox.height).toBeGreaterThanOrEqual(44);
      expect(replaceBox.x).toBeGreaterThanOrEqual(0);
      expect(replaceBox.x + replaceBox.width).toBeLessThanOrEqual(375);
      expect(removeBox.x).toBeGreaterThanOrEqual(0);
      expect(removeBox.x + removeBox.width).toBeLessThanOrEqual(375);
    }

    const backdrop = page.locator('app-book-detail-modal .modal-backdrop');
    await expect(backdrop).toHaveCSS('backdrop-filter', 'blur(4px)');
  });

  test('reader text selection popover saves Quote and Note and persists to BookDetailModal', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await createBookWithSampleEpub(page, 300);

    await page
      .getByRole('button', { name: 'Ver detalles: El Nombre del Viento Ebook', exact: true })
      .first()
      .click();
    await expect(page.getByTestId('detail-read-ebook-cta')).toBeVisible();
    await page.getByTestId('detail-read-ebook-cta').click();

    await expect(page).toHaveURL(/\/reader\//);
    await expect(page.getByTestId('reader-viewport-host')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('reader-progress-badge')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('reader-layout-toggle-btn')).toBeEnabled({ timeout: 15000 });

    const selectedText = await selectSampleTextInReaderIframe(page);
    expect(selectedText.length).toBeGreaterThan(0);

    const popover = page.getByTestId('reader-selection-popover');
    await expect(popover).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('reader-selection-quote-btn')).toBeVisible();
    await expect(page.getByTestId('reader-selection-note-btn')).toBeVisible();
    await expect(page.getByTestId('reader-selection-bookmark-btn')).toBeVisible();

    // Foliate reports an anchor relocation when it reflows the current chapter.
    await page.locator('foliate-view').evaluate((view) => {
      const foliate = view as HTMLElement & { lastLocation?: object };
      view.dispatchEvent(
        new CustomEvent('relocate', { detail: { ...foliate.lastLocation, reason: 'anchor' } })
      );
    });
    await expect(popover).toBeVisible();

    await page.getByTestId('reader-selection-quote-btn').click();
    await expect(popover).toBeHidden();

    await selectSampleTextInReaderIframe(page);
    await expect(popover).toBeVisible({ timeout: 10000 });
    await page.getByTestId('reader-selection-note-btn').click();

    const noteTextarea = page.locator('app-reader-selection-popover textarea');
    await expect(noteTextarea).toBeVisible();
    await noteTextarea.fill('Nota rápida de prueba desde el lector');
    await page.getByTestId('reader-selection-note-save-btn').click();
    await expect(popover).toBeHidden();

    await page.goto('/books');
    await page
      .getByRole('button', { name: 'Ver detalles: El Nombre del Viento Ebook', exact: true })
      .first()
      .click();

    const annotationsPlaceholder = page.getByTestId('detail-annotations-placeholder');
    const annotationsSection = page.getByTestId('book-annotations-section');
    await expect(annotationsPlaceholder.or(annotationsSection)).toBeVisible({ timeout: 10000 });
    await annotationsPlaceholder
      .evaluate((el) => el.scrollIntoView({ block: 'center' }), undefined, { timeout: 1500 })
      .catch(() => {
        // @defer may already have replaced the placeholder with the annotations section.
      });
    await expect(annotationsSection).toBeVisible({ timeout: 10000 });
    await expect(annotationsSection).toContainText(selectedText);
    await expect(annotationsSection).toContainText('Nota rápida de prueba desde el lector');
  });

  test('settings missing-fields audit & legacy notes copy helper migrate notes to synopsis', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await createBasicBook(page, 'Legacy Saga Book', 'Author Test', 320);

    await page
      .getByRole('button', { name: 'Ver detalles: Legacy Saga Book', exact: true })
      .first()
      .click();
    await page.getByRole('button', { name: 'Editar libro', exact: true }).click();

    const editNotes = page.locator('app-book-edit-modal textarea[formcontrolname="notes"]');
    await expect(editNotes).toBeVisible();
    await editNotes.fill('Sinopsis antigua guardada en notas personales.');
    await page.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
    await expect(page.locator('app-book-edit-modal')).toBeHidden();
    await page
      .getByRole('button', { name: 'Ver detalles: Legacy Saga Book', exact: true })
      .first()
      .click();
    await expect(page.getByTestId('detail-notes-section')).toContainText(
      'Sinopsis antigua guardada en notas personales.'
    );
    await page.keyboard.press('Escape');

    await page.goto('/settings?tab=data');
    const auditPanel = page.getByTestId('missing-fields-audit-panel');
    await expect(auditPanel).toBeVisible();
    await expect(page.getByTestId('audit-field-btn-synopsis')).toContainText('1');
    await expect(page.getByTestId('audit-field-btn-genre')).toContainText('1');

    await expect(page.getByTestId('legacy-notes-helper-banner')).toBeVisible();
    await page.getByTestId('open-legacy-notes-modal-btn').click();

    const migrationModal = page.getByTestId('legacy-notes-migration-modal');
    await expect(migrationModal).toBeVisible();
    await page.getByTestId('legacy-notes-mode-copy').click();
    await page.getByTestId('legacy-notes-apply-btn').click();
    await expect(migrationModal).toBeHidden();

    await page.goto('/books');
    await page
      .getByRole('button', { name: 'Ver detalles: Legacy Saga Book', exact: true })
      .first()
      .click();

    await expect(page.getByTestId('detail-synopsis-section')).toContainText(
      'Sinopsis antigua guardada en notas personales.'
    );
    await expect(page.getByTestId('detail-notes-section')).toContainText(
      'Sinopsis antigua guardada en notas personales.'
    );
  });

  test('opt-in metadata auto-sync preference defaults to off, is searchable, and persists weekly selection', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings');

    const searchInput = page.getByTestId('settings-search-input');
    await searchInput.fill('Sincronización automática');
    const searchResult = page.getByTestId('settings-search-result-metadata-auto-sync-frequency');
    await expect(searchResult).toBeVisible();
    await searchResult.click();

    const autoSyncSelect = page.getByTestId('metadata-auto-sync-frequency-select');
    await expect(autoSyncSelect).toBeVisible();
    await expect(autoSyncSelect).toHaveAttribute('data-value', 'off');

    await autoSyncSelect.click();
    await page
      .locator('#metadata-auto-sync-frequency-listbox [role="option"][data-value="weekly"]')
      .click();
    await expect(autoSyncSelect).toHaveAttribute('data-value', 'weekly');

    await page.reload();
    await expect(page).toHaveURL(/tab=data/);
    await expect(page.getByTestId('metadata-auto-sync-frequency-select')).toHaveAttribute(
      'data-value',
      'weekly'
    );
  });
});
