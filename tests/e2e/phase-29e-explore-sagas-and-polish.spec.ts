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
  return [
    {
      id: 'seed-mistborn-1',
      title: 'El Imperio Final',
      author: 'Brandon Sanderson',
      status: 'completed',
      format: 'physical',
      rating: 5,
      totalPages: 688,
      currentPage: 688,
      genre: ['Fantasía'],
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-10T10:00:00.000Z',
    },
  ];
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
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

function buildWikidataSagaBindings(sagaName: string) {
  return {
    results: {
      bindings: [
        {
          series: { value: 'http://www.wikidata.org/entity/Q100001' },
          seriesLabel: { value: sagaName },
          seriesDescription: { value: 'Trilogía épica de alomancia y fantasía.' },
          authorLabel: { value: 'Brandon Sanderson' },
          volumeCount: { value: '3' },
          startTime: { value: '2006-07-17T00:00:00Z' },
          hasPartLabel: { value: 'El Imperio Final' },
          ordinal: { value: '1' },
          partYear: { value: '2006-01-01T00:00:00Z' },
        },
        {
          series: { value: 'http://www.wikidata.org/entity/Q100001' },
          seriesLabel: { value: sagaName },
          authorLabel: { value: 'Brandon Sanderson' },
          volumeCount: { value: '3' },
          hasPartLabel: { value: 'El Pozo de la Ascensión' },
          ordinal: { value: '2' },
          partYear: { value: '2007-01-01T00:00:00Z' },
        },
        {
          series: { value: 'http://www.wikidata.org/entity/Q100001' },
          seriesLabel: { value: sagaName },
          authorLabel: { value: 'Brandon Sanderson' },
          volumeCount: { value: '3' },
          hasPartLabel: { value: 'El Héroe de las Eras' },
          ordinal: { value: '3' },
          partYear: { value: '2008-01-01T00:00:00Z' },
        },
      ],
    },
  };
}

interface MockOptions {
  trendingDelayByQuery?: Record<string, number>;
  trendingTitleByQuery?: Record<string, string>;
}

