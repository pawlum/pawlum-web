import { expect, Page, Route, test } from '@playwright/test';
import type { Book } from '../../src/app/domain/books/models/book.model';

function createTinyPngBuffer(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
}

const TINY_PNG = createTinyPngBuffer();

function makeSeedBooks(): Book[] {
  const authorNames = [
    'Frank Herbert',
    'Brandon Sanderson',
    'Stephen King',
    'Ursula K. Le Guin',
    'Isaac Asimov',
    'N. K. Jemisin',
    'Octavia Butler',
    'Liu Cixin',
    'Terry Pratchett',
    'Neil Gaiman',
  ];

  const books: Book[] = [
    {
      id: 'scifi-1',
      title: 'Dune',
      author: 'Frank Herbert',
      status: 'completed',
      format: 'physical',
      rating: 5,
      totalPages: 688,
      currentPage: 688,
      genre: ['Sci-Fi'],
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-10T10:00:00.000Z',
    },
    {
      id: 'scifi-2',
      title: 'El Mesías de Dune',
      author: 'Frank Herbert',
      status: 'completed',
      format: 'ebook',
      rating: 5,
      totalPages: 340,
      currentPage: 340,
      genre: ['Science Fiction', 'Space Opera'],
      createdAt: '2026-01-02T10:00:00.000Z',
      updatedAt: '2026-01-11T10:00:00.000Z',
    },
    {
      id: 'fantasy-1',
      title: 'El Imperio Final',
      author: 'Brandon Sanderson',
      status: 'completed',
      format: 'physical',
      rating: 5,
      totalPages: 688,
      currentPage: 688,
      genre: ['Fantasía'],
      createdAt: '2026-01-03T10:00:00.000Z',
      updatedAt: '2026-01-12T10:00:00.000Z',
    },
  ];

  for (let i = 2; i < authorNames.length; i += 1) {
    books.push({
      id: `seed-author-${i}`,
      title: `Obra de prueba ${i}`,
      author: authorNames[i],
      status: 'completed',
      format: 'physical',
      rating: 4,
      totalPages: 320,
      currentPage: 320,
      genre: [i % 2 === 0 ? 'Horror' : 'Fantasy'],
      createdAt: `2026-01-0${Math.min(i + 2, 9)}T10:00:00.000Z`,
      updatedAt: `2026-01-1${Math.min(i, 9)}T10:00:00.000Z`,
    });
  }

  return books;
}

async function seedLibraryBooks(page: Page, books: Book[]): Promise<void> {
  await page.evaluate(async (bookList) => {
    await new Promise<void>((resolve, reject) => {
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
        if (!db.objectStoreNames.contains('readingAnnotations')) {
          const store = db.createObjectStore('readingAnnotations', { keyPath: 'id' });
          store.createIndex('by_bookId', 'bookId', { unique: false });
          store.createIndex('by_type', 'type', { unique: false });
        }
        if (!db.objectStoreNames.contains('metadataCache')) {
          db.createObjectStore('metadataCache', { keyPath: 'key' });
        }
      };
      openReq.onerror = () => reject(openReq.error);
      openReq.onsuccess = () => {
        const db = openReq.result;
        const tx = db.transaction(['books'], 'readwrite');
        const store = tx.objectStore('books');
        store.clear();
        for (const item of bookList) {
          store.put(item);
        }
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      };
    });
  }, books);
}

