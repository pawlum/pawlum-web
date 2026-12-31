import { expect, Page, Route, test } from '@playwright/test';
import type { Book } from '../../src/app/domain/books/models/book.model';

function createTinyPngBuffer(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
}

const TINY_PNG = createTinyPngBuffer();

const LONG_AUTHOR_BIO =
  'Stephen Edwin King is an American author of horror, supernatural fiction, suspense, crime, science-fiction, and fantasy novels. ' +
  'Described as the King of Horror, his books have sold more than 400 million copies worldwide and have been adapted into numerous feature films, television series, and miniseries. ' +
  'His prolific career spans five decades, with landmark works ranging from Carrie and The Shining to It, Misery, and The Dark Tower series. ' +
  'He has received the Bram Stoker Award, World Fantasy Award, and the National Book Foundation Medal for Distinguished Contribution to American Letters.';

function makeOversizedArray(prefix: string, count: number): string[] {
  return Array.from({ length: count }, (_, idx) => `${prefix}-${idx + 1}`);
}

function makeTrendingWorks(count: number) {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    if (n === 1) {
      // Simulate oversized Stephen King Open Library payload (150+ ISBNs/subjects)
      return {
        key: '/works/OL81613W',
        title: 'It',
        author_name: ['Stephen King'],
        first_publish_year: 1986,
        edition_count: 350,
        language: ['spa', 'eng'],
        isbn: makeOversizedArray('97800000', 180),
        subject: makeOversizedArray('Horror subject', 160),
      };
    }
    return {
      key: `/works/OL${1000 + n}W`,
      title: `Trending Book ${n}`,
      author_name: [`Trending Author ${n}`],
      first_publish_year: 2021 + (n % 4),
      edition_count: 100 - n,
      language: ['spa', 'eng'],
      isbn: [`978000000${String(n).padStart(4, '0')}`],
      subject: ['Fantasy', 'Fiction'],
    };
  });
}

function makeReleaseDocs(count: number) {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    return {
      key: `/works/OL2${String(n).padStart(4, '0')}W`,
      title: `Release Title ${n}`,
      author_name: [`Release Author ${n}`],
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
    id: 'king-owned-1',
    title: 'El Resplandor',
    author: 'Stephen King',
    isbn: '9788497593847',
    status: 'completed',
    format: 'physical',
    rating: 5,
    totalPages: 688,
    currentPage: 688,
    publicationYear: 1977,
    genre: ['Terror', 'Fantasy'],
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-02-10T10:00:00.000Z',
  },
  {
    id: 'sanderson-owned-1',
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
    createdAt: '2026-02-10T10:00:00.000Z',
    updatedAt: '2026-03-10T10:00:00.000Z',
  },
];