async function installPhase29EMocks(page: Page, options: MockOptions = {}): Promise<void> {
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
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          title: 'Brandon Sanderson',
          extract: 'Autor estadounidense de fantasía épica.',
          thumbnail: {
            source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/sanderson.png',
          },
        }),
      });
      return;
    }

    if (url.includes('query.wikidata.org/sparql')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(buildWikidataSagaBindings('Nacidos de la Bruma')),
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
              key: '/works/OL1001W',
              title: 'Tendencia Inicial',
              author_name: ['Frank Herbert'],
              first_publish_year: 1965,
              edition_count: 200,
              language: ['spa'],
              isbn: ['9788497596824'],
              subject: ['Science Fiction'],
            },
          ],
        }),
      });
      return;
    }

    if (url.includes('openlibrary.org/search/authors.json')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          docs: [
            {
              key: 'OL1394865A',
              name: 'Brandon Sanderson',
              birth_date: '19 December 1975',
              top_work: 'The Way of Kings',
              work_count: 42,
              top_subjects: ['Fantasy', 'Epic Fantasy'],
            },
          ],
        }),
      });
      return;
    }

    if (url.includes('openlibrary.org/authors/OL1394865A.json')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          key: '/authors/OL1394865A',
          name: 'Brandon Sanderson',
          birth_date: '1975-12-19',
          bio: 'Autor estadounidense de fantasía épica.',
        }),
      });
      return;
    }

    if (url.includes('openlibrary.org/search.json')) {
      const parsed = new URL(url);
      const q = (parsed.searchParams.get('q') ?? '').toLowerCase();

      if (q.includes('author:')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            docs: [
              {
                key: '/works/OL2001W',
                title: 'El Camino de los Reyes',
                author_name: ['Brandon Sanderson'],
                first_publish_year: 2010,
                language: ['spa'],
                isbn: ['9788466657662'],
                number_of_pages_median: 1200,
                subject: ['Fantasy'],
                series: ['El Archivo de las Tormentas'],
              },
              {
                key: '/works/OL2002W',
                title: 'Palabras Radiantes',
                author_name: ['Brandon Sanderson'],
                first_publish_year: 2014,
                language: ['spa'],
                isbn: ['9788466657679'],
                number_of_pages_median: 1248,
                subject: ['Fantasy'],
                series: ['El Archivo de las Tormentas'],
              },
              {
                key: '/works/OL2003W',
                title: 'Juramentada',
                author_name: ['Brandon Sanderson'],
                first_publish_year: 2017,
                language: ['spa'],
                isbn: ['9788417347000'],
                number_of_pages_median: 1408,
                subject: ['Fantasy'],
              },
              {
                key: '/works/OL2004W',
                title: 'El Ritmo de la Guerra',
                author_name: ['Brandon Sanderson'],
                first_publish_year: 2020,
                language: ['spa'],
                isbn: ['9788417347932'],
                number_of_pages_median: 1408,
                subject: ['Fantasy'],
              },
              {
                key: '/works/OL2005W',
                title: 'Wind and Truth',
                author_name: ['Brandon Sanderson'],
                first_publish_year: 2024,
                language: ['eng'],
                isbn: ['9781250319180'],
                number_of_pages_median: 1344,
                subject: ['Fantasy'],
              },
            ],
          }),
        });
        return;
      }

      const delayKey = Object.keys(options.trendingDelayByQuery ?? {}).find((k) =>
        q.includes(k.toLowerCase())
      );
      if (delayKey && options.trendingDelayByQuery) {
        await new Promise((r) => setTimeout(r, options.trendingDelayByQuery![delayKey]));
      }

      const titleKey = Object.keys(options.trendingTitleByQuery ?? {}).find((k) =>
        q.includes(k.toLowerCase())
      );
      const docTitle = titleKey ? options.trendingTitleByQuery![titleKey] : 'Tendencia Inicial';

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          docs: [
            {
              key: `/works/OL-${encodeURIComponent(docTitle)}`,
              title: docTitle,
              author_name: ['Brandon Sanderson'],
              first_publish_year: 2023,
              language: ['spa'],
              isbn: ['9788417347999'],
              number_of_pages_median: 420,
              subject: ['Fantasy'],
            },
          ],
        }),
      });
      return;
    }

    if (url.includes('googleapis.com/books/v1/volumes')) {
      const parsed = new URL(url);
      const q = (parsed.searchParams.get('q') ?? '').toLowerCase();
      const delayKey = Object.keys(options.trendingDelayByQuery ?? {}).find((k) =>
        q.includes(k.toLowerCase())
      );
      if (delayKey && options.trendingDelayByQuery) {
        await new Promise((r) => setTimeout(r, options.trendingDelayByQuery![delayKey]));
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [] }),
      });
      return;
    }

    await route.abort();
  });
}