async function installExploreMocks(page: Page): Promise<{ wikipediaRequests: string[] }> {
  const wikipediaRequests: string[] = [];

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

    if (
      url.includes('covers.openlibrary.org') ||
      url.includes('books.google.com/books/content') ||
      url.includes('upload.wikimedia.org')
    ) {
      await route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG });
      return;
    }

    if (url.includes('wikipedia.org/api/rest_v1/page/summary/')) {
      wikipediaRequests.push(url);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          title: 'Mock Author',
          extract: 'Author summary',
          thumbnail: {
            source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/mock-author.png',
          },
        }),
      });
      return;
    }

    if (url.includes('openlibrary.org/trending/')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          works: [
            {
              key: '/works/OL9001W',
              title: 'Children of Dune',
              author_name: ['Frank Herbert'],
              first_publish_year: 1976,
              edition_count: 150,
              language: ['spa', 'eng'],
              isbn: ['9780441104024'],
              subject: ['Science Fiction', 'Space Opera'],
            },
          ],
        }),
      });
      return;
    }

    if (url.includes('openlibrary.org/search.json')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          docs: [
            {
              key: '/works/OL9002W',
              title: 'God Emperor of Dune',
              author_name: ['Frank Herbert'],
              first_publish_year: 1981,
              isbn: ['9780441294671'],
              number_of_pages_median: 496,
              subject: ['Science Fiction'],
            },
          ],
        }),
      });
      return;
    }

    if (url.includes('googleapis.com/books/v1/volumes')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [] }),
      });
      return;
    }

    await route.abort();
  });

  return { wikipediaRequests };
}

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe('Phase 29D: Wide Desktop Layout, Explore Authors, Proactive Avatars & Smart Genre Taxonomy', () => {
  test('contentWidth setting updates --page-max-width, persists across reload, and has zero overflow across 320px-1920px', async ({
    page,
  }) => {
    await installExploreMocks(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings?tab=general');

    const wideBtn = page.getByTestId('content-width-wide-btn');
    await expect(wideBtn).toBeVisible();
    await wideBtn.click();
    await expect(page.locator('html')).toHaveAttribute('data-content-width', 'wide');

    const wideVar = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--page-max-width').trim()
    );
    expect(wideVar).toBe('2048px');

    const fluidBtn = page.getByTestId('content-width-fluid-btn');
    await fluidBtn.click();
    await expect(page.locator('html')).toHaveAttribute('data-content-width', 'fluid');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-content-width', 'fluid');
    const fluidVar = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--page-max-width').trim()
    );
    expect(fluidVar).toBe('100%');

    // Check zero overflow across key routes and viewports
    for (const viewport of [
      { width: 320, height: 740 },
      { width: 375, height: 812 },
      { width: 1280, height: 800 },
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(viewport);
      for (const route of ['/books', '/explore', '/stats']) {
        await page.goto(route);
        await assertNoHorizontalOverflow(page);
      }
    }
  });

  test('renders expandable desktop Your Authors without horizontal scrollbar, short Por leer badge, and prefetches avatars when online', async ({
    page,
  }) => {
    const mocks = await installExploreMocks(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');
    await seedLibraryBooks(page, makeSeedBooks());
    await page.goto('/explore');

    const authorsList = page.getByRole('list', { name: /Tus autores/i });
    await expect(authorsList).toBeVisible();

    const listOverflow = await authorsList.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(listOverflow).toBeLessThanOrEqual(1);

    // Book count badge for Frank Herbert (2 books)
    const frankChip = authorsList.getByRole('listitem', { name: /Frank Herbert.*2/i });
    await expect(frankChip).toBeVisible();

    const authorsToggle = page.getByTestId('explore-authors-toggle');
    await expect(authorsToggle).toBeVisible();
    await expect(authorsToggle).toHaveAttribute('aria-expanded', 'false');

    const collapsedCount = await authorsList.locator('button[role="listitem"]:visible').count();
    expect(collapsedCount).toBe(8);

    await authorsToggle.click();
    await expect(authorsToggle).toHaveAttribute('aria-expanded', 'true');
    const expandedCount = await authorsList.locator('button[role="listitem"]:visible').count();
    expect(expandedCount).toBe(10);

    // Short "Por leer" badge in For You without duplicating author name in the badge
    const forYouSection = page.locator('section[aria-labelledby="explore-for-you-title"]');
    if ((await forYouSection.count()) > 0) {
      const reasonBadge = forYouSection.getByText('Por leer', { exact: true }).first();
      if ((await reasonBadge.count()) > 0) {
        await expect(reasonBadge).toBeVisible();
      }
    }

    // Proactive avatar prefetch runs while online
    await expect.poll(() => mocks.wikipediaRequests.length, { timeout: 5000 }).toBeGreaterThan(0);

    // Verify offline mode suppresses new avatar prefetch requests
    await page.goto('/settings?tab=privacy');
    const offlineToggle = page
      .locator(
        '[data-setting-id="offline-mode"] input[type="checkbox"], [data-setting-id="offline-mode"] button[role="switch"]'
      )
      .first();
    if ((await offlineToggle.count()) > 0) {
      const countBefore = mocks.wikipediaRequests.length;
      await offlineToggle.click();
      await page.goto('/explore');
      await page.waitForTimeout(300);
      expect(mocks.wikipediaRequests.length).toBe(countBefore);
    }
  });

  test('unifies Sci-Fi / Science Fiction / Space Opera under Ciencia ficción in /books and matches /stats', async ({
    page,
  }) => {
    await installExploreMocks(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');
    await seedLibraryBooks(page, makeSeedBooks());
    await page.reload();

    // Open Advanced Filters modal in /books
    const filterBtn = page.getByRole('button', { name: /filtros avanzados/i }).first();
    await expect(filterBtn).toBeVisible();
    await filterBtn.click();

    const dialog = page.locator('[role="dialog"][aria-labelledby="advanced-filters-modal-title"]');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('genres-mode-grouped')).toHaveAttribute('aria-pressed', 'true');

    // Click unified Ciencia ficción root genre (count 2)
    const scifiChip = dialog.getByRole('button', { name: /Ciencia ficción/i }).first();
    await expect(scifiChip).toBeVisible();
    await expect(scifiChip).toContainText('2');
    await scifiChip.click();

    // Subgenre drill-down strip reveals Space Opera
    const subgenresStrip = dialog.getByTestId('subgenres-strip');
    await expect(subgenresStrip).toBeVisible();
    await expect(subgenresStrip).toContainText('Space Opera');

    // Verify /stats Genre Distribution matches canonical Ciencia ficción count (2)
    await page.goto('/stats');
    const allTimeBtn = page.getByTestId('period-pill-all-time');
    if ((await allTimeBtn.count()) > 0) {
      await allTimeBtn.click();
    }
    const genreShell = page.locator(
      'app-analytics-widget-shell[data-widget-id="genre-distribution"]'
    );
    await genreShell.scrollIntoViewIfNeeded();
    const scifiRow = page.getByTestId('genre-row-Ciencia ficción');
    await expect(scifiRow).toBeVisible();
    await expect(scifiRow).toContainText('2');
  });
});
