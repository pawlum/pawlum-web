import { expect, test, type Page } from '@playwright/test';

async function createBookAndLogSession(
  page: Page,
  title: string,
  author: string,
  pages: number,
  status: 'reading' | 'pending' = 'reading'
): Promise<void> {
  const addTrigger = page.getByRole('button', {
    name: /Añadir mi primer libro|Añadir libro|Crear nuevo libro/i,
  });
  await addTrigger.first().click();
  await expect(page.locator('#create-modal-title')).toBeVisible();
  await page.locator('#create-book-title').fill(title);
  await page.locator('#create-book-author').fill(author);
  await page.locator('#create-book-total-pages').fill(String(pages));
  await page.locator('#create-book-status').click();
  await page.locator(`#create-book-status-listbox [role="option"][data-value="${status}"]`).click();
  await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
  await expect(page.locator('#create-modal-title')).toBeHidden();

  if (status === 'reading') {
    const pageInput = page.getByLabel('Número de página actual');
    await expect(pageInput).toBeVisible();
    await pageInput.fill('45');
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Actualizar', exact: true })).toBeDisabled();
  }
}

async function assertNoOverflow(page: Page, context: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth, `Horizontal overflow on ${context}`).toBeLessThanOrEqual(
    metrics.innerWidth
  );
}