async function installMocks(page: Page): Promise<void> {
  const trendingPayload = { works: makeTrendingWorks(14) };
  const releaseDocs = makeReleaseDocs(10);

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

    if (url.includes('openlibrary.org/trending/')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(trendingPayload),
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
              key: 'OL2162284A',
              name: 'Stephen King',
              birth_date: '21 September 1947',
              top_work: 'It',
              work_count: 250,
              top_subjects: ['Horror', 'Thriller', 'Fantasy'],
            },
          ],
        }),
      });
      return;
    }

    if (url.includes('openlibrary.org/authors/OL2162284A/works.json')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          entries: [
            {
              key: '/works/OL81613W',
              title: 'It',
              first_publish_date: '1986',
              covers: [8231856],
              subjects: makeOversizedArray('Horror', 150),
            },
            {
              key: '/works/OL81614W',
              title: 'Carrie',
              first_publish_date: '1974',
              covers: [8231857],
              subjects: ['Horror'],
            },
          ],
        }),
      });
      return;
    }

    if (url.includes('openlibrary.org/authors/OL2162284A.json')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          key: '/authors/OL2162284A',
          name: 'Stephen King',
          birth_date: '21 September 1947',
          bio: { type: '/type/text', value: LONG_AUTHOR_BIO },
          photos: [123456],
        }),
      });
      return;
    }

    if (url.includes('wikipedia.org/api/rest_v1/page/summary/')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          title: 'Stephen King',
          extract: LONG_AUTHOR_BIO,
          description: 'American author',
          thumbnail: {
            source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/stephen-king.png',
          },
        }),
      });
      return;
    }

    if (url.includes('openlibrary.org/works/')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          description: 'A deterministic synopsis loaded from mocked Open Library works endpoint.',
        }),
      });
      return;
    }

    if (url.includes('openlibrary.org/search.json')) {
      const parsed = new URL(url);
      const authorParam = parsed.searchParams.get('author');
      if (authorParam) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            docs: [
              {
                key: '/works/OL81613W',
                title: 'It',
                author_name: [authorParam],
                first_publish_year: 1986,
                isbn: makeOversizedArray('97800001', 160),
                number_of_pages_median: 1138,
                subject: makeOversizedArray('Horror', 120),
              },
              {
                key: '/works/OL81614W',
                title: 'Carrie',
                author_name: [authorParam],
                first_publish_year: 1974,
                isbn: ['9780385086950'],
                number_of_pages_median: 199,
                subject: ['Horror'],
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
              key: '/works/OL81613W',
              title: 'It',
              author_name: ['Stephen King'],
              first_publish_year: 1986,
              language: ['spa'],
              isbn: makeOversizedArray('97800001', 160),
              number_of_pages_median: 1138,
              subject: makeOversizedArray('Horror', 120),
              cover_i: 8231856,
            },
            ...releaseDocs,
          ],
        }),
      });
      return;
    }

    if (url.includes('googleapis.com/books/v1/volumes')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: releaseDocs.slice(0, 4).map((doc, idx) => ({
            id: `gb-item-${idx + 1}`,
            volumeInfo: {
              title: doc.title,
              authors: doc.author_name,
              publishedDate: '2025',
              pageCount: doc.number_of_pages_median,
              categories: ['Fantasy'],
              industryIdentifiers: [{ type: 'ISBN_13', identifier: doc.isbn[0] }],
            },
          })),
        }),
      });
      return;
    }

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
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe('Phase 29C: Explore Resilience, Author Profiles, Layout Polish & Multi-Viewport E2E', () => {
  test.beforeEach(async ({ page }) => {
    await installMocks(page);
    await page.goto('/books');
    await seedLibraryBooks(page, SEED_BOOKS);
  });

  test('renders oversized Stephen King payload in AuthorDetailModal with bio toggle, metadata & bibliography', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/explore');

    // Trending card #1 uses an oversized Stephen King payload (180 ISBNs, 160 subjects)
    const itCard = page.locator('app-explore-book-card', { hasText: 'Stephen King' }).first();
    await expect(itCard).toBeVisible();

    const authorBtn = itCard.getByRole('button', { name: /Stephen King/i });
    await authorBtn.click();

    const dialog = page.locator('[role="dialog"][aria-labelledby="author-detail-modal-title"]');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Stephen King' })).toBeVisible();
    await expect(dialog.getByText(/1947/)).toBeVisible();

    const bioToggle = dialog.getByTestId('author-bio-toggle-btn');
    await expect(bioToggle).toBeVisible();
    await expect(bioToggle).toHaveAttribute('aria-expanded', 'false');
    await bioToggle.click();
    await expect(bioToggle).toHaveAttribute('aria-expanded', 'true');

    await expect(dialog.getByText('El Resplandor')).toBeVisible();
    await dialog.getByTestId('author-detail-close-btn').click();
    await expect(dialog).toBeHidden();
  });

  test('opens AuthorDetailModal from BookDetailModal in /books', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');

    await page.getByText('El Resplandor').first().click();
    const detailAuthorBtn = page.locator('[data-testid^="detail-author-btn-"]:visible').first();
    await expect(detailAuthorBtn).toBeVisible();
    await detailAuthorBtn.click();

    const authorDialog = page.locator(
      '[role="dialog"][aria-labelledby="author-detail-modal-title"]'
    );
    await expect(authorDialog).toBeVisible();
    await expect(authorDialog.getByRole('heading', { name: 'Stephen King' })).toBeVisible();
    await authorDialog.getByTestId('author-detail-close-btn').click();
    await expect(authorDialog).toBeHidden();
  });

  test('uses 5-book desktop preview grids + Ver todos expansion and mobile .no-scrollbar carousel', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/explore');

    const newReleasesToggle = page.getByTestId('explore-new-releases-toggle');
    await expect(newReleasesToggle).toBeVisible();
    await expect(newReleasesToggle).toHaveAttribute('aria-expanded', 'false');

    const newReleasesSection = page.locator(
      'section[aria-labelledby="explore-new-releases-title"]'
    );
    const visibleCollapsedCount = await newReleasesSection
      .locator('app-explore-book-card:visible')
      .count();
    expect(visibleCollapsedCount).toBe(5);
    await assertNoHorizontalOverflow(page);

    await newReleasesToggle.click();
    await expect(newReleasesToggle).toHaveAttribute('aria-expanded', 'true');
    const visibleExpandedCount = await newReleasesSection
      .locator('app-explore-book-card:visible')
      .count();
    expect(visibleExpandedCount).toBeGreaterThan(5);

    // Mobile 375px carousel
    await page.setViewportSize({ width: 375, height: 812 });
    await newReleasesToggle.click();
    await expect(newReleasesToggle).toHaveAttribute('aria-expanded', 'false');
    const carouselContainer = newReleasesSection.locator('.no-scrollbar').first();
    await expect(carouselContainer).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test('deep-links /explore Settings gear to /settings?tab=catalog&section=explore and scrolls anchor into view', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/explore');

    const gearLink = page.locator('a[href*="/settings"][href*="section=explore"]').first();
    await expect(gearLink).toBeVisible();
    await gearLink.click();

    await expect(page).toHaveURL(/\/settings\?tab=catalog&section=explore/);
    const anchor = page.locator('#settings-explore-discovery');
    await expect(anchor).toBeVisible();
    await expect(anchor).toBeInViewport();
  });

  test('renders symmetric >=44px quick-add buttons in ExploreBookPreviewModal', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/explore');

    const card = page.locator('app-explore-book-card', { hasText: 'Release Title 1' }).first();
    await expect(card).toBeVisible();
    await card.locator('button').first().click();

    const previewDialog = page.locator('[role="dialog"][aria-labelledby="explore-preview-title"]');
    await expect(previewDialog).toBeVisible();

    const quickAddButtons = previewDialog.locator(
      '[data-testid^="explore-quick-add-"]:not([data-testid="explore-quick-add-primary-btn"])'
    );
    const count = await quickAddButtons.count();
    expect(count).toBe(4);

    const boxes = await Promise.all(
      Array.from({ length: count }, (_, idx) => quickAddButtons.nth(idx).boundingBox())
    );
    for (const box of boxes) {
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    const widths = boxes.map((b) => b!.width);
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(2);
  });

  test('keeps CoverPicker remove button below thumbnail with zero overflow at 320px and 1280px', async ({
    page,
  }) => {
    for (const viewport of [
      { width: 320, height: 740 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/books');

      const addBookBtn = page
        .getByRole('button', { name: /añadir libro|crear nuevo libro/i })
        .first();
      await addBookBtn.click();

      const dialog = page.getByTestId('create-modal-panel');
      await expect(dialog).toBeVisible();

      const coverUrlInput = dialog.locator('input[type="url"]').first();
      await coverUrlInput.fill('https://covers.openlibrary.org/b/id/8231856-M.jpg');

      const coverImg = dialog.locator('app-cover-picker img').first();
      await expect(coverImg).toBeVisible();

      const removeBtn = dialog
        .locator('app-cover-picker button', { hasText: /eliminar|remove/i })
        .first();
      await expect(removeBtn).toBeVisible();

      await expect
        .poll(async () => (await removeBtn.boundingBox())?.height ?? 0)
        .toBeGreaterThanOrEqual(44);
      await expect(async () => {
        const bounds = await dialog.locator('app-cover-picker').evaluate((picker) => {
          const image = picker.querySelector('img')!.getBoundingClientRect();
          const button = Array.from(picker.querySelectorAll('button'))
            .find((element) => /eliminar|remove/i.test(element.textContent ?? ''))!
            .getBoundingClientRect();
          return { imageBottom: image.bottom, buttonTop: button.top, buttonRight: button.right };
        });
        expect(bounds.buttonTop).toBeGreaterThanOrEqual(bounds.imageBottom - 1);
        expect(bounds.buttonRight).toBeLessThanOrEqual(viewport.width + 1);
      }).toPass();
      await assertNoHorizontalOverflow(page);
    }
  });

  test('maintains zero horizontal overflow on /explore at 320px, 375px, and 1280px', async ({
    page,
  }) => {
    await page.goto('/explore');
    for (const viewport of [
      { width: 320, height: 740 },
      { width: 375, height: 812 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      await expect(page.locator('#explore-page-title')).toBeVisible();
      await assertNoHorizontalOverflow(page);
    }
  });
});
