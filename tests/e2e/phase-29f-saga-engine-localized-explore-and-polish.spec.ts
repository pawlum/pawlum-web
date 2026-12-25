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
      id: 'seed-hg-1',
      title: 'Los juegos del hambre',
      author: 'Suzanne Collins',
      status: 'completed',
      format: 'physical',
      rating: 5,
      totalPages: 374,
      currentPage: 374,
      genre: ['Fantasía', 'Ciencia ficción'],
      series: {
        id: 'los-juegos-del-hambre',
        name: 'Los juegos del hambre',
        volumeNumber: 1,
      },
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-10T10:00:00.000Z',
    },
    {
      id: 'seed-hg-2',
      title: 'En llamas',
      author: 'Suzanne Collins',
      status: 'completed',
      format: 'physical',
      rating: 5,
      totalPages: 391,
      currentPage: 391,
      genre: ['Fantasía', 'Ciencia ficción'],
      series: {
        id: 'los-juegos-del-hambre',
        name: 'Los juegos del hambre',
        volumeNumber: 2,
      },
      createdAt: '2026-01-11T10:00:00.000Z',
      updatedAt: '2026-01-20T10:00:00.000Z',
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

async function installPhase29FMocks(page: Page): Promise<void> {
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
      url.includes('mzstatic.com') ||
      url.includes('upload.wikimedia.org')
    ) {
      await route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG });
      return;
    }

    if (url.includes('query.wikidata.org/sparql')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          results: {
            bindings: [
              {
                series: { value: 'http://www.wikidata.org/entity/Q11535069' },
                seriesLabel: { value: 'Los juegos del hambre' },
                seriesDescription: { value: 'Trilogía distópica escrita por Suzanne Collins.' },
                authorLabel: { value: 'Suzanne Collins' },
                volumeCount: { value: '3' },
                startTime: { value: '2008-09-14T00:00:00Z' },
                hasPartLabel: { value: 'Los juegos del hambre' },
                ordinal: { value: '1' },
                partYear: { value: '2008-01-01T00:00:00Z' },
              },
              {
                series: { value: 'http://www.wikidata.org/entity/Q11535069' },
                seriesLabel: { value: 'Los juegos del hambre' },
                authorLabel: { value: 'Suzanne Collins' },
                volumeCount: { value: '3' },
                hasPartLabel: { value: 'En llamas' },
                ordinal: { value: '2' },
                partYear: { value: '2009-01-01T00:00:00Z' },
              },
              {
                series: { value: 'http://www.wikidata.org/entity/Q11535069' },
                seriesLabel: { value: 'Los juegos del hambre' },
                authorLabel: { value: 'Suzanne Collins' },
                volumeCount: { value: '3' },
                hasPartLabel: { value: 'Sinsajo' },
                ordinal: { value: '3' },
                partYear: { value: '2010-01-01T00:00:00Z' },
              },
            ],
          },
        }),
      });
      return;
    }

    if (url.includes('itunes.apple.com/search')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          resultCount: 2,
          results: [
            {
              trackId: 1001,
              trackName: 'La sombra del viento',
              artistName: 'Carlos Ruiz Zafón',
              primaryGenreName: 'Ficción',
              releaseDate: '2001-04-01T00:00:00Z',
              description: 'Un misterio literario en la Barcelona de posguerra.',
            },
            {
              trackId: 1002,
              trackName: 'Reina Roja',
              artistName: 'Juan Gómez-Jurado',
              primaryGenreName: 'Thriller',
              releaseDate: '2018-11-08T00:00:00Z',
              description: 'Antonia Scott investiga un crimen imposible.',
            },
          ],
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
              key: '/works/OL_ENG_1',
              title: 'English Only Leak Book',
              author_name: ['John Doe'],
              first_publish_year: 2024,
              language: ['eng'],
            },
            {
              key: '/works/OL_SPA_1',
              title: 'Tendencia en Español',
              author_name: ['Laura Gallego'],
              first_publish_year: 2024,
              language: ['spa'],
              isbn: ['9788467500001'],
            },
          ],
        }),
      });
      return;
    }

    if (url.includes('openlibrary.org/search.json')) {
      const parsed = new URL(url);
      const q = (parsed.searchParams.get('q') ?? '').toLowerCase();

      if (q.includes('author:') || parsed.searchParams.has('author')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            docs: [
              {
                key: '/works/OL_AUTHOR_SPA',
                title: 'Balada de pájaros cantores y serpientes',
                author_name: ['Suzanne Collins'],
                first_publish_year: 2020,
                language: ['spa'],
                isbn: ['9788427220287'],
                subject: ['Fantasy', 'Dystopia'],
                series: ['Los juegos del hambre #0', 'Misterio'],
              },
              {
                key: '/works/OL_AUTHOR_ENG',
                title: 'Untranslated English Leak',
                author_name: ['Suzanne Collins'],
                first_publish_year: 2025,
                language: ['eng'],
                isbn: ['9781546171461'],
                subject: ['Fantasy'],
              },
            ],
          }),
        });
        return;
      }

      if (
        q.includes('fantasy') ||
        q.includes('fantas') ||
        q.includes('science') ||
        q.includes('ciencia')
      ) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            docs: [
              {
                key: '/works/OL_GENRE_SPA',
                title: 'Crónica del viento estelar',
                author_name: ['Laura Gallego'],
                first_publish_year: 2021,
                language: ['spa'],
                isbn: ['9788467599991'],
                subject: ['Fantasy'],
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
          docs: [
            {
              key: '/works/OL_DISC_SPA',
              title: 'Descubrimiento en Español',
              author_name: ['Irene Vallejo'],
              first_publish_year: 2022,
              language: ['spa'],
              isbn: ['9788417424808'],
              subject: ['History', 'Essays'],
            },
            {
              key: '/works/OL_DISC_ENG',
              title: 'English Discovery Should Be Filtered',
              author_name: ['Jane Smith'],
              first_publish_year: 2023,
              language: ['eng'],
              subject: ['History'],
            },
          ],
        }),
      });
      return;
    }

    if (url.includes('googleapis.com/books/v1/volumes')) {
      const parsed = new URL(url);
      const q = (parsed.searchParams.get('q') ?? '').toLowerCase();
      if (
        q.includes('fantasy') ||
        q.includes('fantas') ||
        q.includes('science') ||
        q.includes('ciencia')
      ) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                id: 'gb-genre-spa-1',
                volumeInfo: {
                  title: 'Memorias de Idhún',
                  authors: ['Laura Gallego'],
                  publishedDate: '2004',
                  language: 'es',
                  categories: ['Fantasy'],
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
              id: 'gb-spa-1',
              volumeInfo: {
                title: 'El infinito en un junco',
                authors: ['Irene Vallejo'],
                publishedDate: '2019',
                language: 'es',
                categories: ['History'],
              },
            },
          ],
        }),
      });
      return;
    }

    await route.abort();
  });
}

