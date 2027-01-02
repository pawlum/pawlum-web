import { expect, Page, Route, test } from '@playwright/test';
import type { Book } from '../../src/app/domain/books/models/book.model';

function createTinyPngBuffer(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
}

const TINY_PNG = createTinyPngBuffer();

function makeTrendingWorks(count: number) {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    return {
      key: `/works/OL${1000 + n}W`,
      title: n === 1 ? 'El Camino de los Reyes' : `Trending Fantasy Book ${n}`,
      author_name: [n === 1 ? 'Brandon Sanderson' : `Trending Author ${n}`],
      first_publish_year: 2020 + (n % 5),
      edition_count: 100 - n,
      language: ['spa', 'eng'],
      isbn: [`978000000${String(n).padStart(4, '0')}`],
      subject: ['Fantasy', 'Fiction'],
    };
  });
}

function makeOpenLibrarySearchDocs(count: number) {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    return {
      key: `/works/OL2${String(n).padStart(4, '0')}W`,
      title: `Discovered Release ${n}`,
      author_name: [`Discovery Author ${n}`],
      first_publish_year: 2025,
      number_of_pages_median: 320 + n,
      language: ['spa', 'eng'],
      isbn: [`978100000${String(n).padStart(4, '0')}`],
      subject: ['Fantasy'],
    };
  });
}

const SEED_BOOKS: Book[] = [
  {
    id: 'owned-1',
    title: 'El Imperio Final',
    author: 'Brandon Sanderson',
    isbn: '9788466657662',
    status: 'completed',
    format: 'physical',
    rating: 5,
    totalPages: 688,
    currentPage: 688,
    publicationYear: 2006,
    genre: ['Fantasy'],
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-02-10T10:00:00.000Z',
  },
  {
    id: 'owned-2',
    title: 'El Pozo de la Ascensión',
    author: 'Brandon Sanderson',
    isbn: '9788466657679',
    status: 'completed',
    format: 'physical',
    rating: 5,
    totalPages: 784,
    currentPage: 784,
    publicationYear: 2007,
    genre: ['Fantasy'],
    createdAt: '2026-02-11T10:00:00.000Z',
    updatedAt: '2026-03-11T10:00:00.000Z',
  },
  {
    id: 'discarded-1',
    title: 'Vetoed Fantasy Book',
    author: 'Vetoed Author',
    isbn: '9789999999991',
    status: 'discarded',
    discardReason: 'Not my style',
    format: 'ebook',
    totalPages: 300,
    currentPage: 0,
    publicationYear: 2024,
    genre: ['Fantasy'],
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
  },
];

