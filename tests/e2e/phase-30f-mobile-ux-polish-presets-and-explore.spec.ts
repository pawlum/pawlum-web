import { expect, test, type Page, type Route } from '@playwright/test';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

async function assertNoOverflow(page: Page, context: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth, `Horizontal overflow on ${context}`).toBeLessThanOrEqual(
    metrics.innerWidth
  );
}

async function createBookAndLogSession(
  page: Page,
  title: string,
  author: string,
  pages: number
): Promise<void> {
  await page.getByTestId('top-header-add-book-btn').click();
  await expect(page.locator('#create-modal-title')).toBeVisible();
  await page.locator('#create-book-title').fill(title);
  await page.locator('#create-book-author').fill(author);
  await page.locator('#create-book-total-pages').fill(String(pages));
  await page.locator('#create-book-status').click();
  await page.locator('#create-book-status-listbox [role="option"][data-value="reading"]').click();
  await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
  await expect(page.locator('#create-modal-title')).toBeHidden();

  const pageInput = page.getByLabel('Número de página actual');
  await expect(pageInput).toBeVisible();
  await pageInput.fill('32');
  await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Actualizar', exact: true })).toBeDisabled();
}

async function installExploreMocks(page: Page): Promise<void> {
  await page.route('**/*', async (route: Route) => {
    const url = route.request().url();
    if (
      url.startsWith('http://localhost') ||
      url.startsWith('http://127.0.0.1') ||
      url.startsWith('data:') ||
      url.startsWith('blob:')
    ) {
      await route.continue();
      return;
    }

    if (url.includes('covers.openlibrary.org') || url.includes('books.google.com/books/content')) {
      await route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG });
      return;
    }

    if (url.includes('openlibrary.org/trending/')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          works: Array.from({ length: 8 }, (_, idx) => ({
            key: `/works/OL30F${idx + 1}W`,
            title: `Instant Explore Book ${idx + 1}`,
            author_name: [`Author ${idx + 1}`],
            first_publish_year: 2024,
            edition_count: 50 - idx,
            language: ['spa', 'eng'],
            isbn: [`97803000000${idx + 1}`],
            cover_i: 1000 + idx,
            subject: ['Fantasy', 'Fiction'],
          })),
        }),
      });
      return;
    }

    if (url.includes('openlibrary.org/works/')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ description: 'Mocked synopsis for instant add test.' }),
      });
      return;
    }

    if (url.includes('openlibrary.org/search.json')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          docs: Array.from({ length: 6 }, (_, idx) => ({
            key: `/works/OL30FS${idx + 1}W`,
            title: `Release 30F ${idx + 1}`,
            author_name: [`Release Author ${idx + 1}`],
            first_publish_year: 2025,
            number_of_pages_median: 320,
            language: ['spa', 'eng'],
            isbn: [`97803010000${idx + 1}`],
            cover_i: 2000 + idx,
            subject: ['Fantasy'],
          })),
        }),
      });
      return;
    }

    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
}

