import { expect, test } from '@playwright/test';

const THEME_PACKS = ['editorial', 'minimal', 'feline'] as const;
const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 375, height: 812 },
  { width: 1280, height: 800 },
] as const;

test.describe('Phase 30A: 3-Axis Theme Engine, Offline Typography & Contextual Top Header', () => {
  test('should persist theme pack and Pure AMOLED color mode across full page reload', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings');

    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme-pack', 'editorial');

    // Switch to Minimal pack
    await page.getByTestId('theme-pack-minimal-btn').click();
    await expect(html).toHaveAttribute('data-theme-pack', 'minimal');

    // Switch to Feline pack + Pure AMOLED mode
    await page.getByTestId('theme-pack-feline-btn').click();
    await expect(html).toHaveAttribute('data-theme-pack', 'feline');

    await page.getByTestId('theme-amoled-btn').click();
    await expect(html).toHaveAttribute('data-color-mode', 'amoled');
    await expect(html).toHaveClass(/dark/);

    // Reload and verify anti-FOUC persistence
    await page.reload();
    await expect(html).toHaveAttribute('data-theme-pack', 'feline');
    await expect(html).toHaveAttribute('data-color-mode', 'amoled');
    await expect(html).toHaveClass(/dark/);

    // Switch back to Editorial + Light
    await page.getByTestId('theme-pack-editorial-btn').click();
    await page.getByTestId('theme-light-btn').click();
    await expect(html).toHaveAttribute('data-theme-pack', 'editorial');
    await expect(html).toHaveAttribute('data-color-mode', 'light');
  });

  test('should make zero external font requests while loading local offline typography', async ({
    page,
  }) => {
    const externalFontRequests: string[] = [];
    page.on('request', (request) => {
      const url = request.url();
      if (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com')) {
        externalFontRequests.push(url);
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings');

    for (const pack of THEME_PACKS) {
      await page.getByTestId(`theme-pack-${pack}-btn`).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme-pack', pack);
    }

    await page.goto('/');
    await expect(page.getByTestId('top-header')).toBeVisible();
    expect(externalFontRequests).toEqual([]);
  });

  test('should show TopHeader on primary routes, hide on secondary/reader routes, and respect opt-out toggle', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const topHeader = page.getByTestId('top-header');

    // Primary routes show top header
    for (const route of ['/', '/books', '/stats']) {
      await page.goto(route);
      await expect(topHeader).toBeVisible();
    }

    // Secondary and reader routes hide top header
    for (const route of ['/settings', '/about', '/reader/nonexistent-id']) {
      await page.goto(route);
      await expect(topHeader).toBeHidden();
    }

    // Opt-out toggle suppresses top header on primary routes
    await page.goto('/settings');
    const toggle = page.getByTestId('toggle-top-header');
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');

    await page.goto('/');
    await expect(topHeader).toBeHidden();

    // Restore preference
    await page.goto('/settings');
    await page.getByTestId('toggle-top-header').click();
    await expect(page.getByTestId('toggle-top-header')).toHaveAttribute('aria-checked', 'true');
    await page.goto('/');
    await expect(topHeader).toBeVisible();
  });

  test('should have zero horizontal overflow across 320px, 375px, and 1280px for all theme packs with reduced motion', async ({
    page,
  }) => {
    await page.goto('/settings');
    await page.getByTestId('reduced-motion-reduce-btn').click();
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'reduce');

    for (const pack of THEME_PACKS) {
      await page.goto('/settings');
      await page.getByTestId(`theme-pack-${pack}-btn`).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme-pack', pack);

      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        for (const route of ['/', '/books', '/settings']) {
          await page.goto(route);
          await expect(page.locator('html')).toHaveAttribute('data-theme-pack', pack);
          const hasOverflow = await page.evaluate(
            () => document.documentElement.scrollWidth > document.documentElement.clientWidth
          );
          expect(hasOverflow, `Overflow on ${route} (${pack}, ${viewport.width}px)`).toBe(false);
        }
      }
    }
  });
});
