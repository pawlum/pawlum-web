import { expect, type Locator, type Page, test } from '@playwright/test';

async function assertNoHorizontalOverflow(page: Page, context: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth, `Horizontal overflow on ${context}`).toBeLessThanOrEqual(
    metrics.innerWidth
  );
}

async function assertFlushBottom(
  panel: Locator,
  viewportHeight: number,
  label: string
): Promise<void> {
  const box = await panel.boundingBox();
  expect(box, `Expected bounding box for ${label}`).not.toBeNull();
  if (!box) {
    return;
  }
  expect(
    Math.abs(box.y + box.height - viewportHeight),
    `Expected ${label} bottom edge (${box.y + box.height}) flush with viewport height (${viewportHeight})`
  ).toBeLessThanOrEqual(2);
}

async function createSampleBook(page: Page, title = 'El Imperio Final'): Promise<void> {
  await page.getByTestId('top-header-add-book-btn').click();
  await expect(page.locator('#create-modal-title')).toBeVisible();
  await page.locator('#create-book-title').fill(title);
  await page.locator('#create-book-author').fill('Brandon Sanderson');
  await page.locator('#create-book-total-pages').fill('672');
  await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
  await expect(page.locator('#create-modal-title')).toBeHidden();
}

async function waitForSheetSettled(panel: Locator): Promise<void> {
  await panel.evaluate(async (el) => {
    const animations = el.getAnimations({ subtree: false });
    await Promise.allSettled(animations.map((a) => a.finished));
  });
}