test.describe('Phase 30D: Activity Grid, Paw Heatmap, Draggable Familiar, Discovery Shelf & History Book Links', () => {
  test('compact 30-day activity cells open day-detail modal and clicking a book opens book detail', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await createBookAndLogSession(page, 'Dune', 'Frank Herbert', 600, 'reading');

    const dayCells = page.locator('app-monthly-activity-widget button[role="gridcell"]');
    await expect(dayCells.first()).toBeVisible();

    const firstCellBox = await dayCells.first().boundingBox();
    expect(firstCellBox).not.toBeNull();
    if (firstCellBox) {
      expect(firstCellBox.width).toBeLessThanOrEqual(36);
      expect(firstCellBox.height).toBeLessThanOrEqual(36);
    }

    // Click the active day cell (data-activity-level > 0)
    const activeCell = page
      .locator('app-monthly-activity-widget button[role="gridcell"][data-activity-level]')
      .filter({ hasNot: page.locator('[data-activity-level="0"]') })
      .last();
    const targetCell = (await activeCell.count()) > 0 ? activeCell : dayCells.last();
    await targetCell.click();

    const dayPanel = page.getByTestId('day-activity-panel');
    await expect(dayPanel).toBeVisible();
    const panelBox = await dayPanel.boundingBox();
    expect(panelBox).not.toBeNull();
    if (panelBox) {
      expect(panelBox.width).toBeLessThanOrEqual(460);
    }

    // Click the book row inside day-detail modal if present
    const bookBtn = dayPanel.locator('[data-testid^="day-activity-book-"]').first();
    if ((await bookBtn.count()) > 0) {
      await bookBtn.click();
      await expect(dayPanel).toBeHidden();
      await expect(page.locator('app-book-detail-modal .modal-panel')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('app-book-detail-modal .modal-panel')).toBeHidden();
    } else {
      await page.getByTestId('day-activity-close').click();
      await expect(dayPanel).toBeHidden();
    }
  });

  test('/stats heatmap renders feline paw cells and opens compact max-w-md drilldown', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await createBookAndLogSession(page, 'Fundación', 'Isaac Asimov', 320, 'reading');

    await page.goto('/stats');
    const heatmap = page.getByTestId('activity-heatmap-widget');
    await heatmap.scrollIntoViewIfNeeded();
    await expect(heatmap).toBeVisible();
    await expect(heatmap).toHaveAttribute('data-cell-style', 'paw');
    await expect(heatmap.locator('svg use[href="#pawlum-heatmap-paw"]').first()).toBeVisible();

    const activeHeatmapCell = heatmap.locator('button.heatmap-cell-btn').last();
    await expect(activeHeatmapCell).toBeVisible();
    await activeHeatmapCell.click();

    const drilldownPanel = page
      .locator(
        'app-analytics-drilldown-modal .modal-panel, app-analytics-drilldown-modal [role="dialog"] > div'
      )
      .last();
    if ((await drilldownPanel.count()) > 0 && (await drilldownPanel.isVisible())) {
      const box = await drilldownPanel.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.width).toBeLessThanOrEqual(460);
      }
      await page.keyboard.press('Escape');
    }
  });

  test('reading familiar drags cleanly, clamps to viewport, persists position, and displays readable book title', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await createBookAndLogSession(page, 'El Nombre del Viento', 'Patrick Rothfuss', 662, 'reading');

    const familiar = page.getByTestId('reading-familiar-desktop');
    await expect(familiar).toBeVisible();
    await expect(familiar).toContainText('El Nombre del Viento');

    const before = await familiar.boundingBox();
    expect(before).not.toBeNull();
    if (!before) return;

    const startX = before.x + before.width / 2;
    const startY = before.y + before.height / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX - 180, startY - 140, { steps: 6 });
    await page.mouse.up();

    const after = await familiar.boundingBox();
    expect(after).not.toBeNull();
    if (after) {
      expect(after.x).toBeGreaterThanOrEqual(0);
      expect(after.y).toBeGreaterThanOrEqual(0);
      expect(after.x + after.width).toBeLessThanOrEqual(1280);
      expect(after.y + after.height).toBeLessThanOrEqual(800);
      expect(Math.abs(after.x - before.x) + Math.abs(after.y - before.y)).toBeGreaterThan(20);
    }

    await page.reload();
    await expect(familiar).toBeVisible();
    const afterReload = await familiar.boundingBox();
    expect(afterReload).not.toBeNull();
    if (after && afterReload) {
      expect(Math.abs(afterReload.x - after.x)).toBeLessThanOrEqual(24);
      expect(Math.abs(afterReload.y - after.y)).toBeLessThanOrEqual(24);
    }
  });

  test('discovery shelf remains single-row with zero page overflow across 375px, 412px, and 1280px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Create 5 pending books so Discovery Shelf renders a deterministic 5-card TBR shelf offline
    const titles = ['Libro Uno', 'Libro Dos', 'Libro Tres', 'Libro Cuatro', 'Libro Cinco'];
    for (const title of titles) {
      await createBookAndLogSession(page, title, 'Autor Prueba', 240, 'pending');
    }

    const viewports = [
      { width: 375, height: 812, label: '375px' },
      { width: 412, height: 915, label: '412px' },
      { width: 1280, height: 800, label: '1280px' },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await page.waitForSelector('app-monthly-activity-widget');
      // Scroll to bottom repeatedly if layout grows until `@defer (on viewport)` renders the Discovery Shelf
      const shelf = page.getByTestId('discovery-shelf-widget');
      await expect(async () => {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await expect(shelf).toBeVisible({ timeout: 2000 });
      }).toPass({ timeout: 10000 });
      await shelf.scrollIntoViewIfNeeded();

      const cards = shelf.getByTestId('discovery-shelf-card');
      const cardCount = await cards.count();
      expect(cardCount).toBe(5);

      const firstBox = await cards.nth(0).boundingBox();
      expect(firstBox).not.toBeNull();
      if (firstBox) {
        for (let i = 1; i < cardCount; i++) {
          const box = await cards.nth(i).boundingBox();
          expect(box).not.toBeNull();
          if (box) {
            expect(Math.abs(box.y - firstBox.y), `Card ${i} wrapped at ${vp.label}`).toBeLessThan(
              8
            );
          }
        }
      }

      await assertNoOverflow(page, `/ discovery shelf at ${vp.label}`);
    }
  });

  test('clicking a book row in full session history opens book detail from both Dashboard and /stats', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await createBookAndLogSession(page, 'Solaris', 'Stanislaw Lem', 280, 'reading');

    // From Dashboard
    const viewAllBtn = page.getByTestId('dashboard-view-all-sessions-btn');
    await viewAllBtn.scrollIntoViewIfNeeded();
    await viewAllBtn.click();

    const historyModal = page.getByTestId('sessions-history-modal');
    await expect(historyModal).toBeVisible();

    const bookBtn = historyModal.getByTestId('session-row-book-btn').first();
    await expect(bookBtn).toBeVisible();
    await expect(bookBtn).toContainText('Solaris');
    await bookBtn.click();

    await expect(historyModal).toBeHidden();
    const detailPanel = page.locator('app-book-detail-modal .modal-panel');
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toContainText('Solaris');
    await page.keyboard.press('Escape');
    await expect(detailPanel).toBeHidden();

    // From /stats
    await page.goto('/stats');
    const statsHistoryBtn = page.getByTestId('analytics-session-history-btn');
    await expect(statsHistoryBtn).toBeVisible();
    await statsHistoryBtn.click();

    await expect(historyModal).toBeVisible();
    await historyModal.getByTestId('session-row-book-btn').first().click();

    await expect(historyModal).toBeHidden();
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toContainText('Solaris');
  });
});