test.describe('Phase 29E: Instant Loading UX, Author Language Separation & Explore Sagas Bulk Import', () => {
  test('switching trending genre hides stale cards, displays loading state, and drops superseded responses', async ({
    page,
  }) => {
    await installPhase29EMocks(page, {
      trendingDelayByQuery: {
        fantas: 900,
        science: 150,
      },
      trendingTitleByQuery: {
        fantas: 'Resultado Fantasía Obsoleto',
        science: 'Resultado Sci-Fi Actual',
      },
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/explore');

    const trendingSection = page.locator('section[aria-labelledby="explore-trending-title"]');
    await expect(trendingSection.getByText('Tendencia Inicial').first()).toBeVisible();

    const fantasyBtn = trendingSection.getByRole('button', { name: /Fantasía|Fantasy/i });
    const scifiBtn = trendingSection.getByRole('button', {
      name: /Ciencia ficción|Science fiction/i,
    });

    await fantasyBtn.click();
    await expect(page.getByTestId('explore-trending-loading')).toBeVisible();
    await expect(trendingSection.getByText('Tendencia Inicial')).toHaveCount(0);

    await scifiBtn.click();
    await expect(trendingSection.getByText('Resultado Sci-Fi Actual').first()).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(trendingSection.getByText('Resultado Fantasía Obsoleto')).toHaveCount(0);
  });

  test('author modal separates preferred-language editions from original editions and supports toggle', async ({
    page,
  }) => {
    await installPhase29EMocks(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/explore');
    await seedLibraryBooks(page, makeSeedBooks());
    await page.reload();

    const authorChip = page.getByRole('button', { name: /Brandon Sanderson/i }).first();
    await expect(authorChip).toBeVisible();
    await authorChip.click();

    await expect(page.getByTestId('author-preferred-editions')).toBeVisible();
    await expect(page.getByTestId('author-preferred-editions')).toContainText(
      'El Camino de los Reyes'
    );

    const originalSection = page.getByTestId('author-original-editions');
    await expect(originalSection).toBeVisible();

    const toggle = page.getByTestId('author-original-editions-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');

    const originalGrid = page.getByTestId('author-original-editions-grid');
    await expect(originalGrid).toContainText('Wind and Truth');
    await expect(originalGrid.getByTestId('explore-book-card-lang-badge').first()).toBeVisible();
  });

  test('sagas search mode and bulk import modal persist saga metadata and pending volumes into /series and /books', async ({
    page,
  }) => {
    await installPhase29EMocks(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/explore');
    await seedLibraryBooks(page, makeSeedBooks());
    await page.reload();

    const sagasSection = page.getByTestId('explore-sagas-section');
    await expect(sagasSection).toBeVisible();

    const searchForm = page.locator('form[role="search"]');
    const sagasModeBtn = searchForm.getByRole('button', { name: /^Sagas$/i });
    await sagasModeBtn.click();
    await expect(sagasModeBtn).toHaveAttribute('aria-pressed', 'true');

    const searchInput = page.locator('#explore-search-input');
    await searchInput.fill('Nacidos de la Bruma');
    await searchInput.press('Enter');

    const searchSagas = page.getByTestId('explore-search-sagas');
    await expect(searchSagas).toBeVisible();
    const sagaCard = searchSagas.getByTestId('explore-saga-card').first();
    await expect(sagaCard).toBeVisible();
    await sagaCard.click();

    const modal = page.getByTestId('explore-saga-preview-modal');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('El Imperio Final');
    await expect(modal).toContainText('El Pozo de la Ascensión');
    await expect(modal).toContainText('El Héroe de las Eras');

    const importBtn = page.getByTestId('explore-saga-import-btn');
    await expect(importBtn).toBeEnabled();
    await importBtn.click();

    await expect(modal).toBeHidden();

    await page.goto('/series');
    await expect(page.getByText('Nacidos de la Bruma').first()).toBeVisible();

    await page.goto('/books');
    await expect(page.getByText('El Pozo de la Ascensión').first()).toBeVisible();
    await expect(page.getByText('El Héroe de las Eras').first()).toBeVisible();
  });

  test('zero horizontal overflow across 320px, 375px, 1280px, and 1920px on /explore, AuthorDetailModal, and ExploreSagaPreviewModal', async ({
    page,
  }) => {
    await installPhase29EMocks(page);
    await page.goto('/explore');
    await seedLibraryBooks(page, makeSeedBooks());
    await page.reload();

    for (const width of [320, 375, 1280, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(page.getByTestId('explore-sagas-section')).toBeVisible();
      await assertNoHorizontalOverflow(page);

      const authorChip = page.getByRole('button', { name: /Brandon Sanderson/i }).first();
      await authorChip.click();
      await expect(page.getByTestId('author-sagas-section')).toBeVisible();
      await assertNoHorizontalOverflow(page);

      const authorSagaCard = page
        .getByTestId('author-sagas-section')
        .getByTestId('explore-saga-card')
        .first();
      await authorSagaCard.click();
      const sagaModal = page.getByTestId('explore-saga-preview-modal');
      await expect(sagaModal).toBeVisible();
      await assertNoHorizontalOverflow(page);

      await page.getByTestId('explore-saga-modal-close').click();
      await expect(sagaModal).toBeHidden();
      await page.getByTestId('author-detail-close-btn').click();
      await expect(page.getByTestId('author-detail-close-btn')).toBeHidden();
    }
  });
});
