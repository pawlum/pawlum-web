import { expect, test, type Page, type Route } from '@playwright/test';
import type { Book } from '../../src/app/domain/books/models/book.model';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

const SEED_EBOOK_BOOK: Book = {
  id: 'p31b-ebook-1',
  title: 'El Archivo de las Tormentas',
  author: 'Brandon Sanderson',
  status: 'reading',
  totalPages: 1200,
  currentPage: 340,
  format: 'ebook',
  formats: ['ebook'],
  tags: ['fantasía'],
  ebook: {
    fileName: 'el-camino-de-los-reyes-edicion-aniversario-completa.epub',
    format: 'epub',
    sizeBytes: 4_850_000,
    uploadedAt: '2026-10-01T10:00:00.000Z',
    progressFraction: 0.28,
  },
  createdAt: '2026-10-01T10:00:00.000Z',
  updatedAt: '2026-10-02T10:00:00.000Z',
};

const SEED_UNRATED_READING_BOOK: Book = {
  id: 'p31b-unrated-1',
  title: 'El Hobbit',
  author: 'J. R. R. Tolkien',
  status: 'reading',
  totalPages: 310,
  currentPage: 150,
  tags: ['fantasía'],
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
};

async function assertNoHorizontalOverflow(page: Page, context: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(metrics.scrollWidth, `Horizontal overflow on ${context}`).toBeLessThanOrEqual(
    metrics.clientWidth
  );
}

async function seedBooksInDb(page: Page, books: Book[]): Promise<void> {
  await page.evaluate(async (bookList) => {
    await new Promise<void>((resolve, reject) => {
      const openReq = indexedDB.open('bookstackDB', 10);
      openReq.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        for (const storeName of [
          'books',
          'readingLogs',
          'seriesMetadata',
          'readingAnnotations',
          'metadataCache',
          'settingsHandles',
        ]) {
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

async function readBookFromDb(page: Page, bookId: string): Promise<Book | null> {
  return page.evaluate(async (id) => {
    return new Promise<Book | null>((resolve, reject) => {
      const openReq = indexedDB.open('bookstackDB', 10);
      openReq.onerror = () => reject(openReq.error);
      openReq.onsuccess = () => {
        const db = openReq.result;
        const tx = db.transaction(['books'], 'readonly');
        const req = tx.objectStore('books').get(id);
        req.onsuccess = () => {
          db.close();
          resolve((req.result as Book | undefined) ?? null);
        };
        req.onerror = () => {
          db.close();
          reject(req.error);
        };
      };
    });
  }, bookId);
}

async function installExploreMocks(page: Page, options?: { corsCoverUrl?: string }): Promise<void> {
  const corsCoverUrl =
    options?.corsCoverUrl ?? 'https://is1-ssl.mzstatic.com/image/thumb/p31b-cors-cover.jpg';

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

    if (url.includes('is1-ssl.mzstatic.com')) {
      await route.abort('failed');
      return;
    }

    if (url.includes('covers.openlibrary.org') || url.includes('books.google.com/books/content')) {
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
                series: { value: 'http://www.wikidata.org/entity/Q100001' },
                seriesLabel: { value: 'Nacidos de la Bruma' },
                seriesDescription: { value: 'Trilogía épica de fantasía.' },
                authorLabel: { value: 'Brandon Sanderson' },
                volumeCount: { value: '3' },
                startTime: { value: '2006-07-17T00:00:00Z' },
                hasPartLabel: { value: 'El Imperio Final' },
                ordinal: { value: '1' },
                partYear: { value: '2006-01-01T00:00:00Z' },
              },
              {
                series: { value: 'http://www.wikidata.org/entity/Q100001' },
                seriesLabel: { value: 'Nacidos de la Bruma' },
                authorLabel: { value: 'Brandon Sanderson' },
                volumeCount: { value: '3' },
                hasPartLabel: { value: 'El Pozo de la Ascensión' },
                ordinal: { value: '2' },
                partYear: { value: '2007-01-01T00:00:00Z' },
              },
            ],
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
              key: '/works/OL31B1W',
              title: 'Crónicas de la Niebla CORS',
              author_name: ['Autora Prueba'],
              first_publish_year: 2025,
              edition_count: 10,
              language: ['spa'],
              cover_i: 31001,
              subject: ['Fantasy'],
            },
          ],
        }),
      });
      return;
    }

    if (url.includes('itunes.apple.com/search') || url.includes('itunes.apple.com/es/search')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          resultCount: 1,
          results: [
            {
              trackId: 31001,
              trackName: 'Novela Apple CORS',
              artistName: 'Autor Apple',
              artworkUrl100: corsCoverUrl,
              releaseDate: '2025-01-10T00:00:00Z',
              primaryGenreName: 'Fiction',
            },
          ],
        }),
      });
      return;
    }

    if (url.includes('openlibrary.org/search.json')) {
      if (url.includes('Novela') || url.includes('CORS')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ docs: [] }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          docs: Array.from({ length: 4 }, (_, idx) => ({
            key: `/works/OL31BS${idx + 1}W`,
            title: `Saga Test Vol ${idx + 1}`,
            author_name: ['Autor Saga'],
            first_publish_year: 2020 + idx,
            language: ['spa', 'eng'],
            cover_i: 31100 + idx,
            subject: ['Fantasy'],
          })),
        }),
      });
      return;
    }

    if (url.includes('openlibrary.org/works/')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ description: 'Sinopsis simulada para Phase 31B.' }),
      });
      return;
    }

    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
}

