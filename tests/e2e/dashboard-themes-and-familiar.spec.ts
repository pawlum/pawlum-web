import { expect, test, type Page } from '@playwright/test';

const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 375, height: 812 },
  { width: 1280, height: 800 },
] as const;

const THEME_PACKS = ['editorial', 'minimal', 'feline'] as const;

async function createBook(
  page: Page,
  title: string,
  author: string,
  totalPages: string,
  status: 'reading' | 'pending'
): Promise<void> {
  const welcomeAddBtn = page.getByRole('button', { name: 'Añadir mi primer libro' });
  await expect(welcomeAddBtn).toBeVisible();
  await welcomeAddBtn.click();
  await expect(page.locator('#create-modal-title')).toBeVisible();
  await page.locator('#create-book-title').fill(title);
  await page.locator('#create-book-author').fill(author);
  await page.locator('#create-book-total-pages').fill(totalPages);
  if (status === 'reading') {
    await page.locator('#create-book-status').click();
    await page.locator('#create-book-status-listbox [role="option"][data-value="reading"]').click();
  }
  await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
  await expect(page.locator('#create-modal-title')).toBeHidden();
}

async function setThemePack(page: Page, pack: (typeof THEME_PACKS)[number]): Promise<void> {
  await page.goto('/settings');
  await page.getByTestId(`theme-pack-${pack}-btn`).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme-pack', pack);
}