async function installExploreApiMocks(page: Page): Promise<void> {
  const trendingPayload = { works: makeTrendingWorks(18) };
  const releaseDocs = makeOpenLibrarySearchDocs(12);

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
      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: TINY_PNG,
      });
      return;
    }

    if (url.includes('openlibrary.org/trending/')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(trendingPayload),
      });
      return;
    }

    if (url.includes('openlibrary.org/works/')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          description:
            'A rich deterministic synopsis loaded on demand from the mocked Open Library works endpoint.',
        }),
      });
      return;
    }

    if (url.includes('openlibrary.org/search.json')) {
      const parsed = new URL(url);
      const authorParam = parsed.searchParams.get('author');
      const queryParam = parsed.searchParams.get('q') ?? '';

      if (authorParam) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            docs: [
              {
                key: '/works/OL9001W',
                title: 'El Imperio Final',
                author_name: [authorParam],
                first_publish_year: 2006,
                language: ['spa'],
                isbn: ['9788466657662'],
                number_of_pages_median: 688,
                subject: ['Fantasy'],
              },
              {
                key: '/works/OL9002W',
                title: 'Juramentada',
                author_name: [authorParam],
                first_publish_year: 2017,
                language: ['spa'],
                isbn: ['9788417347000'],
                number_of_pages_median: 1408,
                subject: ['Fantasy'],
              },
              {
                key: '/works/OL_REC_1',
                title: 'Palabras Radiantes',
                author_name: [authorParam],
                first_publish_year: 2014,
                language: ['spa'],
                isbn: ['9788466657549'],
                number_of_pages_median: 1248,
                subject: ['Fantasy'],
              },
            ],
          }),
        });
        return;
      }

      if (queryParam.toLowerCase().includes('dune')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            docs: [
              {
                key: '/works/OL8888W',
                title: 'Dune',
                author_name: ['Frank Herbert'],
                first_publish_year: 1965,
                isbn: ['9780441172719'],
                number_of_pages_median: 688,
                subject: ['Science Fiction'],
              },
            ],
          }),
        });
        return;
      }

      // New releases & recommendations fallback
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          docs: [
            // Owned & discarded books should be excluded from For You recommendations
            {
              key: '/works/OL_OWNED',
              title: 'El Imperio Final',
              author_name: ['Brandon Sanderson'],
              first_publish_year: 2006,
              isbn: ['9788466657662'],
              subject: ['Fantasy'],
            },
            {
              key: '/works/OL_DISCARDED',
              title: 'Vetoed Fantasy Book',
              author_name: ['Vetoed Author'],
              first_publish_year: 2024,
              isbn: ['9789999999991'],
              subject: ['Fantasy'],
            },
            {
              key: '/works/OL_REC_1',
              title: 'Palabras Radiantes',
              author_name: ['Brandon Sanderson'],
              first_publish_year: 2014,
              isbn: ['9788466657549'],
              number_of_pages_median: 1248,
              subject: ['Fantasy'],
            },
            ...releaseDocs,
          ],
        }),
      });
      return;
    }

    if (url.includes('googleapis.com/books/v1/volumes')) {
      const parsed = new URL(url);
      const q = (parsed.searchParams.get('q') ?? '').toLowerCase();
      if (q.includes('dune')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                id: 'gb-dune',
                volumeInfo: {
                  title: 'Dune',
                  authors: ['Frank Herbert'],
                  publishedDate: '1965',
                  pageCount: 688,
                  publisher: 'Ace',
                  categories: ['Science Fiction'],
                  industryIdentifiers: [{ type: 'ISBN_13', identifier: '9780441172719' }],
                  description: 'Arrakis desert planet classic.',
                },
              },
            ],
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: 'gb-rec-1',
              volumeInfo: {
                title: 'Palabras Radiantes',
                authors: ['Brandon Sanderson'],
                publishedDate: '2014',
                pageCount: 1248,
                categories: ['Fantasy'],
                industryIdentifiers: [{ type: 'ISBN_13', identifier: '9788466657549' }],
              },
            },
            {
              id: 'gb-new-1',
              volumeInfo: {
                title: 'Discovered Release 1',
                authors: ['Discovery Author 1'],
                publishedDate: '2025',
                pageCount: 350,
                categories: ['Fantasy'],
                industryIdentifiers: [{ type: 'ISBN_13', identifier: '9781000000001' }],
              },
            },
          ],
        }),
      });
      return;
    }

    // Abort any other unexpected third-party host so tests never rely on live network
    await route.abort();
  });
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

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(hasOverflow).toBe(false);
}

