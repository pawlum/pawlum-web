import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, Page, test } from '@playwright/test';
import { Book } from '../../src/app/domain/books/models/book.model';

const SAMPLE_EPUB_PATH = resolve(__dirname, 'fixtures/sample-book.epub');
const APP_VERSION = (
  JSON.parse(readFileSync(resolve(__dirname, '../../package.json'), 'utf-8')) as { version: string }
).version;

async function seedLibraryForHardening(page: Page, books: Book[]): Promise<void> {
  await page.goto('/books');
  await page.evaluate(async (bookList) => {
    return new Promise<void>((resolvePromise, rejectPromise) => {
      const openReq = indexedDB.open('bookstackDB', 10);
      openReq.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains('books')) {
          db.createObjectStore('books', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('readingLogs')) {
          db.createObjectStore('readingLogs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('seriesMetadata')) {
          db.createObjectStore('seriesMetadata', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('ebookFiles')) {
          db.createObjectStore('ebookFiles', { keyPath: 'bookId' });
        }
        if (!db.objectStoreNames.contains('ebookMetadata')) {
          db.createObjectStore('ebookMetadata', { keyPath: 'bookId' });
        }
        if (!db.objectStoreNames.contains('bookCovers')) {
          db.createObjectStore('bookCovers', { keyPath: 'bookId' });
        }
      };
      openReq.onerror = () => rejectPromise(openReq.error);
      openReq.onsuccess = () => {
        const db = openReq.result;
        const tx = db.transaction(['books'], 'readwrite');
        const store = tx.objectStore('books');
        store.clear();
        for (const book of bookList) {
          store.put(book);
        }
        tx.oncomplete = () => resolvePromise();
        tx.onerror = () => rejectPromise(tx.error);
      };
    });
  }, books);
  await page.reload();
}

const SAMPLE_TINT_BOOKS: Book[] = [
  {
    id: 'hardening-book-1',
    title: 'El Archivo de las Tormentas',
    author: 'Brandon Sanderson',
    format: 'Físico',
    status: 'reading',
    currentPage: 150,
    totalPages: 400,
    series: { id: 'stormlight', name: 'Archivo de las Tormentas', order: 1 },
    coverDominantColor: '#3b82f6',
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-01-15T10:00:00.000Z',
  },
];

async function assertVisibleInputsHaveIdOrName(page: Page): Promise<void> {
  const missing = await page.evaluate(() => {
    const elements = Array.from(
      document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
        'input, select, textarea'
      )
    );
    return elements
      .filter((el) => {
        if (el.type === 'hidden') return false;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      })
      .filter((el) => !el.id.trim() && !el.name.trim())
      .map((el) => `${el.tagName.toLowerCase()}[type=${el.type || 'text'}]`);
  });
  expect(missing, `Visible form controls missing id or name: ${missing.join(', ')}`).toEqual([]);
}