test.describe('Phase 30B: Dashboard Motifs, Discovery Shelf & Reading Familiar v1', () => {
  test('should render square vs paw activity cells, hero ears & yarn bar strictly under feline theme, and update rolling 30-day metrics', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await createBook(page, 'Dune', 'Frank Herbert', '400', 'reading');
    await page.goto('/');

    const activityCard = page.locator('app-monthly-activity-widget article');
    await expect(activityCard).toBeVisible();

    // Feline (default): cat-paw SVG cells, subtle hero ears, yarn-ball progress indicator
    await expect(activityCard).toHaveAttribute('data-cell-style', 'paw');
    await expect(activityCard.locator('use[href="#pawlum-paw-cell"]').first()).toBeAttached();
    await expect(page.getByTestId('feline-hero-ears')).toBeVisible();
    await expect(page.getByTestId('yarn-ball-indicator')).toBeVisible();

    // Log reading progress and verify rolling 30-day total updates
    const pageInput = page.getByLabel('Número de página actual');
    await pageInput.fill('60');
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await expect(page.getByTestId('monthly-pages-total')).toHaveText('60');

    // Editorial: square cells, no feline hero ears, no yarn ball
    await setThemePack(page, 'editorial');
    await page.goto('/');
    await expect(activityCard).toHaveAttribute('data-cell-style', 'square');
    await expect(page.getByTestId('feline-hero-ears')).toHaveCount(0);
    await expect(page.getByTestId('yarn-ball-indicator')).toHaveCount(0);

    // Minimal: square cells, no feline hero ears, no yarn ball
    await setThemePack(page, 'minimal');
    await page.goto('/');
    await expect(activityCard).toHaveAttribute('data-cell-style', 'square');
    await expect(page.getByTestId('feline-hero-ears')).toHaveCount(0);
    await expect(page.getByTestId('yarn-ball-indicator')).toHaveCount(0);
  });

  test('should render offline TBR fallback in Quick Discovery Shelf with zero external requests and respect settings toggle', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    // Enable offline mode first so Discovery Shelf never fetches externally
    await page.goto('/settings');
    await page.getByTestId('settings-tab-privacy').click();
    const offlineToggle = page.getByTestId('offline-mode-toggle');
    await expect(offlineToggle).toHaveAttribute('aria-checked', 'false');
    await offlineToggle.click();
    await expect(offlineToggle).toHaveAttribute('aria-checked', 'true');

    // Seed one pending TBR book for the offline fallback shelf
    await page.goto('/');
    await createBook(page, 'Neuromancer', 'William Gibson', '271', 'pending');

    const externalRequests: string[] = [];
    page.on('request', (request) => {
      const url = request.url();
      if (url.startsWith('http://') || url.startsWith('https://')) {
        const origin = new URL(url).origin;
        if (!origin.includes('127.0.0.1') && !origin.includes('localhost')) {
          externalRequests.push(url);
        }
      }
    });

    await page.goto('/');
    await expect(page.locator('app-monthly-activity-widget')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const shelf = page.getByTestId('discovery-shelf-widget');
    await expect(shelf).toBeVisible();
    await expect(shelf.locator('[data-shelf-mode="tbr"]')).toBeVisible();
    // Feline is default theme: warm wood shelf ledge
    await expect(page.getByTestId('feline-shelf-ledge')).toBeVisible();
    await expect(page.getByTestId('minimal-shelf-ledge')).toHaveCount(0);
    await expect(shelf.getByRole('button', { name: 'Neuromancer', exact: true })).toBeVisible();
    expect(externalRequests).toEqual([]);

    // Switch to editorial theme and verify editorial shelf ledge
    await setThemePack(page, 'editorial');
    await page.goto('/');
    await expect(page.locator('app-monthly-activity-widget')).toBeVisible();
    await expect(async () => {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expect(page.getByTestId('editorial-shelf-ledge')).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 10000 });
    await expect(page.getByTestId('feline-shelf-ledge')).toHaveCount(0);

    // Toggle Discovery Shelf off in Settings and verify it hides
    await page.goto('/settings');
    const shelfToggle = page.getByTestId('toggle-dashboard-discovery-shelf');
    await expect(shelfToggle).toHaveAttribute('aria-checked', 'true');
    await shelfToggle.click();
    await expect(shelfToggle).toHaveAttribute('aria-checked', 'false');

    await page.goto('/');
    await expect(page.getByTestId('discovery-shelf-widget')).toHaveCount(0);
  });

  test('should govern Reading Familiar visibility by theme, collapse persistence, settings override, and hide inside /reader/:id', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Auto mode: visible across feline (default), editorial, and minimal
    const familiarDesktop = page.getByTestId('reading-familiar-desktop');
    await expect(familiarDesktop).toBeVisible();
    await expect(page.getByTestId('reading-familiar-card')).toBeVisible();

    await setThemePack(page, 'editorial');
    await page.goto('/');
    await expect(familiarDesktop).toBeVisible();

    await setThemePack(page, 'minimal');
    await page.goto('/');
    await expect(familiarDesktop).toBeVisible();

    await setThemePack(page, 'feline');
    await page.goto('/');
    await expect(familiarDesktop).toBeVisible();

    // Collapse and verify persistence across reload
    await page.getByTestId('reading-familiar-collapse-btn').click();
    await expect(page.getByTestId('reading-familiar-expand-btn')).toBeVisible();
    await expect(page.getByTestId('reading-familiar-card')).toHaveCount(0);

    await page.reload();
    await expect(page.getByTestId('reading-familiar-expand-btn')).toBeVisible();

    // Expand again
    await page.getByTestId('reading-familiar-expand-btn').click();
    await expect(page.getByTestId('reading-familiar-card')).toBeVisible();

    // Never renders inside /reader/:id
    await page.goto('/reader/nonexistent-id');
    await expect(page.getByTestId('reading-familiar-desktop')).toHaveCount(0);
    await expect(page.getByTestId('reading-familiar-mobile')).toHaveCount(0);

    // Mobile viewport renders compact chip with toggleable popover
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    const mobileChip = page.getByTestId('reading-familiar-mobile-chip');
    await expect(mobileChip).toBeVisible();
    await expect(page.getByTestId('reading-familiar-mobile-popover')).toHaveCount(0);
    await mobileChip.click();
    await expect(page.getByTestId('reading-familiar-mobile-popover')).toBeVisible();
    await page.getByTestId('reading-familiar-mobile-close-btn').click();
    await expect(page.getByTestId('reading-familiar-mobile-popover')).toHaveCount(0);

    // Settings override 'hidden' removes Familiar even under feline theme
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings');
    await page.getByTestId('reading-familiar-mode-hidden-btn').click();
    await expect(page.getByTestId('reading-familiar-mode-hidden-btn')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.goto('/');
    await expect(page.getByTestId('reading-familiar-desktop')).toHaveCount(0);
  });

  test('should have zero horizontal overflow on Dashboard at 320px, 375px, and 1280px across all themes with reducedMotion', async ({
    page,
  }) => {
    await page.goto('/settings');
    await page.getByTestId('reduced-motion-reduce-btn').click();
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'reduce');

    await page.goto('/');
    await createBook(page, 'Solaris', 'Stanislaw Lem', '204', 'reading');

    for (const pack of THEME_PACKS) {
      await setThemePack(page, pack);
      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        await page.goto('/');
        await expect(page.locator('html')).toHaveAttribute('data-theme-pack', pack);
        await expect(page.locator('app-monthly-activity-widget')).toBeVisible();
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth
        );
        expect(hasOverflow, `Dashboard overflow (${pack}, ${viewport.width}px)`).toBe(false);
      }
    }
  });
});
