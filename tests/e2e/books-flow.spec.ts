import { expect, test } from '@playwright/test';
import * as fs from 'node:fs/promises';

test.describe('End-to-end Book & Reading Log lifecycle', () => {
  test('should create a book, log reading progress, view details, edit, and delete', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');
    await expect(page.getByText('No hay libros todavía.')).toBeVisible();

    // Create a new book from global sidebar CTA
    await page.getByRole('button', { name: 'Crear nuevo libro' }).click();
    await expect(page.locator('#create-modal-title')).toBeVisible();

    await page.locator('#create-book-title').fill('Dune');
    await page.locator('#create-book-author').fill('Frank Herbert');
    await page.locator('#create-book-total-pages').fill('200');
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();

    await expect(page.locator('#create-modal-title')).toBeHidden();
    await expect(
      page.getByRole('button', { name: 'Ver detalles: Dune', exact: true }).first()
    ).toBeVisible();
    await expect(page.getByText('0 / 200 págs.')).toBeVisible();

    // Log a reading session (+80 pages => 40% & status transitions to "Leyendo")
    await page.getByRole('button', { name: 'Registrar lectura de Dune' }).click();
    await expect(page.getByRole('heading', { name: 'Registrar lectura' })).toBeVisible();

    await page.locator('app-reading-log-editor input[name="pagesRead"]').fill('80');
    await page.locator('app-reading-log-editor button[type="submit"]').click();

    await expect(page.locator('app-reading-log-editor dialog')).toBeHidden();
    await expect(page.getByText('80 / 200 págs.')).toBeVisible();
    await expect(page.getByText('40%')).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Lista de libros' }).getByText('Leyendo')
    ).toBeVisible();

    // Open details modal and transition into edit modal
    await page.getByRole('button', { name: 'Ver detalles: Dune', exact: true }).first().click();
    const detailPanel = page.locator('app-book-detail-modal .modal-panel');
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel.getByText('80 páginas leídas')).toBeVisible();

    await detailPanel.getByRole('button', { name: 'Editar libro', exact: true }).click();
    const editPanel = page.locator('app-book-edit-modal .modal-panel');
    await expect(editPanel).toBeVisible();

    await page.locator('#edit-book-title').fill('Dune: Edición Revisada');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(editPanel).toBeHidden();

    // Close detail modal if still open so card is unobstructed
    if (await detailPanel.isVisible()) {
      await detailPanel.getByRole('button', { name: 'Cerrar' }).first().click();
      await expect(detailPanel).toBeHidden();
    }

    await expect(
      page
        .getByRole('button', { name: 'Ver detalles: Dune: Edición Revisada', exact: true })
        .first()
    ).toBeVisible();

    // Delete book via in-app <app-confirm-dialog>: test Cancel first, then Confirm
    await page.getByRole('button', { name: 'Eliminar Dune: Edición Revisada' }).click();
    const confirmDialog = page.locator('app-confirm-dialog [role="alertdialog"]');
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog).toContainText('Dune: Edición Revisada');
    await expect(confirmDialog).toContainText('Frank Herbert');

    await confirmDialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(
      page
        .getByRole('button', { name: 'Ver detalles: Dune: Edición Revisada', exact: true })
        .first()
    ).toBeVisible();

    await page.getByRole('button', { name: 'Eliminar Dune: Edición Revisada' }).click();
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Eliminar', exact: true }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(page.getByText('No hay libros todavía.')).toBeVisible();
  });

  test('should block impossible future publicationYear (2925) and confirm manual antique year (1605)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');

    await page.getByRole('button', { name: 'Crear nuevo libro' }).click();
    await expect(page.locator('#create-modal-title')).toBeVisible();

    await page.locator('#create-book-title').fill('Don Quijote de la Mancha');
    await page.locator('#create-book-author').fill('Miguel de Cervantes');
    await page.locator('#create-book-total-pages').fill('1000');

    // Impossible future year (2925) must be blocked by form validation
    await page.getByTestId('book-form-tab-publishing').click();
    await page.locator('#create-book-publication-year').fill('2925');
    await expect(page.getByText(/El año no puede superar/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Añadir libro', exact: true })).toBeDisabled();
    await expect(page.locator('#create-modal-title')).toBeVisible();

    // Manual antique year (1605) triggers confirmation dialog and saves on confirm
    await page.locator('#create-book-publication-year').fill('1605');
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();

    const confirmDialog = page.locator('app-confirm-dialog [role="alertdialog"]');
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog).toContainText('Confirmar año histórico');
    await confirmDialog.getByRole('button', { name: 'Sí, guardar así', exact: true }).click();

    await expect(confirmDialog).toBeHidden();
    await expect(page.locator('#create-modal-title')).toBeHidden();
    await expect(
      page
        .getByRole('button', { name: 'Ver detalles: Don Quijote de la Mancha', exact: true })
        .first()
    ).toBeVisible();
  });

  test('should apply --book-tint adaptive cover color to catalog cards and detail modal hero', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');

    await page.getByRole('button', { name: 'Crear nuevo libro' }).click();
    await expect(page.locator('#create-modal-title')).toBeVisible();

    await page.locator('#create-book-title').fill('El Hobbit');
    await page.locator('#create-book-author').fill('J.R.R. Tolkien');
    await page.locator('#create-book-total-pages').fill('310');
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();

    // Detailed card (default view) should have --book-tint inline CSS custom property
    const tintedCard = page.locator('app-book-detailed-card article').first();
    await expect(tintedCard).toBeVisible();
    const cardTint = await tintedCard.evaluate((el) =>
      el.style.getPropertyValue('--book-tint').trim()
    );
    expect(cardTint).not.toBe('');

    // Open BookDetailModal and verify --book-tint on modal hero container
    await page
      .getByRole('button', { name: 'Ver detalles: El Hobbit', exact: true })
      .first()
      .click();
    const detailDialog = page.locator('app-book-detail-modal .modal-panel');
    await expect(detailDialog).toBeVisible();
    const modalTint = await detailDialog.evaluate((el) =>
      el.style.getPropertyValue('--book-tint').trim()
    );
    expect(modalTint).not.toBe('');
  });

  test('should persist Book.synopsis and personal notes separately across reload, detail collapse, edit, and JSON/CSV export', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');

    const longSynopsis =
      'Sinopsis oficial muy detallada sobre una ciudad sumergida donde los archivos de memoria determinan el destino de cada ciudadano y un joven archivista descubre un secreto antiguo que amenaza con destruir el equilibrio del reino entero para siempre.';
    const personalNotes = 'Notas personales: edición anotada prestada a Laura en marzo.';

    await page.getByRole('button', { name: 'Crear nuevo libro' }).click();
    await expect(page.locator('#create-modal-title')).toBeVisible();

    await page.locator('#create-book-title').fill('La Ciudad de la Memoria');
    await page.locator('#create-book-author').fill('A. Valdés');
    await page.locator('#create-book-total-pages').fill('420');
    await page.locator('#create-book-synopsis').fill(longSynopsis);
    await page.locator('#create-book-notes').fill(personalNotes);
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();

    // Reload and verify both fields remain persisted in distinct sections
    await page.reload();
    await page
      .getByRole('button', { name: 'Ver detalles: La Ciudad de la Memoria', exact: true })
      .first()
      .click();

    const detailPanel = page.locator('app-book-detail-modal .modal-panel');
    await expect(detailPanel).toBeVisible();

    const synopsisSection = detailPanel.getByTestId('detail-synopsis-section');
    const notesSection = detailPanel.getByTestId('detail-notes-section');
    await expect(synopsisSection).toContainText('Sinopsis oficial muy detallada');
    await expect(notesSection).toContainText(personalNotes);

    // Long synopsis supports expand/collapse toggle
    const synopsisToggle = detailPanel.getByTestId('detail-synopsis-toggle');
    await expect(synopsisToggle).toBeVisible();
    await expect(synopsisSection.locator('.detail-synopsis-text')).toHaveClass(/line-clamp-4/);
    await synopsisToggle.click();
    await expect(synopsisSection.locator('.detail-synopsis-text')).not.toHaveClass(/line-clamp-4/);

    // Edit synopsis without altering personal notes
    await detailPanel.getByRole('button', { name: 'Editar libro', exact: true }).click();
    const editPanel = page.locator('app-book-edit-modal .modal-panel');
    await expect(editPanel).toBeVisible();
    await page
      .locator('#edit-book-synopsis')
      .fill('Sinopsis oficial editada: un archivista desafía al imperio.');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(editPanel).toBeHidden();

    // Re-open detail modal if editing closed it, and verify updated synopsis + unchanged notes
    if (!(await detailPanel.isVisible())) {
      await page
        .getByRole('button', { name: 'Ver detalles: La Ciudad de la Memoria', exact: true })
        .first()
        .click();
      await expect(detailPanel).toBeVisible();
    }

    await expect(synopsisSection).toContainText('Sinopsis oficial editada');
    await expect(notesSection).toContainText(personalNotes);

    if (await detailPanel.isVisible()) {
      await detailPanel.getByRole('button', { name: 'Cerrar' }).first().click();
    }

    // Verify JSON & CSV exports preserve both synopsis and notes separately
    await page.goto('/settings?tab=data');
    await page.getByTestId('toggle-more-export-options-btn').click();
    const jsonDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-json-btn').click();
    const jsonDownload = await jsonDownloadPromise;
    const jsonPath = await jsonDownload.path();
    const jsonRaw = await fs.readFile(jsonPath!, 'utf-8');
    const parsed = JSON.parse(jsonRaw) as {
      books?: Array<{ title?: string; synopsis?: string; notes?: string }>;
    };
    const exportedBook = parsed.books?.find((b) => b.title === 'La Ciudad de la Memoria');
    expect(exportedBook?.synopsis).toBe(
      'Sinopsis oficial editada: un archivista desafía al imperio.'
    );
    expect(exportedBook?.notes).toBe(personalNotes);

    const csvDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-csv-btn').click();
    const csvDownload = await csvDownloadPromise;
    const csvPath = await csvDownload.path();
    const csvRaw = await fs.readFile(csvPath!, 'utf-8');
    expect(csvRaw).toContain('Sinopsis oficial editada: un archivista desafía al imperio.');
    expect(csvRaw).toContain(personalNotes);
  });
});