test.describe('Phase 23 Hardening Regressions', () => {
  test('emits zero console/CSP/page errors across all routes including /reader/:id and keeps form controls accessible', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const cspViolations: string[] = [];
    const sandboxWarningsOrErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      const type = msg.type();
      const text = msg.text();
      if (
        type === 'error' ||
        (type === 'warning' && /sandbox|csp|securitypolicyviolation/i.test(text))
      ) {
        if (/sandbox|content security policy|csp|refused to/i.test(text)) {
          sandboxWarningsOrErrors.push(`${type}: ${text}`);
        }
      }
    });

    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => {
        const w = window as unknown as { __cspViolations?: string[] };
        w.__cspViolations = w.__cspViolations ?? [];
        w.__cspViolations.push(
          `${e.violatedDirective}:${e.blockedURI}@${e.sourceFile}:${e.lineNumber}`
        );
      });
    });

    await page.setViewportSize({ width: 1280, height: 800 });

    // Create a book with sample-book.epub so /reader/:id is exercised end-to-end
    await page.goto('/books');
    await page.getByRole('button', { name: 'Crear nuevo libro' }).click();
    await assertVisibleInputsHaveIdOrName(page);
    await page.getByTestId('create-import-ebook-btn').click();
    const attachDialog = page.locator('app-ebook-attach-modal [role="dialog"]');
    await attachDialog.locator('input[type="file"]').setInputFiles(SAMPLE_EPUB_PATH);
    await expect(attachDialog.getByTestId('ebook-selected-summary')).toBeVisible({
      timeout: 15000,
    });
    await attachDialog.getByTestId('strategy-manual-physical').click();
    await attachDialog.getByTestId('manual-physical-pages-input').fill('250');
    await attachDialog.getByTestId('ebook-attach-confirm').click();
    await expect(attachDialog).toBeHidden();
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();

    // Route sweep across core routes
    for (const route of ['/', '/books', '/series', '/stats', '/settings', '/about']) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      await assertVisibleInputsHaveIdOrName(page);
      const routeViolations = await page.evaluate(
        () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? []
      );
      cspViolations.push(...routeViolations);
    }

    // Open reader route
    await page.goto('/books');
    await page
      .getByRole('button', { name: 'Ver detalles: El Nombre del Viento Ebook', exact: true })
      .first()
      .click();
    await page.getByTestId('detail-read-ebook-cta').click();
    await expect(page).toHaveURL(/\/reader\//);
    await expect(page.getByTestId('reader-progress-badge')).toBeVisible({ timeout: 15000 });
    const readerViolations = await page.evaluate(
      () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? []
    );
    cspViolations.push(...readerViolations);

    expect(pageErrors).toEqual([]);
    expect(cspViolations).toEqual([]);
    expect(sandboxWarningsOrErrors).toEqual([]);
  });

  test('/about displays current version, all 5 metadata providers, foliate-js, ZIP/AES-GCM, and eBook reader in es and en', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/about');

    await expect(page.getByText(APP_VERSION)).toBeVisible();
    for (const provider of [
      'Open Library',
      'Google Books',
      'Apple Books',
      'Wikidata',
      'Internet Archive',
      'Crossref',
    ]) {
      await expect(page.getByText(provider, { exact: false }).first()).toBeVisible();
    }
    await expect(page.getByText('foliate-js', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('.ZIP', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('AES-GCM', { exact: false }).first()).toBeVisible();
    await expect(page.getByText(/lector.*ebook|ebook.*reader/i).first()).toBeVisible();

    // Switch language to English via Settings and verify /about parity in en
    await page.goto('/settings');
    await page.locator('#settings-language').click();
    await page.locator('#settings-language-listbox [role="option"][data-value="en"]').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible({
      timeout: 10000,
    });
    await page.goto('/about');

    await expect(page.getByText(APP_VERSION)).toBeVisible();
    for (const provider of [
      'Open Library',
      'Google Books',
      'Apple Books',
      'Wikidata',
      'Internet Archive',
      'Crossref',
    ]) {
      await expect(page.getByText(provider, { exact: false }).first()).toBeVisible();
    }
    await expect(page.getByText('foliate-js', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('.ZIP', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('AES-GCM', { exact: false }).first()).toBeVisible();
    await expect(page.getByText(/ebook reader/i).first()).toBeVisible();
  });

  test('Rule 11: reducedMotion, adaptiveCoverTint, offlineMode, and Settings Search work across routes', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedLibraryForHardening(page, SAMPLE_TINT_BOOKS);

    // 1. adaptiveCoverTint ON by default -> Book card, BookDetailModal, and Saga Bento card have data-book-tint-active="true"
    const bookCard = page
      .locator(
        'app-book-grid-card article, app-book-detailed-card article, app-book-compact-row article'
      )
      .first();
    await expect(bookCard).toHaveAttribute('data-book-tint-active', 'true');

    await page
      .getByRole('button', { name: 'Ver detalles: El Archivo de las Tormentas', exact: true })
      .first()
      .click();
    await expect(
      page.locator('app-book-detail-modal [data-book-tint-active="true"]').first()
    ).toBeVisible();
    await page.keyboard.press('Escape');

    await page.goto('/series');
    await expect(
      page.locator('app-saga-bento-card [data-book-tint-active="true"]').first()
    ).toBeVisible();

    // 2. Settings Search finds newly indexed controls (tint, wikidata, cache, calibre)
    await page.goto('/settings');
    const searchInput = page.getByTestId('settings-search-input');

    const searchTargets: Array<{ query: string; resultId: string; settingId: string }> = [
      {
        query: 'tint',
        resultId: 'settings-search-result-adaptive-cover-tint',
        settingId: 'pref-adaptive-tint',
      },
      {
        query: 'wikidata',
        resultId: 'settings-search-result-metadata-providers',
        settingId: 'pref-metadata-providers',
      },
      {
        query: 'cache',
        resultId: 'settings-search-result-selective-resets',
        settingId: 'pref-selective-resets',
      },
      {
        query: 'calibre',
        resultId: 'settings-search-result-data-portability',
        settingId: 'data-portability',
      },
    ];

    for (const target of searchTargets) {
      await searchInput.fill(target.query);
      const resultBtn = page.getByTestId(target.resultId);
      await expect(resultBtn).toBeVisible();
      await resultBtn.click();
      await expect(page.locator(`[data-setting-id="${target.settingId}"]`)).toBeVisible({
        timeout: 10000,
      });
    }

    // 3. Toggle adaptiveCoverTint OFF and reducedMotion ON ('reduce')
    await page.goto('/settings?tab=general');
    const adaptiveTintSwitch = page
      .locator('[data-setting-id="pref-adaptive-tint"] button[role="switch"]')
      .first();
    await expect(adaptiveTintSwitch).toHaveAttribute('aria-checked', 'true');
    await adaptiveTintSwitch.click();
    await expect(adaptiveTintSwitch).toHaveAttribute('aria-checked', 'false');

    const reduceBtn = page
      .locator('[data-setting-id="pref-reduced-motion"] button[aria-pressed]')
      .filter({ hasText: /Reducido/i })
      .first();
    await reduceBtn.click();
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'reduce');

    // Verify adaptiveCoverTint OFF removes data-book-tint-active on Book card and Saga card,
    // and reducedMotion neutralizes .card-lift transitionDuration on /books
    await page.goto('/books');
    const firstBookCard = page
      .locator(
        'app-book-grid-card article, app-book-detailed-card article, app-book-compact-row article'
      )
      .first();
    await expect(firstBookCard).not.toHaveAttribute('data-book-tint-active', 'true');
    const cardTransitionDuration = await page.evaluate(() => {
      const card = document.querySelector('.card-lift');
      return card ? window.getComputedStyle(card).transitionDuration : 'missing';
    });
    expect(cardTransitionDuration).toBe('0s');

    await page.goto('/series');
    await expect(page.locator('app-saga-bento-card [data-book-tint-active="true"]')).toHaveCount(0);

    // 4. Enable offlineMode and verify external lookup/enrichment requests are blocked
    const externalRequests: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (
        url.includes('openlibrary.org') ||
        url.includes('googleapis.com') ||
        url.includes('itunes.apple.com') ||
        url.includes('wikidata.org') ||
        url.includes('wikipedia.org')
      ) {
        externalRequests.push(url);
      }
    });

    await page.goto('/settings?tab=privacy');
    const offlineSwitch = page
      .locator(
        '[data-setting-id="privacy-offline"] button[role="switch"], [data-setting-id="pref-offline-mode"] button[role="switch"]'
      )
      .first();
    await offlineSwitch.click();
    await expect(offlineSwitch).toHaveAttribute('aria-checked', 'true');

    // Cover enrichment button must be disabled in offlineMode (on Data tab)
    await page.goto('/settings?tab=data');
    const enrichBtn = page
      .locator('[data-setting-id="cover-enrichment"] button:not([role="combobox"])')
      .first();
    await expect(enrichBtn).toBeDisabled();
    expect(externalRequests).toEqual([]);
  });
});
