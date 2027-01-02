import { expect, Page, test } from '@playwright/test';
import { Book } from '../../src/app/domain/books/models/book.model';

const ROUTES = [
  '/',
  '/books',
  '/series',
  '/stats',
  '/settings',
  '/settings?tab=catalog',
  '/settings?tab=data',
  '/settings?tab=privacy',
  '/settings?tab=advanced',
  '/about',
] as const;

const POPULATED_MOBILE_ROUTES = [
  '/',
  '/books',
  '/series',
  '/stats',
  '/settings',
  '/about',
] as const;

const VIEWPORTS = [
  { name: 'mobile-xs', width: 320, height: 568 },
  { name: 'mobile-sm', width: 375, height: 667 },
  { name: 'mobile-md', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'tablet-sidebar', width: 1000, height: 800 },
  { name: 'desktop', width: 1280, height: 800 },
] as const;

const SEED_BOOKS: Book[] = [
  {
    id: 'overflow-book-1',
    title: 'El Archivo de las Tormentas: El Camino de los Reyes',
    author: 'Brandon Sanderson',
    totalPages: 1200,
    currentPage: 420,
    status: 'reading',
    format: 'Físico',
    rating: 9.5,
    genre: ['Fantasía', 'Épica'],
    series: { id: 'stormlight', name: 'El Archivo de las Tormentas', volumeNumber: 1 },
    startDate: '2026-01-05',
    createdAt: '2026-01-05T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
  },
  {
    id: 'overflow-book-2',
    title: 'Cien Años de Soledad',
    author: 'Gabriel García Márquez',
    totalPages: 450,
    currentPage: 450,
    status: 'completed',
    format: 'Ebook',
    ebook: {
      format: 'epub',
      fileName: 'cien-anos-de-soledad.epub',
      sizeBytes: 2400,
      uploadedAt: '2026-01-10T10:00:00.000Z',
    },
    rating: 10,
    genre: ['Clásicos', 'Realismo Mágico'],
    startDate: '2026-01-10',
    endDate: '2026-02-12',
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-02-12T10:00:00.000Z',
  },
  {
    id: 'overflow-book-3',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 600,
    currentPage: 0,
    status: 'pending',
    format: 'Audiolibro',
    genre: ['Ciencia Ficción'],
    series: { id: 'dune-series', name: 'Dune Chronicles', volumeNumber: 1 },
    createdAt: '2026-02-01T10:00:00.000Z',
    updatedAt: '2026-02-01T10:00:00.000Z',
  },
];

async function seedPopulatedLibrary(page: Page): Promise<void> {
  await page.goto('/books');
  await page.evaluate(async (bookList) => {
    return new Promise<void>((resolve, reject) => {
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
      openReq.onsuccess = () => {
        const db = openReq.result;
        const tx = db.transaction('books', 'readwrite');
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
      openReq.onerror = () => reject(openReq.error);
    });
  }, SEED_BOOKS);

  await page.reload();
  await page.waitForSelector('main');
}

test.describe('Responsive layout overflow & single-landmark guard', () => {
  for (const viewport of VIEWPORTS) {
    for (const route of ROUTES) {
      test(`should render ${route} with zero horizontal overflow at ${viewport.name} (${viewport.width}px)`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto(route);
        await page.waitForSelector('main');

        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          mainCount: document.querySelectorAll('main').length,
        }));

        expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
        expect(metrics.mainCount).toBe(1);
      });
    }
  }

  test('should render /about author profile card with motto and all external links', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.goto('/about');
    await page.waitForSelector('main');

    await expect(page.getByText('Aitor Gallego-Casilda Romero').first()).toBeVisible();
    await expect(page.getByText('Aprende y deja aprender.')).toBeVisible();

    const expectedLinks = [
      'https://github.com/aitorgallegocr21',
      'https://aitorgallegocr21.github.io/personal-website/',
      'https://www.instagram.com/aitorgallegoo_cr/',
      'https://github.com/pawlum/pawlum-web',
    ];

    for (const url of expectedLinks) {
      const link = page.locator(`a[href="${url}"]`);
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });

  test('should keep mobile dock and all 6 populated routes within viewport bounds at 320px and 375px', async ({
    page,
  }) => {
    await seedPopulatedLibrary(page);

    for (const viewport of [
      { width: 320, height: 568 },
      { width: 375, height: 667 },
    ]) {
      await page.setViewportSize(viewport);
      for (const route of POPULATED_MOBILE_ROUTES) {
        await page.goto(route);
        await page.waitForSelector('main');

        const metrics = await page.evaluate(() => {
          const nav = document.querySelector('app-bottom-nav nav');
          const navRect = nav?.getBoundingClientRect();
          return {
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            innerHeight: window.innerHeight,
            navLeft: navRect?.left ?? 0,
            navRight: navRect?.right ?? 0,
            navTop: navRect?.top ?? 0,
            navBottom: navRect?.bottom ?? 0,
          };
        });

        expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
        expect(metrics.navLeft).toBeGreaterThanOrEqual(0);
        expect(metrics.navRight).toBeLessThanOrEqual(metrics.innerWidth + 1);
        expect(metrics.navTop).toBeGreaterThanOrEqual(0);
        expect(metrics.navBottom).toBeLessThanOrEqual(metrics.innerHeight + 1);
      }
    }
  });

  test('should keep book card quick-action buttons inside all 4 card bounds in grid and detailed modes across mobile and desktop', async ({
    page,
  }) => {
    await seedPopulatedLibrary(page);

    for (const width of [320, 360, 375, 412, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/books');
      await page.getByRole('button', { name: 'Vista detallada' }).click();
      await page.waitForSelector('[data-testid="detailed-card-quick-actions"]');
      await expect(page.getByTestId('detailed-read-ebook-btn')).toBeVisible();

      const detailedOverflow = await page.evaluate(() => {
        const cards = Array.from(document.querySelectorAll('app-book-detailed-card article'));
        return cards.some((card) => {
          const cardRect = card.getBoundingClientRect();
          const buttons = Array.from(
            card.querySelectorAll('[data-testid="detailed-card-quick-actions"] button')
          );
          return buttons.some((btn) => {
            const btnRect = btn.getBoundingClientRect();
            return (
              btnRect.left < cardRect.left - 1 ||
              btnRect.right > cardRect.right + 1 ||
              btnRect.top < cardRect.top - 1 ||
              btnRect.bottom > cardRect.bottom + 1
            );
          });
        });
      });
      expect(detailedOverflow, `Detailed card quick-action bounds overflow at ${width}px`).toBe(
        false
      );

      await page.getByRole('button', { name: 'Vista de cuadrícula' }).click();
      await page.waitForSelector('[data-testid="grid-card-quick-actions"]');
      await expect(page.getByTestId('grid-read-ebook-btn')).toBeVisible();

      const gridOverflow = await page.evaluate(() => {
        const cards = Array.from(document.querySelectorAll('app-book-grid-card article'));
        return cards.some((card) => {
          const cardRect = card.getBoundingClientRect();
          const buttons = Array.from(
            card.querySelectorAll('[data-testid="grid-card-quick-actions"] button')
          );
          return buttons.some((btn) => {
            const btnRect = btn.getBoundingClientRect();
            return (
              btnRect.left < cardRect.left - 1 ||
              btnRect.right > cardRect.right + 1 ||
              btnRect.top < cardRect.top - 1 ||
              btnRect.bottom > cardRect.bottom + 1
            );
          });
        });
      });
      expect(gridOverflow, `Grid card quick-action bounds overflow at ${width}px`).toBe(false);
    }
  });
});
