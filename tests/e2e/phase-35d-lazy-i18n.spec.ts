import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

test('Spanish dictionary modules do not export English copies', () => {
  const root = join(process.cwd(), 'src/app/core/i18n/domains');
  const visit = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (entry.name.endsWith('.i18n.ts') && !entry.name.endsWith('.en.i18n.ts')) {
        expect(readFileSync(path, 'utf8'), path).not.toMatch(/export\s+(?:const|\{)\s*EN_/);
      }
    }
  };
  visit(root);
});

for (const locale of ['es', 'en'] as const) {
  test(`loads routes and global book creation in ${locale} without translation errors`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.addInitScript(
      (language) => localStorage.setItem('bookstack_locale_v1', language),
      locale
    );
    for (const route of ['/', '/books', '/series', '/stats', '/explore', '/settings', '/about']) {
      await page.goto(route);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await expect(page.locator('main')).toBeVisible();
      await expect(page.locator('router-outlet + *')).toBeAttached();
    }
    await page.goto('/books');
    await page.getByTestId('top-header-add-book-btn').click();
    await expect(page.locator('#create-modal-title')).toBeVisible();
    await page.locator('#create-book-title').fill('Route test');
    await page.locator('#create-book-author').fill('Author test');
    await page.locator('#create-book-total-pages').fill('200');
    await page.locator('app-book-create-modal button[type="submit"]').last().click();
    await expect(page.locator('#create-modal-title')).toBeHidden();
    await page
      .getByRole('button', {
        name: locale === 'es' ? 'Ver detalles: Route test' : 'View details: Route test',
      })
      .first()
      .click();
    await expect(page.getByTestId('detail-author-btn-desktop')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
