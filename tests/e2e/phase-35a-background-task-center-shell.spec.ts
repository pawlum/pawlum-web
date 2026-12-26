import { expect, Page, test } from '@playwright/test';

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(overflow).toBe(false);
}

async function assertMinTouchTarget(page: Page, selector: string, minPx = 44): Promise<void> {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, `Expected bounding box for ${selector}`).not.toBeNull();
  expect(box?.height ?? 0, `Expected ${selector} height >= ${minPx}px`).toBeGreaterThanOrEqual(
    minPx
  );
  expect(box?.width ?? 0, `Expected ${selector} width >= ${minPx}px`).toBeGreaterThanOrEqual(minPx);
}

test.describe('Phase 35A Background Task Center Shell & Settings E2E', () => {
  test('keeps pills hidden when idle, attaches live region, and persists background task settings on desktop', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });

    // Idle state on home route (with top header)
    await page.goto('/');
    await expect(page.getByTestId('background-tasks-pill-header')).toHaveCount(0);
    await expect(page.getByTestId('background-tasks-pill-floating')).toHaveCount(0);
    const liveRegion = page.getByTestId('background-tasks-live-region');
    await expect(liveRegion).toBeAttached();
    await expect(liveRegion).toHaveAttribute('role', 'status');
    await expect(liveRegion).toHaveAttribute('aria-live', 'polite');

    // Settings search discovery for Spanish and English queries
    await page.goto('/settings?tab=general');
    await expect(page.getByTestId('background-tasks-pill-floating')).toHaveCount(0);
    await expect(page.getByTestId('background-tasks-pill-header')).toHaveCount(0);

    const searchInput = page.getByTestId('settings-search-input');
    await searchInput.fill('segundo plano');
    const esResult = page.getByTestId('settings-search-result-background-tasks');
    await expect(esResult).toBeVisible();
    await esResult.click();
    await expect(page.locator('[data-setting-id="pref-background-tasks"]')).toBeVisible();

    await searchInput.fill('background');
    const enResult = page.getByTestId('settings-search-result-background-tasks');
    await expect(enResult).toBeVisible();
    await enResult.click();
    await expect(page.locator('[data-setting-id="pref-background-tasks"]')).toBeVisible();

    // Change backgroundTaskAutoDismiss to '10s' and verify reload persistence
    const autoDismissBtn = page.getByTestId('bg-task-auto-dismiss-select');
    await expect(autoDismissBtn).toHaveAttribute('data-value', '5s');
    await autoDismissBtn.click();
    await page
      .locator('#settings-bg-task-auto-dismiss-listbox [role="option"][data-value="10s"]')
      .click();
    await expect(autoDismissBtn).toHaveAttribute('data-value', '10s');

    await page.reload();
    await expect(page.getByTestId('bg-task-auto-dismiss-select')).toHaveAttribute(
      'data-value',
      '10s'
    );

    // Reduced-motion attribute safety check
    const reducedMotionToggle = page.getByTestId('toggle-reduced-motion');
    if ((await reducedMotionToggle.count()) > 0) {
      await reducedMotionToggle.click();
      await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'reduce');
    }

    expect(consoleErrors).toEqual([]);
  });

  test('shows safe state for system notifications when permission is denied or unsupported', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.addInitScript(() => {
      Object.defineProperty(window, 'Notification', {
        configurable: true,
        writable: true,
        value: class MockDeniedNotification {
          static permission: NotificationPermission = 'denied';
          static requestPermission = async () => 'denied' as NotificationPermission;
        },
      });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings?tab=general');

    const toggle = page.getByTestId('toggle-background-system-notifications');
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByTestId('bg-system-notifications-hint')).toBeVisible();

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByTestId('bg-system-notifications-hint')).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test('enforces zero horizontal overflow and >=44x44px touch targets on mobile viewports', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    for (const vp of [
      { width: 375, height: 812 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(vp);

      await page.goto('/');
      await assertNoHorizontalOverflow(page);

      await page.goto('/settings?tab=general');
      await assertNoHorizontalOverflow(page);
      await assertMinTouchTarget(page, '[data-testid="bg-task-auto-dismiss-select"]');
      await assertMinTouchTarget(page, '[data-testid="toggle-background-system-notifications"]');
    }

    expect(consoleErrors).toEqual([]);
  });
});