test.describe('Phase 35C: Unified Bottom-Sheet & Side-Drawer Modal System', () => {
  test('renders small/medium modals as flush bottom sheets on desktop (1280x800) and mobile (375x812)', async ({
    page,
  }) => {
    for (const vp of [
      { width: 1280, height: 800, label: 'desktop 1280x800' },
      { width: 375, height: 812, label: 'mobile 375x812' },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');

      // 1. Reading Streak Modal (from TopHeader)
      await page.getByTestId('top-header-streak-pill').click();
      const streakModal = page.getByTestId('reading-streak-modal');
      await expect(streakModal).toBeVisible();
      await expect(streakModal).toHaveClass(/sheet-bottom/);
      await waitForSheetSettled(streakModal);
      await assertFlushBottom(streakModal, vp.height, `reading-streak-modal (${vp.label})`);
      await assertNoHorizontalOverflow(page, `reading-streak-modal (${vp.label})`);
      await page.keyboard.press('Escape');
      await expect(streakModal).toBeHidden();

      // 2. Annual Goal Editor Modal (from Dashboard)
      await page.getByRole('button', { name: 'Editar metas' }).click();
      const goalModal = page.locator('app-annual-goal-editor-modal .modal-panel');
      await expect(goalModal).toBeVisible();
      await expect(goalModal).toHaveClass(/sheet-bottom/);
      await waitForSheetSettled(goalModal);
      await assertFlushBottom(goalModal, vp.height, `annual-goal-editor-modal (${vp.label})`);
      await assertNoHorizontalOverflow(page, `annual-goal-editor-modal (${vp.label})`);
      await page.keyboard.press('Escape');
      await expect(goalModal).toBeHidden();

      // 3. Day Activity Modal (from Monthly Activity Widget)
      const activityCell = page
        .locator('app-monthly-activity-widget button[data-activity-date]')
        .first();
      await expect(activityCell).toBeVisible();
      await activityCell.click();
      const dayModal = page.getByTestId('day-activity-panel');
      await expect(dayModal).toBeVisible();
      await expect(dayModal).toHaveClass(/sheet-bottom/);
      await waitForSheetSettled(dayModal);
      await assertFlushBottom(dayModal, vp.height, `day-activity-modal (${vp.label})`);
      await assertNoHorizontalOverflow(page, `day-activity-modal (${vp.label})`);
      await page.keyboard.press('Escape');
      await expect(dayModal).toBeHidden();
    }
  });

  test('renders large modals as dock-opposite side drawers on desktop (1280x800) and persists /settings overrides', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');
    await createSampleBook(page, 'El Imperio Final');

    // Default auto with desktop dock on left -> drawers open on right
    await page.getByTestId('top-header-add-book-btn').click();
    const createPanel = page.getByTestId('create-modal-panel');
    await expect(createPanel).toBeVisible();
    await expect(createPanel).toHaveAttribute('data-drawer-side', 'right');
    await expect(createPanel).toHaveClass(/sheet-drawer-right/);
    await waitForSheetSettled(createPanel);
    let box = await createPanel.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(Math.abs(box.x + box.width - 1280)).toBeLessThanOrEqual(2);
      expect(box.height).toBeGreaterThanOrEqual(798);
    }
    await assertNoHorizontalOverflow(page, 'book-create-modal desktop right');
    await page.keyboard.press('Escape');
    await expect(createPanel).toBeHidden();

    // Open BookDetailModal -> right side drawer
    await page
      .getByRole('button', { name: 'Ver detalles: El Imperio Final', exact: true })
      .first()
      .click();
    const detailPanel = page.locator('app-book-detail-modal [data-drawer-side]');
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toHaveAttribute('data-drawer-side', 'right');
    await expect(detailPanel).toHaveClass(/sheet-drawer-right/);
    await waitForSheetSettled(detailPanel);
    box = await detailPanel.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(Math.abs(box.x + box.width - 1280)).toBeLessThanOrEqual(2);
      expect(box.height).toBeGreaterThanOrEqual(798);
    }
    await page.keyboard.press('Escape');
    await expect(detailPanel).toBeHidden();

    // Switch desktop dock to 'right' with modalDrawerSide === 'auto' -> auto-flips to 'left'
    await page.evaluate(() => localStorage.setItem('bookstack_desktop_dock_v1', 'right'));
    await page.reload();
    await page.getByTestId('top-header-add-book-btn').click();
    await expect(createPanel).toBeVisible();
    await expect(createPanel).toHaveAttribute('data-drawer-side', 'left');
    await expect(createPanel).toHaveClass(/sheet-drawer-left/);
    await waitForSheetSettled(createPanel);
    box = await createPanel.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.x).toBeLessThanOrEqual(2);
      expect(box.height).toBeGreaterThanOrEqual(798);
    }
    await page.keyboard.press('Escape');
    await expect(createPanel).toBeHidden();

    // Override to explicit 'right' in /settings?tab=general (even while dock is on right)
    await page.goto('/settings?tab=general');
    await page.getByTestId('settings-drawer-side-right').click();
    await expect(page.getByTestId('settings-drawer-side-right')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.reload();
    await expect(page.getByTestId('settings-drawer-side-right')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    await page.goto('/books');
    await page.getByTestId('top-header-add-book-btn').click();
    await expect(createPanel).toHaveAttribute('data-drawer-side', 'right');
    await waitForSheetSettled(createPanel);
    box = await createPanel.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(Math.abs(box.x + box.width - 1280)).toBeLessThanOrEqual(2);
    }
    await page.keyboard.press('Escape');

    // Override to explicit 'left' in /settings?tab=general and verify persistence across reload
    await page.goto('/settings?tab=general');
    await page.getByTestId('settings-drawer-side-left').click();
    await expect(page.getByTestId('settings-drawer-side-left')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.reload();
    await expect(page.getByTestId('settings-drawer-side-left')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    await page.goto('/books');
    await page.getByTestId('top-header-add-book-btn').click();
    await expect(createPanel).toHaveAttribute('data-drawer-side', 'left');
    await waitForSheetSettled(createPanel);
    box = await createPanel.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.x).toBeLessThanOrEqual(2);
    }
  });

  test('renders large modals as tall bottom sheets on mobile (375x812 and 412x915) without overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');
    await createSampleBook(page, 'El Camino de los Reyes');

    for (const vp of [
      { width: 375, height: 812, label: '375x812' },
      { width: 412, height: 915, label: '412x915' },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      // BookCreateModal
      await page.getByTestId('top-header-add-book-btn').click();
      const createPanel = page.getByTestId('create-modal-panel');
      await expect(createPanel).toBeVisible();
      await waitForSheetSettled(createPanel);
      await assertFlushBottom(createPanel, vp.height, `book-create-modal (${vp.label})`);
      const createBox = await createPanel.boundingBox();
      expect(createBox?.width ?? 0).toBeLessThanOrEqual(vp.width);
      await assertNoHorizontalOverflow(page, `book-create-modal (${vp.label})`);
      await page.keyboard.press('Escape');
      await expect(createPanel).toBeHidden();

      // BookDetailModal
      await page
        .getByRole('button', { name: 'Ver detalles: El Camino de los Reyes', exact: true })
        .first()
        .click();
      const detailPanel = page.locator('app-book-detail-modal [data-drawer-side]');
      await expect(detailPanel).toBeVisible();
      await waitForSheetSettled(detailPanel);
      await assertFlushBottom(detailPanel, vp.height, `book-detail-modal (${vp.label})`);
      const detailBox = await detailPanel.boundingBox();
      expect(detailBox?.width ?? 0).toBeLessThanOrEqual(vp.width);
      await assertNoHorizontalOverflow(page, `book-detail-modal (${vp.label})`);
      await page.keyboard.press('Escape');
      await expect(detailPanel).toBeHidden();
    }
  });

  test('preserves centered/Spotlight system overlays (CommandPalette & ConfirmDialog) with higher z-index', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');
    await createSampleBook(page, 'Juramentada');

    // 1. CommandPalette remains Spotlight (not sheet/drawer)
    await page.keyboard.press('Control+k');
    const palette = page.getByTestId('command-palette-dialog');
    await expect(palette).toBeVisible();
    const paletteClasses = (await palette.getAttribute('class')) ?? '';
    expect(paletteClasses).not.toMatch(/sheet-bottom|sheet-drawer-right|sheet-drawer-left/);
    const paletteBox = await palette.boundingBox();
    expect(paletteBox).not.toBeNull();
    if (paletteBox) {
      expect(paletteBox.y + paletteBox.height).toBeLessThan(760);
    }
    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();

    // 2. ConfirmDialog remains centered (not sheet/drawer) and stacks above modal backdrops (z-70 > z-50)
    await page.getByRole('button', { name: 'Eliminar Juramentada', exact: true }).first().click();
    const confirmDialog = page.locator('app-confirm-dialog [role="alertdialog"]');
    await expect(confirmDialog).toBeVisible();
    const confirmClasses = (await confirmDialog.getAttribute('class')) ?? '';
    expect(confirmClasses).not.toMatch(/sheet-bottom|sheet-drawer-right|sheet-drawer-left/);
    const confirmBox = await confirmDialog.boundingBox();
    expect(confirmBox).not.toBeNull();
    if (confirmBox) {
      // Centered vertically rather than flush bottom
      expect(confirmBox.y + confirmBox.height).toBeLessThan(750);
    }
    const confirmBackdropZ = await page
      .locator('app-confirm-dialog .modal-backdrop')
      .evaluate((el) => Number.parseInt(getComputedStyle(el).zIndex, 10));
    expect(confirmBackdropZ).toBeGreaterThanOrEqual(70);
    await page.keyboard.press('Escape');
    await expect(confirmDialog).toBeHidden();
  });

  test('disables sheet and drawer animations when reducedMotion is enabled', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings?tab=general');
    await page.getByTestId('reduced-motion-reduce-btn').click();
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'reduce');

    await page.goto('/');

    // Bottom sheet: animationName === 'none'
    await page.getByTestId('top-header-streak-pill').click();
    const streakModal = page.getByTestId('reading-streak-modal');
    await expect(streakModal).toBeVisible();
    const bottomAnimName = await streakModal.evaluate((el) => getComputedStyle(el).animationName);
    expect(bottomAnimName).toBe('none');
    await page.keyboard.press('Escape');
    await expect(streakModal).toBeHidden();

    // Side drawer: animationName === 'none'
    await page.getByTestId('top-header-add-book-btn').click();
    const createPanel = page.getByTestId('create-modal-panel');
    await expect(createPanel).toBeVisible();
    await expect(createPanel).toHaveClass(/sheet-drawer-right/);
    const drawerAnimName = await createPanel.evaluate((el) => getComputedStyle(el).animationName);
    expect(drawerAnimName).toBe('none');
    await page.keyboard.press('Escape');
    await expect(createPanel).toBeHidden();
  });

  test('hides native scrollbars globally and prevents layout shift when opening/closing modals', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 500 });
    await page.goto('/');
    await expect(page.getByTestId('top-header-add-book-btn')).toBeVisible();

    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollHeight))
      .toBeGreaterThan(500);
    const beforeMetrics = await page.evaluate(() => ({
      scrollbarWidth: getComputedStyle(document.documentElement).scrollbarWidth,
      innerWidth: window.innerWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight,
    }));

    expect(beforeMetrics.scrollbarWidth).toBe('none');
    expect(beforeMetrics.scrollHeight).toBeGreaterThan(500);
    expect(beforeMetrics.clientWidth).toBe(beforeMetrics.innerWidth);

    // Open a modal that acquires scroll lock and verify zero horizontal layout shift
    await page.getByTestId('top-header-add-book-btn').click();
    const createPanel = page.getByTestId('create-modal-panel');
    await expect(createPanel).toBeVisible();

    const duringClientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(duringClientWidth).toBe(beforeMetrics.clientWidth);

    await page.keyboard.press('Escape');
    await expect(createPanel).toBeHidden();

    const afterClientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(afterClientWidth).toBe(beforeMetrics.clientWidth);
  });
});
