import { expect, test } from '@playwright/test';

test.describe('Dashboard Interactive Hub Flow', () => {
  test('should guide a new user through empty states, fast progress updates, streaks, and goals on desktop', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // 1. Initial Empty State: Welcome Card
    await expect(page.getByText('¡Te damos la bienvenida a Pawlum!')).toBeVisible();
    const addFirstBookBtn = page.getByRole('button', { name: 'Añadir mi primer libro' });
    await expect(addFirstBookBtn).toBeVisible();

    // 2. Open Create Modal from Dashboard Welcome CTA
    await addFirstBookBtn.click();
    await expect(page.locator('#create-modal-title')).toBeVisible();

    // Create a pending book
    await page.locator('#create-book-title').fill('El Alquimista');
    await page.locator('#create-book-author').fill('Paulo Coelho');
    await page.locator('#create-book-total-pages').fill('180');
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();

    // 3. Second Empty State: Pick Next Read from Pending Books
    await expect(page.getByText('Sin lecturas en curso')).toBeVisible();
    await expect(page.getByText('El Alquimista')).toBeVisible();
    const startReadingBtn = page.getByRole('button', { name: 'Empezar a leer' });
    await expect(startReadingBtn).toBeVisible();

    // Start reading book
    await startReadingBtn.click();

    // 4. Hero Card is now active
    await expect(page.getByText('Leyendo ahora')).toBeVisible();
    await expect(page.getByText('0% • 0 / 180 págs.')).toBeVisible();

    // 5. Fast Page Update via Hero Input
    const pageInput = page.getByLabel('Número de página actual');
    await expect(pageInput).toBeVisible();
    await pageInput.fill('45');
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();

    // Verify progress updated
    await expect(page.getByText('25% • 45 / 180 págs.')).toBeVisible();

    // Verify Recent Activity Feed updated
    const recentActivity = page.locator('app-recent-activity-feed');
    await expect(recentActivity.getByText('+45 págs.')).toBeVisible();

    // Verify Reading Streak updated via TopHeader flame pill + modal
    await expect(page.locator('app-reading-streak-widget')).toHaveCount(0);
    await page.getByTestId('top-header-streak-pill').click();
    const streakModal = page.getByTestId('reading-streak-modal');
    await expect(streakModal).toBeVisible();
    await expect(streakModal.getByText('¡Lectura de hoy completada!')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(streakModal).toBeHidden();

    // 6. Annual Goals Modal Edit & Persistence
    const goalsCard = page.locator('app-annual-goal-card');
    await expect(goalsCard).toBeVisible();
    await page.getByRole('button', { name: 'Editar metas' }).click();

    const goalsModal = page.locator('#goal-modal-title');
    await expect(goalsModal).toBeVisible();

    await page.locator('#goal-books-input').fill('15');
    await page.locator('#goal-pages-input').fill('3500');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(goalsModal).toBeHidden();

    await expect(goalsCard.getByText('0 / 15 (0%)')).toBeVisible();
    await expect(goalsCard.getByText('45 / 3500 (1%)')).toBeVisible();

    // 7. Complete Book via Fast Page Update and Verify Confirmation Modal
    await pageInput.fill('180');
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();

    // Confirmation dialog should appear
    await expect(page.getByRole('heading', { name: '¿Has terminado este libro?' })).toBeVisible();
    await page.getByRole('button', { name: 'Sí, completar libro' }).click();

    // Now all books are completed => Library is up to date state
    await expect(page.getByText('¡Biblioteca al día!')).toBeVisible();
    await expect(
      page.locator('app-dashboard-page').getByRole('button', { name: 'Añadir nuevo libro' })
    ).toBeVisible();
  });

  test('should display dashboard on mobile with zero horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');
    await page.waitForSelector('main');

    // Welcome card displays cleanly
    await expect(page.getByText('¡Te damos la bienvenida a Pawlum!')).toBeVisible();

    // Verify zero horizontal overflow at 375px
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
  });

  test('should persist annual page goal with thousands separators (5.000 / 8000) across reload and omit quick-page-increment-btn', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Create and start a reading book so hero + goal cards are both active
    await page.getByRole('button', { name: 'Añadir mi primer libro' }).click();
    await page.locator('#create-book-title').fill('El Nombre del Viento');
    await page.locator('#create-book-author').fill('Patrick Rothfuss');
    await page.locator('#create-book-total-pages').fill('700');
    await page.locator('#create-book-status').click();
    await page.locator('#create-book-status-listbox [role="option"][data-value="reading"]').click();
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();

    // Quick page increment button must be removed from hero
    await expect(page.getByTestId('quick-page-increment-btn')).toHaveCount(0);

    // Update annual page goal using "5.000" (thousands dot) -> persists accurately as 5000
    const goalsCard = page.locator('app-annual-goal-card');
    await page.getByRole('button', { name: 'Editar metas' }).click();
    await page.locator('#goal-pages-input').fill('5.000');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.locator('#goal-modal-title')).toBeHidden();
    await expect(goalsCard.getByText('0 / 5000 (0%)')).toBeVisible();

    await page.reload();
    await expect(goalsCard.getByText('0 / 5000 (0%)')).toBeVisible();

    // Update annual page goal to "8000" -> persists accurately as 8000 across reload
    await page.getByRole('button', { name: 'Editar metas' }).click();
    await page.locator('#goal-pages-input').fill('8000');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.locator('#goal-modal-title')).toBeHidden();
    await expect(goalsCard.getByText('0 / 8000 (0%)')).toBeVisible();

    await page.reload();
    await expect(goalsCard.getByText('0 / 8000 (0%)')).toBeVisible();
  });

  test('should open BookDetailModal inline from Currently Reading hero cover/title/CTA on desktop and mobile with zero overflow', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.getByRole('button', { name: 'Añadir mi primer libro' }).click();
    await expect(page.locator('#create-modal-title')).toBeVisible();
    await page.locator('#create-book-title').fill('El Imperio Final');
    await page.locator('#create-book-author').fill('Brandon Sanderson');
    await page.locator('#create-book-total-pages').fill('650');
    await page.locator('#create-book-status').click();
    await page.locator('#create-book-status-listbox [role="option"][data-value="reading"]').click();
    await page
      .locator('#create-book-synopsis')
      .fill(
        'En un mundo cubierto de ceniza, un grupo de rebeldes planea derrocar al Lord Legislador.'
      );
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();

    // 1. Clicking hero cover opens BookDetailModal inline without changing route
    await page.getByTestId('hero-cover-detail-trigger').click();
    const detailPanel = page.locator('app-book-detail-modal .modal-panel');
    await expect(detailPanel).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    await expect(detailPanel.getByTestId('detail-synopsis-section')).toContainText(
      'En un mundo cubierto de ceniza'
    );

    // Closes cleanly with Escape
    await page.keyboard.press('Escape');
    await expect(detailPanel).toBeHidden();

    // 2. Clicking hero title opens BookDetailModal inline and allows editing in place
    await page.getByTestId('hero-title-detail-trigger').click();
    await expect(detailPanel).toBeVisible();
    await detailPanel.getByRole('button', { name: 'Editar libro', exact: true }).click();

    const editPanel = page.locator('app-book-edit-modal .modal-panel');
    await expect(editPanel).toBeVisible();
    await page.locator('#edit-book-title').fill('Nacidos de la Bruma: El Imperio Final');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(editPanel).toBeHidden();

    if (await detailPanel.isVisible()) {
      await detailPanel.getByRole('button', { name: 'Cerrar' }).first().click();
      await expect(detailPanel).toBeHidden();
    }

    await expect(page.getByTestId('hero-title-detail-trigger')).toContainText(
      'Nacidos de la Bruma: El Imperio Final'
    );
    await expect(page).toHaveURL(/\/$/);

    // 3. Mobile (375px): hero CTA opens detail modal with zero horizontal overflow
    await page.setViewportSize({ width: 375, height: 667 });
    await page.getByTestId('hero-book-detail-cta').click();
    await expect(detailPanel).toBeVisible();

    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
    expect(consoleErrors).toEqual([]);
  });
});