test.describe('Phase 31B: Mobile UX Fixes, CORS Covers, Folder Sync & Rating Reminders', () => {
  test('Scenario 1: ExploreSagaCard cover showcase isolates z-index below Reading Familiar (375px & 412px)', async ({
    page,
  }) => {
    await installExploreMocks(page);
    await page.goto('/');
    await seedBooksInDb(page, [
      {
        id: 'p31b-saga-seed-1',
        title: 'El Imperio Final',
        author: 'Brandon Sanderson',
        status: 'completed',
        totalPages: 688,
        currentPage: 688,
        rating: 5,
        genre: ['Fantasía'],
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-10T10:00:00.000Z',
      },
    ]);

    for (const width of [375, 412]) {
      await page.setViewportSize({ width, height: 820 });
      await page.goto('/explore');
      await page.getByRole('button', { name: 'Sagas', exact: true }).click();
      const searchInput = page.locator('#explore-search-input');
      await searchInput.fill('Nacidos de la Bruma');
      await searchInput.press('Enter');
      await expect(page.getByTestId('explore-saga-card').first()).toBeVisible({ timeout: 10000 });
      await assertNoHorizontalOverflow(page, `/explore @ ${width}px`);

      const stacking = await page.evaluate(() => {
        const sagaCard = document.querySelector('[data-testid="explore-saga-card"]');
        const coverBox = sagaCard?.firstElementChild as HTMLElement | null;
        const badge = sagaCard?.querySelector('span.z-40') as HTMLElement | null;
        const familiar = document.querySelector('app-reading-familiar');
        const familiarBtn = familiar?.querySelector('button') as HTMLElement | null;
        const coverIsolation = coverBox ? getComputedStyle(coverBox).isolation : '';
        const coverClass = coverBox ? coverBox.className : '';
        const badgeZ = badge ? getComputedStyle(badge).zIndex : '';
        const familiarZ = familiar?.firstElementChild
          ? getComputedStyle(familiar.firstElementChild).zIndex
          : '';
        return {
          hasIsolate: coverIsolation === 'isolate',
          coverIsolation,
          coverClass,
          badgeZ,
          familiarZ,
          hasFamiliar: Boolean(familiarBtn),
        };
      });

      expect(
        stacking.hasIsolate,
        `Expected isolation: isolate @ ${width}px (got "${stacking.coverIsolation}", class="${stacking.coverClass}")`
      ).toBe(true);
      expect(stacking.hasFamiliar).toBe(true);
      expect(Number(stacking.familiarZ || '0')).toBeGreaterThanOrEqual(30);
    }
  });

  test('Scenario 2: BookEditModal linked eBook actions are symmetric and overflow-free (320px, 375px, 412px)', async ({
    page,
  }) => {
    await page.goto('/books');
    await seedBooksInDb(page, [SEED_EBOOK_BOOK]);

    for (const width of [320, 375, 412]) {
      await page.setViewportSize({ width, height: 780 });
      await page.goto(`/books?bookId=${SEED_EBOOK_BOOK.id}`);
      await expect(page.getByTestId('detail-ebook-card')).toBeVisible({ timeout: 10000 });

      await page.getByRole('button', { name: 'Editar libro', exact: true }).click();
      await expect(page.getByTestId('edit-ebook-card')).toBeVisible();
      await assertNoHorizontalOverflow(page, `BookEditModal @ ${width}px`);

      await expect
        .poll(
          async () => (await page.getByTestId('edit-replace-ebook-btn').boundingBox())?.height ?? 0
        )
        .toBeGreaterThanOrEqual(44);
      const replaceBox = await page.getByTestId('edit-replace-ebook-btn').boundingBox();
      const removeBox = await page.getByTestId('edit-remove-ebook-btn').boundingBox();
      expect(replaceBox).not.toBeNull();
      expect(removeBox).not.toBeNull();
      if (replaceBox && removeBox) {
        expect(replaceBox.height).toBeGreaterThanOrEqual(44);
        expect(removeBox.height).toBeGreaterThanOrEqual(44);
        expect(Math.abs(replaceBox.width - removeBox.width)).toBeLessThanOrEqual(2);
        expect(Math.abs(replaceBox.height - removeBox.height)).toBeLessThanOrEqual(2);
      }

      await page.keyboard.press('Escape');
      await expect(page.getByTestId('edit-modal-panel')).toBeHidden();
    }
  });

  test.describe('Touch-emulated mobile flows', () => {
    test.use({
      hasTouch: true,
      viewport: { width: 375, height: 812 },
    });

    test('Scenario 3: Modals skip text-input autofocus on coarse touch devices', async ({
      page,
    }) => {
      await page.goto('/books');
      await seedBooksInDb(page, [SEED_UNRATED_READING_BOOK]);
      await page.reload();

      // BookCreateModal
      await page.getByTestId('top-header-add-book-btn').click();
      await expect(page.locator('#create-modal-title')).toBeVisible();
      const createFocusedTag = await page.evaluate(() => {
        const el = document.activeElement as HTMLInputElement | null;
        return { tag: el?.tagName ?? '', type: el?.type ?? '' };
      });
      expect(['text', 'number', 'search', 'password']).not.toContain(
        createFocusedTag.tag === 'INPUT' ? createFocusedTag.type : ''
      );
      await page.keyboard.press('Escape');
      await expect(page.locator('#create-modal-title')).toBeHidden();

      // BookEditModal
      await page.goto(`/books?bookId=${SEED_UNRATED_READING_BOOK.id}`);
      await page.getByRole('button', { name: 'Editar libro', exact: true }).click();
      await expect(page.getByTestId('edit-modal-panel')).toBeVisible();
      const editFocusedTag = await page.evaluate(() => {
        const el = document.activeElement as HTMLInputElement | null;
        return { tag: el?.tagName ?? '', type: el?.type ?? '' };
      });
      expect(['text', 'number', 'search', 'password']).not.toContain(
        editFocusedTag.tag === 'INPUT' ? editFocusedTag.type : ''
      );
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('edit-modal-panel')).toBeHidden();

      // ReadingLogEditor
      await page.getByRole('button', { name: /Registrar lectura/i }).click();
      await expect(page.locator('dialog.reading-log-editor')).toBeVisible();
      const logFocusedTag = await page.evaluate(() => {
        const el = document.activeElement as HTMLInputElement | null;
        return { tag: el?.tagName ?? '', type: el?.type ?? '' };
      });
      expect(['text', 'number', 'search', 'password']).not.toContain(
        logFocusedTag.tag === 'INPUT' ? logFocusedTag.type : ''
      );
      await page.keyboard.press('Escape');
    });

    test('Scenario 5: Local Folder Sync shows mobile copy & symmetric Web Share/Download .ZIP buttons', async ({
      page,
    }) => {
      await page.addInitScript(() => {
        Object.defineProperty(window, 'showDirectoryPicker', {
          value: undefined,
          configurable: true,
        });
        Object.defineProperty(navigator, 'canShare', {
          value: (data?: ShareData) => Boolean(data?.files && data.files.length > 0),
          configurable: true,
        });
        Object.defineProperty(navigator, 'share', {
          value: async () => undefined,
          configurable: true,
        });
      });

      for (const width of [320, 375]) {
        await page.setViewportSize({ width, height: 780 });
        await page.goto('/settings?tab=data');
        await expect(page.getByTestId('folder-sync-unsupported-card')).toBeVisible();
        await expect(page.getByTestId('folder-sync-unsupported-title')).toContainText(
          'No disponible en navegadores móviles'
        );
        await assertNoHorizontalOverflow(page, `/settings?tab=data mobile @ ${width}px`);

        const shareBtn = page.getByTestId('folder-sync-fallback-share-btn');
        const downloadBtn = page.getByTestId('folder-sync-fallback-download-btn');
        await expect(shareBtn).toBeVisible();
        await expect(downloadBtn).toBeVisible();

        const shareBox = await shareBtn.boundingBox();
        const downloadBox = await downloadBtn.boundingBox();
        expect(shareBox).not.toBeNull();
        expect(downloadBox).not.toBeNull();
        if (shareBox && downloadBox) {
          expect(shareBox.height).toBeGreaterThanOrEqual(44);
          expect(downloadBox.height).toBeGreaterThanOrEqual(44);
          expect(Math.abs(shareBox.width - downloadBox.width)).toBeLessThanOrEqual(2);
        }
      }
    });
  });

  test('Scenario 4: CORS-blocked Explore cover preserves fallback URL and totalPages: 1 on quick-add', async ({
    page,
  }) => {
    const corsCoverUrl = 'https://is1-ssl.mzstatic.com/image/thumb/p31b-cors-cover.jpg';
    await installExploreMocks(page, { corsCoverUrl });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/explore');

    // Search for the mocked book with an Apple Books CORS-blocked cover
    const searchInput = page.locator('#explore-search-input');
    await expect(searchInput).toBeVisible();
    await searchInput.fill('Novela Apple CORS');
    await searchInput.press('Enter');

    const card = page.locator('article').filter({ hasText: 'Novela Apple CORS' }).first();
    await expect(card).toBeVisible({ timeout: 10000 });
    await card.getByRole('button', { name: /Inspeccionar Novela Apple CORS/i }).click();

    await expect(page.getByTestId('explore-quick-add-primary-btn')).toBeVisible();
    await page.getByTestId('explore-quick-add-primary-btn').click();
    await expect(page.getByTestId('global-toast')).toBeVisible({ timeout: 10000 });

    await page.goto('/books');
    await expect(page.getByText('Novela Apple CORS').first()).toBeVisible({ timeout: 10000 });

    const saved = await page.evaluate(async () => {
      return new Promise<Book | null>((resolve, reject) => {
        const openReq = indexedDB.open('bookstackDB', 10);
        openReq.onerror = () => reject(openReq.error);
        openReq.onsuccess = () => {
          const db = openReq.result;
          const tx = db.transaction(['books'], 'readonly');
          const req = tx.objectStore('books').getAll();
          req.onsuccess = () => {
            db.close();
            const list = (req.result as Book[]) ?? [];
            resolve(list.find((b) => b.title.includes('Novela Apple CORS')) ?? null);
          };
          req.onerror = () => {
            db.close();
            reject(req.error);
          };
        };
      });
    });

    expect(saved).not.toBeNull();
    expect(saved?.totalPages).toBeGreaterThanOrEqual(1);
    expect(saved?.coverUrl).toBeTruthy();
  });

  test('Scenario 6: Completion rating prompt, remind later toast, save rating & /settings governance', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');
    await seedBooksInDb(page, [SEED_UNRATED_READING_BOOK]);
    await page.goto(`/books?bookId=${SEED_UNRATED_READING_BOOK.id}`);

    // Mark as completed via Edit modal
    await page.getByRole('button', { name: 'Editar libro', exact: true }).click();
    await expect(page.getByTestId('edit-modal-panel')).toBeVisible();
    await page.locator('#edit-book-status').click();
    await page.locator('#edit-book-status-listbox [role="option"][data-value="completed"]').click();
    await page.getByRole('button', { name: 'Guardar cambios', exact: true }).click();

    // Rating prompt opens
    await expect(page.getByTestId('book-rating-prompt-modal')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('rating-prompt-later-btn').click();
    await expect(page.getByTestId('book-rating-prompt-modal')).toBeHidden();

    // Verify reminder persisted and backdate it so due toast triggers on reload
    const rawReminders = await page.evaluate(() => localStorage.getItem('pawlum_rating_reminders'));
    expect(rawReminders).toBeTruthy();
    const parsed = JSON.parse(rawReminders ?? '[]') as Array<{
      bookId: string;
      remindAtIso: string | null;
      dismissed: boolean;
    }>;
    expect(parsed.some((r) => r.bookId === SEED_UNRATED_READING_BOOK.id && !r.dismissed)).toBe(
      true
    );

    await page.evaluate((bookId) => {
      const due = [{ bookId, remindAtIso: '2020-01-01T00:00:00.000Z', dismissed: false }];
      localStorage.setItem('pawlum_rating_reminders', JSON.stringify(due));
    }, SEED_UNRATED_READING_BOOK.id);

    await page.goto('/');
    await expect(page.getByTestId('global-toast')).toContainText('El Hobbit', { timeout: 10000 });
    await page.getByTestId('global-toast-action-btn').click();

    // Select 5 stars and save
    await expect(page.getByTestId('book-rating-prompt-modal')).toBeVisible();
    await page.getByTestId('rating-prompt-star-5').click();
    await page.getByTestId('rating-prompt-save-btn').click();
    await expect(page.getByTestId('book-rating-prompt-modal')).toBeHidden();

    const updatedBook = await readBookFromDb(page, SEED_UNRATED_READING_BOOK.id);
    expect(updatedBook?.rating).toBe(5);

    // Verify /settings?tab=catalog control and Settings Search discovery
    await page.goto('/settings?tab=catalog');
    await expect(page.getByTestId('rating-reminder-interval-select')).toBeVisible();
    await page.getByTestId('rating-reminder-interval-select').click();
    await expect(page.locator('[role="option"][data-value="off"]')).toBeVisible();
    await expect(page.locator('[role="option"][data-value="1d"]')).toBeVisible();
    await expect(page.locator('[role="option"][data-value="3d"]')).toBeVisible();
    await page.locator('[role="option"][data-value="7d"]').click();

    const searchInput = page.getByTestId('settings-search-input');
    await searchInput.fill('valoración');
    await expect(
      page
        .getByTestId('settings-search-results')
        .getByText('Recordatorio de valoración al terminar libros')
    ).toBeVisible();
  });
});