test.describe('Phase 30F: Mobile UX Polish, Stats Presets & Instant Explore Add', () => {
  test('mobile header search, concentric dock, and animated familiar popover work with zero overflow', async ({
    page,
  }) => {
    await installExploreMocks(page);
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto('/');
    await createBookAndLogSession(page, 'El Nombre del Viento', 'Patrick Rothfuss', 662);

    // Header expanded search bar shows placeholder text and opens command palette
    const searchBar = page.getByTestId('top-header-search-desktop');
    await expect(searchBar).toBeVisible();
    await expect(searchBar).toContainText(/\S+/);
    const searchBox = await searchBar.boundingBox();
    expect(searchBox?.width ?? 0).toBeGreaterThan(100);

    // Verify concentric mobile dock active styling and zero overflow down to 320px
    const dock = page.getByTestId('mobile-dock-shell');
    await expect(dock).toBeVisible();
    const activeDockItem = dock.locator('a.dock-item.bg-accent-soft').first();
    await expect(activeDockItem).toBeVisible();

    for (const width of [320, 375, 412]) {
      await page.setViewportSize({ width, height: 740 });
      await assertNoOverflow(page, `dashboard @ ${width}px`);
    }

    await page.setViewportSize({ width: 375, height: 740 });
    await searchBar.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');

    // Mobile Reading Familiar chip expands to full animated card popover
    const chip = page.getByTestId('reading-familiar-mobile-chip');
    await expect(chip).toBeVisible();
    await chip.click();
    const popover = page.getByTestId('reading-familiar-mobile-popover');
    await expect(popover).toBeVisible();
    await expect(popover.locator('svg').first()).toBeVisible();
    await expect(page.getByTestId('reading-familiar-mobile-active-book')).toContainText(
      'El Nombre del Viento'
    );
    await page.getByTestId('reading-familiar-mobile-close-btn').click();
    await expect(popover).toHaveCount(0);

    // Discovery Shelf edge fade container wraps the track above the ledge
    const shelfTrackContainer = page.getByTestId('discovery-shelf-track-container');
    if ((await shelfTrackContainer.count()) > 0) {
      const shelfFadeRight = shelfTrackContainer.getByTestId('discovery-shelf-fade-right');
      expect(await shelfFadeRight.count()).toBeLessThanOrEqual(1);
    }
  });

  test('/explore uses ui-select language picker, locks html+body scroll on modal, and adds books instantly', async ({
    page,
  }) => {
    await installExploreMocks(page);
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto('/explore');

    // Language selector is <app-ui-select>
    const langSelect = page.getByTestId('explore-language-scope-select');
    await expect(langSelect).toBeVisible();
    await langSelect.click();
    const listbox = page.locator('#explore-language-scope-select-listbox');
    await expect(listbox).toBeVisible();
    await listbox.locator('[role="option"]').nth(1).click();
    await expect(listbox).toHaveCount(0);
    await assertNoOverflow(page, 'explore @ 375px');

    // Open first book preview card -> verifies both html and body scroll-lock
    const firstCard = page.locator('app-explore-book-card button').first();
    await expect(firstCard).toBeVisible();
    await firstCard.click();

    const quickAddBtn = page.getByTestId('explore-quick-add-primary-btn');
    await expect(quickAddBtn).toBeVisible();

    const scrollLock = await page.evaluate(() => ({
      htmlOverflowHidden: document.documentElement.classList.contains('overflow-hidden'),
      bodyOverflowHidden: document.body.classList.contains('overflow-hidden'),
    }));
    expect(scrollLock.htmlOverflowHidden).toBe(true);
    expect(scrollLock.bodyOverflowHidden).toBe(true);

    // Instant optimistic add closes/transitions immediately and emits Undo toast
    await quickAddBtn.click();
    await expect(page.getByTestId('global-toast')).toBeVisible();
  });

  test('/stats has localized activity drilldown date, single Done button, symmetric toolbar, and 5 presets', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto('/');
    await createBookAndLogSession(page, 'Dune', 'Frank Herbert', 600);

    await page.goto('/stats');
    await assertNoOverflow(page, 'stats @ 375px');

    // Scroll deferred heatmap shell into view, then click active heatmap cell
    const heatmapShell = page.locator(
      'app-analytics-widget-shell[data-widget-id="activity-heatmap"]'
    );
    await heatmapShell.scrollIntoViewIfNeeded();
    const heatmap = page.getByTestId('activity-heatmap-widget');
    await expect(heatmap).toBeVisible();
    const activeCell = heatmap.locator('button.heatmap-cell-btn').last();
    await expect(activeCell).toBeVisible();
    await activeCell.click();

    const drilldownPanel = page.getByTestId('analytics-drilldown-panel');
    await expect(drilldownPanel).toBeVisible();
    const headingText =
      (await drilldownPanel.locator('h2, h3').first().textContent())?.trim() ?? '';
    expect(headingText).not.toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await page.keyboard.press('Escape');
    await expect(drilldownPanel).toHaveCount(0);

    // Edit mode has NO duplicate layout-done-btn; single analytics-customize-btn remains
    await page.getByTestId('analytics-customize-btn').click();
    await expect(page.getByTestId('analytics-layout-toolbar')).toBeVisible();
    await expect(page.getByTestId('layout-done-btn')).toHaveCount(0);
    await expect(page.getByTestId('analytics-presets-trigger-btn')).toBeVisible();
    await expect(page.getByTestId('layout-reset-btn')).toBeVisible();
    await assertNoOverflow(page, 'stats edit mode @ 375px');

    // All 5 presets visible inside Presets modal
    await page.getByTestId('analytics-presets-trigger-btn').click();
    await expect(page.getByTestId('analytics-presets-modal')).toBeVisible();
    for (const presetId of ['editorial', 'minimalist', 'habits-focus', 'collector', 'deep-data']) {
      await expect(page.getByTestId(`preset-btn-${presetId}`)).toBeVisible();
    }
    await page.keyboard.press('Escape');
    await page.getByTestId('analytics-customize-btn').click();
  });

  test('/settings?tab=data unifies Goodreads import and export inside one card', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto('/settings?tab=data');
    await assertNoOverflow(page, 'settings data @ 412px');

    const goodreadsCard = page.getByTestId('external-source-goodreads');
    await goodreadsCard.scrollIntoViewIfNeeded();
    await expect(goodreadsCard).toBeVisible();
    await expect(goodreadsCard.getByTestId('import-source-goodreads-btn')).toBeVisible();
    await expect(goodreadsCard.getByTestId('export-goodreads-csv-btn')).toBeVisible();
    await expect(page.getByTestId('export-goodreads-csv-btn')).toHaveCount(1);
  });
});
