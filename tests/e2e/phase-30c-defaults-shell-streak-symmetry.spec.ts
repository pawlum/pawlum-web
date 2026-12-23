import { expect, test, type Page } from '@playwright/test';

const THEME_PACKS = ['feline', 'editorial', 'minimal'] as const;

const SYMMETRY_VIEWPORTS = [
  { width: 320, height: 568, label: '320px' },
  { width: 375, height: 812, label: '375px' },
  { width: 412, height: 915, label: 'Pixel 10 (412px)' },
  { width: 750, height: 900, label: '750px' },
  { width: 1280, height: 800, label: '1280px' },
] as const;

async function createBookWithQuote(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Añadir mi primer libro' }).click();
  await expect(page.locator('#create-modal-title')).toBeVisible();
  await page.locator('#create-book-title').fill('El Nombre del Viento');
  await page.locator('#create-book-author').fill('Patrick Rothfuss');
  await page.locator('#create-book-total-pages').fill('662');
  await page.locator('#create-book-status').click();
  await page.locator('#create-book-status-listbox [role="option"][data-value="reading"]').click();
  await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
  await expect(page.locator('#create-modal-title')).toBeHidden();

  // Open BookDetailModal from hero and add a quote so QuoteRecallWidget renders
  await page.getByTestId('hero-cover-detail-trigger').click();
  const detailPanel = page.locator('app-book-detail-modal .modal-panel');
  await expect(detailPanel).toBeVisible();

  const annotationsTab = detailPanel.getByRole('tab', { name: /Notas|Citas|Anotaciones/i });
  if ((await annotationsTab.count()) > 0) {
    await annotationsTab.click();
  }

  const addAnnotationBtn = detailPanel.getByRole('button', {
    name: /Añadir cita|Nueva anotación|Añadir nota/i,
  });
  if ((await addAnnotationBtn.count()) > 0) {
    await addAnnotationBtn.first().click();
    const textarea = page.locator('#annotation-content, textarea[name="content"]').first();
    if ((await textarea.count()) > 0) {
      await textarea.fill('Es el silencio de tres partes.');
      await page
        .getByRole('button', { name: /Guardar/i })
        .last()
        .click();
    }
  }

  await page.keyboard.press('Escape');
  await expect(detailPanel).toBeHidden();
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

test.describe('Phase 30C: Theme Defaults, Brand Lock, Shell Deduplication, Streak Modal & Symmetry', () => {
  test('should boot into feline default, keep brand logo color in minimal, and show Familiar across all themes', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme-pack', 'feline');

    const familiarDesktop = page.getByTestId('reading-familiar-desktop');
    await expect(familiarDesktop).toBeVisible();

    for (const pack of THEME_PACKS) {
      await page.goto('/settings');
      await page.getByTestId(`theme-pack-${pack}-btn`).click();
      await expect(html).toHaveAttribute('data-theme-pack', pack);

      // Brand logo stays permanently full-color across every theme pack
      const brandSvgs = page.locator('app-brand-logo svg[data-brand-variant]');
      const count = await brandSvgs.count();
      expect(count).toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        await expect(brandSvgs.nth(i)).toHaveAttribute('data-brand-variant', 'color');
      }

      // Universal Reading Familiar visible on primary routes
      await page.goto('/');
      await expect(familiarDesktop).toBeVisible();
    }

    // Hidden inside /reader/:id
    await page.goto('/reader/nonexistent-id');
    await expect(familiarDesktop).toHaveCount(0);

    // Hidden when Settings mode is set to 'hidden'
    await page.goto('/settings');
    await page.getByTestId('reading-familiar-mode-hidden-btn').click();
    await page.goto('/');
    await expect(familiarDesktop).toHaveCount(0);
  });

  test('should deduplicate desktop sidebar Add Book, left-align top-dock search, and style Command Palette kbd hints', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const sidebar = page.locator('aside.dock-shell-vertical');
    await expect(sidebar).toBeVisible();
    await expect(page.getByTestId('top-header')).toBeVisible();

    // On / with TopHeader visible, sidebar omits + Add Book button
    await expect(sidebar.getByRole('button', { name: 'Crear nuevo libro' })).toHaveCount(0);

    // On /settings, sidebar also omits + Add Book button permanently (header-only CTA)
    await page.goto('/settings');
    await expect(page.getByTestId('top-header')).toBeHidden();
    await expect(sidebar.getByRole('button', { name: 'Crear nuevo libro' })).toHaveCount(0);

    // Switch desktop dock to 'top' and verify top-header search aligns flush left
    await page.getByTestId('dock-desktop-top').click();
    await page.goto('/');
    const header = page.getByTestId('top-header');
    const searchTrigger = page.getByTestId('top-header-search-desktop');
    await expect(searchTrigger).toBeVisible();
    await expect(searchTrigger).toHaveClass(/md:mr-auto/);

    const headerBox = await header.boundingBox();
    const searchBox = await searchTrigger.boundingBox();
    expect(headerBox).not.toBeNull();
    expect(searchBox).not.toBeNull();
    if (headerBox && searchBox) {
      expect(searchBox.x - headerBox.x).toBeLessThanOrEqual(48);
    }

    // Open Command Palette and verify 3 <kbd> shortcut hints in footer
    await searchTrigger.click();
    const dialog = page.getByTestId('command-palette-dialog');
    await expect(dialog).toBeVisible();
    const footerKbds = page.locator('app-command-palette kbd');
    await expect(footerKbds).toHaveCount(3);
    await expect(footerKbds.nth(0)).toContainText('↑↓');
    await expect(footerKbds.nth(1)).toContainText('Enter');
    await expect(footerKbds.nth(2)).toContainText('Esc');
    await page.keyboard.press('Escape');
  });

  test('should open and close Reading Streak Modal from TopHeader flame pill without Dashboard widget', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await expect(page.locator('app-reading-streak-widget')).toHaveCount(0);

    const streakPill = page.getByTestId('top-header-streak-pill');
    await expect(streakPill).toBeVisible();
    await expect(streakPill.locator('app-streak-flame-icon')).toBeVisible();
    await streakPill.click();

    const streakModal = page.getByTestId('reading-streak-modal');
    await expect(streakModal).toBeVisible();
    await expect(streakModal.getByTestId('streak-modal-weekly-grid')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(streakModal).toBeHidden();
  });

  test('should enforce zero overflow and bounding-box symmetry across 320px, 375px, 412px, 750px, and 1280px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await createBookWithQuote(page);

    // 1. Overflow sweep across all target viewports and routes
    for (const vp of SYMMETRY_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of ['/', '/stats', '/about', '/explore']) {
        await page.goto(route);
        await page.waitForSelector('main');
        await assertNoOverflow(page, `${route} at ${vp.label}`);
      }
    }

    // 2. Pixel 10 (412x915): Hero page input & Actualizar share the same horizontal row
    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto('/');
    const pageInput = page.getByLabel('Número de página actual');
    const updateBtn = page.getByRole('button', { name: 'Actualizar', exact: true });
    await expect(pageInput).toBeVisible();
    await expect(updateBtn).toBeVisible();
    const inputBox = await pageInput.boundingBox();
    const btnBox = await updateBtn.boundingBox();
    expect(inputBox).not.toBeNull();
    expect(btnBox).not.toBeNull();
    if (inputBox && btnBox) {
      expect(Math.abs(inputBox.y - btnBox.y)).toBeLessThan(12);
    }

    // 3. Pixel 10 (412x915): QuoteRecallWidget has no half-width orphan button on line 2
    const quoteActions = page.getByTestId('quote-recall-actions');
    if ((await quoteActions.count()) > 0 && (await quoteActions.isVisible())) {
      const containerBox = await quoteActions.boundingBox();
      const buttons = quoteActions.locator('button');
      const btnCount = await buttons.count();
      if (containerBox && btnCount >= 2) {
        const boxes = [];
        for (let i = 0; i < btnCount; i++) {
          const b = await buttons.nth(i).boundingBox();
          if (b) {
            boxes.push(b);
          }
        }
        const firstRowY = boxes[0].y;
        const secondRowButtons = boxes.filter((b) => Math.abs(b.y - firstRowY) > 12);
        if (secondRowButtons.length === 1) {
          // Single button on row 2 must span full row width (no half-width orphan)
          expect(secondRowButtons[0].width).toBeGreaterThanOrEqual(containerBox.width * 0.9);
        }
      }
    }

    // 4. 750x900: /stats header action buttons do not overlap subtitle
    await page.setViewportSize({ width: 750, height: 900 });
    await page.goto('/stats');
    const headerRow = page.getByTestId('analytics-header-row');
    await expect(headerRow).toBeVisible();
    const subtitle = headerRow.locator('p').first();
    const actions = page.getByTestId('analytics-header-actions');
    const subtitleBox = await subtitle.boundingBox();
    const actionsBox = await actions.boundingBox();
    expect(subtitleBox).not.toBeNull();
    expect(actionsBox).not.toBeNull();
    if (subtitleBox && actionsBox) {
      const overlapsVertically =
        subtitleBox.y < actionsBox.y + actionsBox.height &&
        subtitleBox.y + subtitleBox.height > actionsBox.y;
      const overlapsHorizontally =
        subtitleBox.x < actionsBox.x + actionsBox.width &&
        subtitleBox.x + subtitleBox.width > actionsBox.x;
      expect(overlapsVertically && overlapsHorizontally).toBe(false);
    }

    // 5. 375x812 & 412x915: /settings reading speed controls span full width symmetrically when Reset is visible
    for (const width of [375, 412]) {
      await page.setViewportSize({ width, height: 812 });
      await page.goto('/settings?tab=catalog');
      const speedInput = page.getByTestId('settings-reading-speed-input');
      await expect(speedInput).toBeVisible();
      await speedInput.fill('320');
      await speedInput.dispatchEvent('change');

      const testBtn = page.getByTestId('open-reading-speed-test-btn');
      const resetBtn = page.getByTestId('reset-reading-speed-btn');
      const actionsRow = page.getByTestId('reading-speed-actions');
      await expect(resetBtn).toBeVisible();

      const rowBox = await actionsRow.boundingBox();
      const testBox = await testBtn.boundingBox();
      const resetBox = await resetBtn.boundingBox();
      expect(rowBox).not.toBeNull();
      expect(testBox).not.toBeNull();
      expect(resetBox).not.toBeNull();
      if (rowBox && testBox && resetBox) {
        // Both buttons sit on the same row with equal width and no orphan wrap
        expect(Math.abs(testBox.y - resetBox.y)).toBeLessThanOrEqual(2);
        expect(Math.abs(testBox.width - resetBox.width)).toBeLessThanOrEqual(4);
        expect(testBox.width + resetBox.width).toBeGreaterThanOrEqual(rowBox.width - 16);
      }
      await resetBtn.click();
      await assertNoOverflow(page, `/settings reading speed at ${width}px`);
    }
  });
});