test.describe('Phase 29B: Explore & Discovery Hub', () => {
  test('desktop nav, For You filtering, Top 10 → Top 50, search, author panel & 1-click quick add', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await installExploreApiMocks(page);

    await page.goto('/');
    await seedLibraryBooks(page, SEED_BOOKS);
    await page.reload();

    // Navigate via desktop Sidebar
    const exploreNavLink = page.locator('aside a[href="/explore"]').first();
    await expect(exploreNavLink).toBeVisible();
    await exploreNavLink.click();
    await expect(page).toHaveURL(/\/explore$/);
    await expect(page.locator('#explore-page-title')).toHaveText('Explorar');

    // Personalized "Para ti" section excludes owned & discarded books
    const forYouSection = page.locator('section[aria-labelledby="explore-for-you-title"]');
    await expect(forYouSection).toBeVisible();
    await expect(forYouSection).toContainText('Palabras Radiantes');
    await expect(forYouSection).not.toContainText('Vetoed Fantasy Book');
    await expect(forYouSection).not.toContainText('El Imperio Final');

    // Trending Top 10 -> Top 50 expansion
    const trendingSection = page.locator('section[aria-labelledby="explore-trending-title"]');
    await expect(trendingSection.locator('article')).toHaveCount(10);
    await trendingSection.getByRole('button', { name: /Ver Top 50/i }).click();
    await expect(trendingSection.locator('article')).toHaveCount(12);
    await trendingSection.getByRole('button', { name: /Mostrar Top 10/i }).click();
    await expect(trendingSection.locator('article')).toHaveCount(10);

    // Local author quick-chip opens Author Detail Modal
    const authorChip = page.locator('div[role="list"] button', { hasText: 'Brandon Sanderson' });
    await expect(authorChip).toBeVisible();
    await authorChip.click();
    const authorDialog = page.locator(
      '[role="dialog"][aria-labelledby="author-detail-modal-title"]'
    );
    await expect(authorDialog).toBeVisible();
    await expect(authorDialog).toContainText('Juramentada');
    await authorDialog.getByTestId('author-detail-close-btn').click();
    await expect(authorDialog).toBeHidden();

    // Book Preview Modal -> 1-click Add to Pending -> live "En biblioteca" badge + duplicate prevention
    const firstTrendingCard = trendingSection.locator('article').first();
    await firstTrendingCard.locator('button').first().click();

    const previewModal = page.getByRole('dialog');
    await expect(previewModal).toBeVisible();
    await expect(previewModal).toContainText('Discovered Release 1');
    await previewModal.getByTestId('explore-quick-add-primary-btn').click();

    // Immediately transitions to "Already in your library" state (duplicate prevention)
    await expect(previewModal.getByTestId('explore-open-library-btn')).toBeVisible();
    await expect(previewModal.getByTestId('explore-quick-add-primary-btn')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(previewModal).toBeHidden();

    // Live "En biblioteca" badge appears on the card
    await expect(firstTrendingCard).toContainText('En biblioteca');

    // Reopening still shows "Abrir en mi biblioteca" instead of Add CTAs
    await firstTrendingCard.locator('button').first().click();
    await expect(previewModal).toBeVisible();
    await expect(previewModal.getByTestId('explore-open-library-btn')).toBeVisible();
    await expect(previewModal.getByTestId('explore-quick-add-primary-btn')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(previewModal).toBeHidden();

    // Free book search
    const searchInput = page.locator('#explore-search-input');
    await searchInput.fill('Dune');
    const searchSection = page.locator('section[aria-labelledby="explore-search-results-title"]');
    await expect(searchSection).toBeVisible();
    await expect(searchSection).toContainText('Dune');
    await expect(searchSection).toContainText('Frank Herbert');

    await assertNoHorizontalOverflow(page);
  });

  test('offline cached banner vs offline empty state with /settings?tab=privacy CTA', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await installExploreApiMocks(page);

    // 1. Offline with NO cache -> clean empty state with Privacy CTA
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('bookstack_app_preferences_v1', JSON.stringify({ offlineMode: true }));
    });
    await page.goto('/explore');

    await expect(page.getByText('Explorar requiere conexión para nuevas consultas')).toBeVisible();
    await expect(page.locator('#explore-search-input')).toBeDisabled();
    const privacyLink = page.locator('a[href="/settings?tab=privacy"]').first();
    await expect(privacyLink).toBeVisible();

    // 2. Switch online, populate cache, then go offline -> cached banner + feeds still visible
    await page.evaluate(() => {
      localStorage.setItem('bookstack_app_preferences_v1', JSON.stringify({ offlineMode: false }));
    });
    await page.goto('/explore');
    const trendingSection = page.locator('section[aria-labelledby="explore-trending-title"]');
    await expect(trendingSection.locator('article').first()).toBeVisible();

    await page.evaluate(() => {
      localStorage.setItem('bookstack_app_preferences_v1', JSON.stringify({ offlineMode: true }));
    });
    await page.reload();

    await expect(
      page.getByText('Sin conexión · Mostrando datos guardados en caché.')
    ).toBeVisible();
    await expect(page.locator('#explore-search-input')).toBeDisabled();
    await expect(trendingSection.locator('article').first()).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test('mobile dock /explore, /settings in overflow popover, EN locale & zero overflow at 320/375px', async ({
    page,
  }) => {
    await installExploreApiMocks(page);

    // 375px mobile viewport
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await seedLibraryBooks(page, SEED_BOOKS);
    await page.reload();

    // Navigate via mobile bottom dock /explore link
    const dockExplore = page.locator('nav a[href="/explore"]').last();
    await expect(dockExplore).toBeVisible();
    await dockExplore.click();
    await expect(page).toHaveURL(/\/explore$/);
    await expect(page.locator('#explore-page-title')).toHaveText('Explorar');
    await assertNoHorizontalOverflow(page);

    // Verify /settings lives inside the brand-logo overflow popover menu
    const brandMenuButton = page.locator('button[data-mobile-menu-root]').first();
    await brandMenuButton.click();
    const overflowSettings = page.locator('[role="menu"] a[href="/settings"]');
    await expect(overflowSettings).toBeVisible();
    await page.keyboard.press('Escape');

    // Narrow 320px viewport zero horizontal overflow
    await page.setViewportSize({ width: 320, height: 740 });
    await page.waitForTimeout(150);
    await assertNoHorizontalOverflow(page);

    // English (en) locale smoke check
    await page.evaluate(() => {
      localStorage.setItem('bookstack_locale_v1', 'en');
    });
    await page.reload();
    await expect(page.locator('#explore-page-title')).toHaveText('Explore');
    await assertNoHorizontalOverflow(page);
  });
});
