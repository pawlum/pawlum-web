import { expect, test } from '@playwright/test';

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
]) {
  test(`routes remain accessible without browser errors at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (
        message.type() === 'error' ||
        (message.type() === 'warning' &&
          /content security policy|autofill|form field/i.test(message.text()))
      )
        errors.push(message.text());
    });
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        console.error(`CSP violation: ${event.violatedDirective}`);
      });
    });
    for (const route of ['/', '/books', '/series', '/explore', '/stats', '/settings', '/about']) {
      await page.goto(route);
      await expect(page.locator('app-root')).toBeVisible();
      const problems = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        unnamed: [...document.querySelectorAll('input, select, textarea')]
          .filter((element) => !element.getAttribute('id') && !element.getAttribute('name'))
          .map((element) => element.outerHTML),
      }));
      expect(problems, route).toEqual({ overflow: false, unnamed: [] });
    }
    expect(errors).toEqual([]);
  });
}

test('factory reset removes the audiobook session and about reports release dependencies in both languages', async ({
  page,
}) => {
  await page.goto('/settings?tab=advanced');
  const stores = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('bookstackDB', 10);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const names = [...db.objectStoreNames];
    const tx = db.transaction(names, 'readwrite');
    for (const name of names) {
      const store = tx.objectStore(name);
      if (typeof store.keyPath !== 'string') throw new Error(`Unexpected key path: ${name}`);
      const record = {
        [store.keyPath]: 'reset-sentinel',
        bookId: 'reset-sentinel',
        name: 'Sentinel',
        normalizedKey: 'sentinel',
        title: 'Sentinel',
        author: 'Author',
        status: 'pending',
        totalPages: 1,
        currentPage: 0,
        type: 'note',
        content: 'Sentinel',
        format: 'wav',
        totalDurationSeconds: 0,
        totalSizeBytes: 0,
        trackCount: 0,
        tracks: [],
        chapters: [],
        positionSeconds: 0,
        bookmarks: [],
        uploadedAt: '2025-01-01',
        createdAt: '2025-01-01',
        updatedAt: '2025-01-01',
      };
      store.put(record);
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    localStorage.setItem('pawlum_audiobook_player_state', '{}');
    window.dispatchEvent(new Event('pawlum:audiobook-session-change'));
    return names;
  });
  expect(stores).toHaveLength(11);
  await expect(page.locator('app-audiobook-mini-player')).toHaveCount(1);
  await page.getByTestId('factory-reset-btn').click();
  await page.getByTestId('confirm-danger-reset-btn').click();
  await expect(page.getByTestId('danger-reset-modal')).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem('pawlum_audiobook_player_state'))
  ).toBeNull();
  await expect(page.locator('app-audiobook-mini-player')).toHaveCount(0);
  const counts = await page.evaluate(async (names) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('bookstackDB', 10);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction(names, 'readonly');
    const values = await Promise.all(
      names.map(
        (name) =>
          new Promise<number>((resolve, reject) => {
            const request = tx.objectStore(name).count();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          })
      )
    );
    db.close();
    return Object.fromEntries(names.map((name, index) => [name, values[index]]));
  }, stores);
  expect(counts).toEqual(Object.fromEntries(stores.map((name) => [name, 0])));
  for (const language of ['es', 'en']) {
    await page.goto('/settings');
    await page.locator('#settings-language').click();
    await page
      .locator(`#settings-language-listbox [role="option"][data-value="${language}"]`)
      .click();
    await expect(page.locator('h1')).toContainText(language === 'es' ? 'Ajustes' : 'Settings');
    await page.goto('/about');
    await expect(page.locator('h1')).toContainText(
      language === 'es' ? 'Acerca de Pawlum' : 'About Pawlum'
    );
    for (const term of [
      '3.6.0',
      'pdfjs-dist',
      'sql.js',
      'audiobookFiles',
      language === 'es' ? 'audiolibros locales' : 'local audiobooks',
      language === 'es' ? 'Conversor de formatos local' : 'Local format converter',
    ]) {
      await expect(page.locator('app-root')).toContainText(term);
    }
  }
});

test('command palette loads settings and highlights its target', async ({ page }) => {
  await page.goto('/books');
  await page.keyboard.press('Control+k');
  await page.getByTestId('command-palette-input').fill('tinte adaptativo');
  const result = page
    .getByTestId('command-palette-dialog')
    .getByText('Tinte adaptativo de portada');
  await expect(result).toBeVisible();
  await result.click();
  await expect(page.locator('[data-setting-id="pref-adaptive-tint"]')).toHaveClass(
    /setting-search-highlight/
  );
});

test('scroll guard releases and cards remain interactive', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/books');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('bookstackDB', 10);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction('books', 'readwrite');
    const store = transaction.objectStore('books');
    for (let i = 0; i < 50; i++) {
      store.put({
        id: `scroll-${i}`,
        title: `Scroll book ${i}`,
        author: 'Author',
        totalPages: 100,
        currentPage: 0,
        status: 'pending',
        createdAt: '2025-01-01',
        updatedAt: '2025-01-01',
      });
    }
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  });
  await page.reload();
  await page.getByRole('button', { name: 'Vista de cuadrícula' }).click();
  const card = page.locator('app-book-grid-card article').first();
  await expect(card).toBeVisible();
  await page.mouse.wheel(0, 1000);
  await expect(page.locator('html')).toHaveClass(/pawlum-scrolling/);
  await page.mouse.wheel(0, -1000);
  await expect(page.locator('html')).not.toHaveClass(/pawlum-scrolling/);
  const cover = card.locator('[role="button"]').first();
  await cover.hover();
  await expect(card).not.toHaveCSS('transition-duration', '0s');
  await cover.click();
  await expect(page.locator('app-book-detail-modal').getByRole('dialog')).toBeVisible();
});

test('direct lazy routes render their first heading in the selected language', async ({ page }) => {
  await page.addInitScript(() => {
    const headings: string[] = [];
    (window as unknown as { headingSnapshots: string[] }).headingSnapshots = headings;
    new MutationObserver(() => {
      const heading = document.querySelector('main h1')?.textContent?.trim();
      if (heading && headings[headings.length - 1] !== heading) headings.push(heading);
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  const routes = [
    { path: '/settings', es: 'Ajustes', en: 'Settings' },
    { path: '/stats', es: 'Estadísticas', en: 'Statistics' },
    { path: '/series', es: 'Sagas y Series', en: 'Sagas & Series' },
    { path: '/explore', es: 'Explorar', en: 'Explore' },
  ];
  for (const locale of ['es', 'en', 'es'] as const) {
    await page.goto('/settings');
    await page.locator('#settings-language').click();
    await page
      .locator(`#settings-language-listbox [role="option"][data-value="${locale}"]`)
      .click();
    await expect(page.locator('main h1')).toHaveText(locale === 'es' ? 'Ajustes' : 'Settings');
    for (const route of routes) {
      await page.goto(route.path);
      await expect(page.locator('main h1')).toHaveText(route[locale]);
      const snapshots = await page.evaluate(
        () => (window as unknown as { headingSnapshots: string[] }).headingSnapshots
      );
      expect(snapshots, `${locale} ${route.path}`).toEqual([route[locale]]);
    }
  }
});