test.describe('Phase 29F: Saga Engine v2, Localized Explore, Export Rebrand & Shell Cleanup', () => {
  test('recommended sagas exclude generic noise and /series lookup resolves EntitySearch volumes', async ({
    page,
  }) => {
    await installPhase29FMocks(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/explore');
    await seedLibraryBooks(page, makeSeedBooks());
    await page.reload();

    const sagasSection = page.getByTestId('explore-sagas-section');
    await expect(sagasSection).toBeVisible();
    await expect(sagasSection).not.toContainText(/^Misterio$/i);
    await expect(sagasSection).not.toContainText(/^Thriller$/i);

    await page.goto('/series');
    await page.getByRole('heading', { name: 'Los juegos del hambre' }).first().click();
    await page.getByTestId('saga-lookup-btn').click();

    const lookupPanel = page.getByTestId('saga-lookup-panel');
    await expect(lookupPanel).toBeVisible();
    const candidate = page.getByTestId('saga-lookup-candidate').first();
    await expect(candidate).toBeVisible();
    await expect(candidate).toContainText('Los juegos del hambre');
    await expect(candidate).toContainText('Suzanne Collins');

    await candidate.getByTestId('saga-lookup-apply-btn').click();
    await expect(page.getByTestId('saga-lookup-applied-feedback')).toBeVisible();
  });

  test('localized Spanish trending and discover-new section filter out English leaks with zero overflow', async ({
    page,
  }) => {
    await installPhase29FMocks(page);
    await page.goto('/explore');
    await seedLibraryBooks(page, makeSeedBooks());
    await page.reload();

    const trendingSection = page.locator('section[aria-labelledby="explore-trending-title"]');
    await expect(trendingSection).toBeVisible();
    await expect(trendingSection).toContainText('La sombra del viento');
    await expect(trendingSection).not.toContainText('English Only Leak Book');

    const discoverSection = page.getByTestId('explore-discover-new-section');
    await expect(discoverSection).toBeVisible({ timeout: 10000 });
    await expect(discoverSection).not.toContainText('English Discovery Should Be Filtered');

    for (const width of [320, 375, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await assertNoHorizontalOverflow(page);
    }
  });

  test('settings data exports use pawlum-* filenames without bookstack', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings?tab=data');
    await seedLibraryBooks(page, makeSeedBooks());
    await page.reload();

    const zipDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-zip-btn').click();
    const zipDownload = await zipDownloadPromise;
    expect(zipDownload.suggestedFilename()).toMatch(/^pawlum-.*\.zip$/i);
    expect(zipDownload.suggestedFilename().toLowerCase()).not.toContain('bookstack');

    await page.getByTestId('toggle-more-export-options-btn').click();
    const jsonDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-json-btn').click();
    const jsonDownload = await jsonDownloadPromise;
    expect(jsonDownload.suggestedFilename()).toMatch(/^pawlum-.*\.json$/i);
    expect(jsonDownload.suggestedFilename().toLowerCase()).not.toContain('bookstack');

    const csvDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-csv-btn').click();
    const csvDownload = await csvDownloadPromise;
    expect(csvDownload.suggestedFilename()).toMatch(/^pawlum-.*\.csv$/i);
    expect(csvDownload.suggestedFilename().toLowerCase()).not.toContain('bookstack');
  });

  test('shell removes GitHub button on desktop and mobile while /about keeps the repository link', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.locator('aside').getByRole('button', { name: /github/i })).toHaveCount(0);
    await expect(page.locator('aside').getByRole('link', { name: /github/i })).toHaveCount(0);

    await page.setViewportSize({ width: 375, height: 812 });
    const moreBtn = page.locator('app-bottom-nav button').last();
    await moreBtn.click();
    await expect(
      page.locator('app-bottom-nav').getByRole('button', { name: /github/i })
    ).toHaveCount(0);
    await expect(page.locator('app-bottom-nav').getByRole('link', { name: /github/i })).toHaveCount(
      0
    );

    await page.goto('/about');
    await expect(page.locator('a[href*="github.com/pawlum/pawlum-web"]').first()).toBeVisible();
  });
});
