import { expect, Page, test } from '@playwright/test';
import { Book } from '../../src/app/domain/books/models/book.model';

function buildLargeCatalog(count: number): Book[] {
  return Array.from({ length: count }, (_, index) => {
    const num = index + 1;
    const padded = String(num).padStart(2, '0');
    const day = String((index % 28) + 1).padStart(2, '0');
    const month = num <= 28 ? '01' : '02';
    return {
      id: `bulk-book-${padded}`,
      title: num === 44 ? 'El Manuscrito Oculto 44' : `Novela Catalogada ${padded}`,
      author: `Autora ${padded}`,
      format: 'Físico',
      status: 'pending',
      currentPage: 0,
      totalPages: 250 + num,
      createdAt: `2026-${month}-${day}T10:00:00.000Z`,
      updatedAt: `2026-${month}-${day}T10:00:00.000Z`,
    };
  });
}

async function seedCatalog(page: Page, books: Book[]): Promise<void> {
  await page.goto('/books');
  await page.evaluate(async (bookList) => {
    return new Promise<void>((resolve, reject) => {
      const openReq = indexedDB.open('bookstackDB', 10);
      openReq.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        for (const storeName of ['books', 'readingLogs', 'seriesMetadata']) {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, { keyPath: 'id' });
          }
        }
        for (const storeName of ['ebookFiles', 'ebookMetadata', 'bookCovers']) {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, { keyPath: 'bookId' });
          }
        }
      };
      openReq.onerror = () => reject(openReq.error);
      openReq.onsuccess = () => {
        const db = openReq.result;
        const tx = db.transaction(['books'], 'readwrite');
        const store = tx.objectStore('books');
        store.clear();
        for (const book of bookList) {
          store.put(book);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
    });
  }, books);
  await page.reload();
}

const BOOK_CARD_SELECTOR =
  'app-book-grid-card article, app-book-detailed-card article, app-book-compact-row article';

test.describe('Phase 23B Regressions: Windowing, Debounced Search, Anti-FOUC & Strict CSP', () => {
  for (const viewport of [
    { name: 'mobile-375', width: 375, height: 812 },
    { name: 'desktop-1280', width: 1280, height: 800 },
  ]) {
    test(`windows initial 36 cards, expands on sentinel scroll, and finds tail item via debounced search (${viewport.name})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await seedCatalog(page, buildLargeCatalog(45));

      const cards = page.locator(BOOK_CARD_SELECTOR);
      await expect(cards).toHaveCount(36);

      const sentinel = page.locator('[data-testid="catalog-load-more-sentinel"]');
      await sentinel.scrollIntoViewIfNeeded();
      await expect(cards).toHaveCount(45);

      // Reload so window resets to 36, then search for an item beyond index 36
      await page.reload();
      await expect(cards).toHaveCount(36);

      const searchInput = page.locator('#catalog-search-input');
      await searchInput.fill('Manuscrito Oculto 44');
      await expect(cards).toHaveCount(1);
      await expect(cards.first()).toContainText('El Manuscrito Oculto 44');
    });
  }

  test('applies dark theme and emerald accent before Angular hydration at domcontentloaded (zero FOUC)', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem('bookstack_theme_v1', 'dark');
      localStorage.setItem('bookstack_accent_v1', 'emerald');
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const prePaintState = await page.evaluate(() => ({
      hasDarkClass: document.documentElement.classList.contains('dark'),
      accent: document.documentElement.getAttribute('data-accent'),
      colorScheme: document.documentElement.style.colorScheme,
    }));

    expect(prePaintState).toEqual({
      hasDarkClass: true,
      accent: 'emerald',
      colorScheme: 'dark',
    });
  });

  test('emits zero CSP violations, zero pageerrors, and zero console errors across core routes', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.addInitScript(() => {
      const violations: string[] = [];
      (window as unknown as { __cspViolations: string[] }).__cspViolations = violations;
      document.addEventListener('securitypolicyviolation', (event) => {
        violations.push(`${event.violatedDirective}:${event.blockedURI}`);
      });
    });

    for (const route of ['/', '/books', '/series', '/stats', '/settings', '/about']) {
      await page.goto(route, { waitUntil: 'networkidle' });
      const violations = await page.evaluate(
        () => (window as unknown as { __cspViolations: string[] }).__cspViolations
      );
      expect(violations, `CSP violations on ${route}`).toEqual([]);
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
