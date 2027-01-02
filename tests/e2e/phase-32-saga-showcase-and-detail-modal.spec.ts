import { expect, Page, test } from '@playwright/test';
import { Book } from '../../src/app/domain/books/models/book.model';
import { SeriesMetadata } from '../../src/app/domain/series/models/series.model';

function makeSeedBook(overrides: Partial<Book>): Book {
  return {
    id: overrides.id ?? 'p32-seed-1',
    title: overrides.title ?? 'Libro',
    author: overrides.author ?? 'Autor',
    status: overrides.status ?? 'pending',
    totalPages: overrides.totalPages ?? 400,
    currentPage: overrides.currentPage ?? 0,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-02T10:00:00.000Z',
    ...overrides,
  };
}

async function assertNoHorizontalOverflow(page: Page, context: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(metrics.scrollWidth, `Horizontal overflow on ${context}`).toBeLessThanOrEqual(
    metrics.clientWidth
  );
}

async function seedSeriesLibrary(
  page: Page,
  books: Book[],
  seriesMetadata: SeriesMetadata[] = []
): Promise<void> {
  await page.goto('/series');
  await page.evaluate(
    async ({ bookList, metaList }) => {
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
          const storeNames = ['books', 'readingLogs', 'seriesMetadata'].filter((s) =>
            db.objectStoreNames.contains(s)
          );
          const tx = db.transaction(storeNames, 'readwrite');
          if (db.objectStoreNames.contains('books')) {
            const store = tx.objectStore('books');
            store.clear();
            for (const item of bookList) {
              store.put(item);
            }
          }
          if (db.objectStoreNames.contains('readingLogs')) {
            tx.objectStore('readingLogs').clear();
          }
          if (db.objectStoreNames.contains('seriesMetadata')) {
            const metaStore = tx.objectStore('seriesMetadata');
            metaStore.clear();
            for (const meta of metaList) {
              metaStore.put(meta);
            }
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
    },
    { bookList: books, metaList: seriesMetadata }
  );
  await page.reload();
}

async function setThemePack(page: Page, pack: 'feline' | 'editorial'): Promise<void> {
  await page.goto('/settings?tab=appearance');
  await page.getByTestId(`theme-pack-${pack}-btn`).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme-pack', pack);
}

const PHASE_32_BOOKS: Book[] = [
  makeSeedBook({
    id: 'p32-mb-1',
    title: 'El Imperio Final',
    author: 'Brandon Sanderson',
    status: 'completed',
    totalPages: 672,
    currentPage: 672,
    rating: 9,
    series: { id: 'p32-mistborn', name: 'Nacidos de la bruma', volumeNumber: 1 },
  }),
  makeSeedBook({
    id: 'p32-mb-2',
    title: 'El pozo de la ascensión',
    author: 'Brandon Sanderson',
    status: 'reading',
    totalPages: 780,
    currentPage: 260,
    series: { id: 'p32-mistborn', name: 'Nacidos de la bruma', volumeNumber: 2 },
  }),
  makeSeedBook({
    id: 'p32-mb-4',
    title: 'Aleación de ley',
    author: 'Brandon Sanderson',
    status: 'pending',
    totalPages: 380,
    currentPage: 0,
    series: { id: 'p32-mistborn', name: 'Nacidos de la bruma', volumeNumber: 4 },
  }),
  makeSeedBook({
    id: 'p32-mb-5',
    title: 'Sombras de identidad',
    author: 'Brandon Sanderson',
    status: 'pending',
    totalPages: 410,
    currentPage: 0,
    series: { id: 'p32-mistborn', name: 'Nacidos de la bruma', volumeNumber: 5 },
  }),
  makeSeedBook({
    id: 'p32-mb-6',
    title: 'Brazales de duelo',
    author: 'Brandon Sanderson',
    status: 'pending',
    totalPages: 460,
    currentPage: 0,
    series: { id: 'p32-mistborn', name: 'Nacidos de la bruma', volumeNumber: 6 },
  }),
  makeSeedBook({
    id: 'p32-done-1',
    title: 'El Hobbit',
    author: 'J. R. R. Tolkien',
    status: 'completed',
    totalPages: 310,
    currentPage: 310,
    rating: 10,
    series: { id: 'p32-done', name: 'Tierra Media', volumeNumber: 1 },
  }),
];

const PHASE_32_META: SeriesMetadata[] = [
  {
    id: 'p32-mistborn',
    normalizedKey: 'nacidos de la bruma',
    name: 'Nacidos de la bruma',
    expectedVolumes: 6,
    publicationStatus: 'ongoing',
    description:
      'Una saga épica de fantasía ambientada en un mundo donde cae ceniza del cielo y la alomancia concede poderes extraordinarios a sus protagonistas.',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-02T10:00:00.000Z',
  },
  {
    id: 'p32-done',
    normalizedKey: 'tierra media',
    name: 'Tierra Media',
    expectedVolumes: 1,
    publicationStatus: 'completed',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-02T10:00:00.000Z',
  },
];

test.describe('Phase 32: Saga Visual Showcase, Detail Modal Overhaul & Mobile Dock', () => {
  test('mobile dock exposes dedicated /series link without overflow or redundant header switcher', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedSeriesLibrary(page, PHASE_32_BOOKS, PHASE_32_META);

    for (const width of [320, 375, 412]) {
      await page.setViewportSize({ width, height: 812 });
      const dockSeriesLink = page.getByTestId('mobile-dock-series-link');
      await expect(dockSeriesLink).toBeVisible();
      const box = await dockSeriesLink.boundingBox();
      expect(box, `Series dock link box at ${width}px`).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      await assertNoHorizontalOverflow(page, `/series at ${width}px`);
    }

    // Overflow popover must not duplicate /series
    await page.locator('[data-mobile-menu-root]').first().click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.locator('a[href="/series"]')).toHaveCount(0);
    await page.keyboard.press('Escape');

    // Old mobile Books | Sagas header switcher must be absent on both /series and /books
    await expect(page.getByRole('navigation', { name: 'Menú principal' })).toHaveCount(0);
    await page.locator('app-bottom-nav a[href="/books"]').click();
    await expect(page).toHaveURL(/\/books$/);
    await expect(page.getByRole('navigation', { name: 'Menú principal' })).toHaveCount(0);

    // Navigate back via the dedicated mobile dock icon
    await page.getByTestId('mobile-dock-series-link').click();
    await expect(page).toHaveURL(/\/series$/);

    // Trigger an undoable action to verify Undo/Redo flank buttons have zero overflow at 320/375/412px
    await page.getByTestId('top-header-add-book-btn').click();
    await page.locator('#create-book-title').fill('El Héroe de las Eras');
    await page.locator('#create-book-author').fill('Brandon Sanderson');
    await page.locator('#create-book-total-pages').fill('750');
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();

    for (const width of [320, 375, 412]) {
      await page.setViewportSize({ width, height: 812 });
      await expect(page.getByTestId('mobile-undo-btn')).toBeVisible();
      await expect(page.getByTestId('mobile-redo-btn')).toBeVisible();
      await assertNoHorizontalOverflow(page, `/series with undo/redo at ${width}px`);
    }
  });

  test('/series renders uniform Showcase & Compact views with persisted mode and feline vs editorial motifs', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedSeriesLibrary(page, PHASE_32_BOOKS, PHASE_32_META);

    // Default theme is feline -> yarn ball + wooden shelf + paw completion seal
    await expect(page.locator('html')).toHaveAttribute('data-theme-pack', 'feline');
    await expect(page.getByTestId('saga-showcase-stage')).toHaveCount(2);
    await expect(page.getByTestId('saga-shelf-ledge').first()).toHaveAttribute(
      'data-shelf-style',
      'feline'
    );
    await expect(page.getByTestId('saga-segmented-progress')).toHaveCount(2);
    await expect(page.getByTestId('saga-yarn-ball-indicator').first()).toBeVisible();
    await expect(page.getByTestId('saga-card-feline-paw').first()).toBeVisible();
    await expect(page.getByTestId('saga-more-covers-badge').first()).toBeVisible();

    const stage = page.getByTestId('saga-showcase-stage').first();
    const fanCover = stage.locator('.saga-fan-cover').first();
    const restingTransform = await fanCover.evaluate((el) => getComputedStyle(el).transform);
    await stage.hover({ position: { x: 8, y: 8 } });
    await expect(fanCover).not.toHaveCSS('transform', restingTransform);
    await page.mouse.move(0, 0);
    await expect(fanCover).toHaveCSS('transform', restingTransform);

    // Check stacking order: top header & reading familiar stay above showcase cards
    const zCheck = await page.evaluate(() => {
      const header = document.querySelector('app-top-header header');
      const cardStage = document.querySelector('[data-testid="saga-showcase-stage"]');
      const familiar = document.querySelector('app-reading-familiar');
      const headerZ = header ? Number(getComputedStyle(header).zIndex || '0') : 0;
      const stageZ = cardStage ? Number(getComputedStyle(cardStage).zIndex || '0') : 0;
      const familiarZ = familiar ? Number(getComputedStyle(familiar).zIndex || '0') : 0;
      const familiarChild = familiar?.firstElementChild as HTMLElement | null;
      const familiarChildZ = familiarChild
        ? Number(getComputedStyle(familiarChild).zIndex || '0')
        : 0;
      return {
        headerZ,
        stageZ: Number.isNaN(stageZ) ? 0 : stageZ,
        effectiveFamiliarZ: Math.max(
          Number.isNaN(familiarZ) ? 0 : familiarZ,
          Number.isNaN(familiarChildZ) ? 0 : familiarChildZ
        ),
      };
    });
    expect(zCheck.headerZ).toBeGreaterThan(zCheck.stageZ);
    expect(zCheck.effectiveFamiliarZ).toBeGreaterThan(zCheck.stageZ);

    // Toggle to Compact mode and verify persistence across reload
    await page.getByTestId('series-view-mode-compact').click();
    await expect(page.locator('app-saga-bento-card article').first()).toHaveAttribute(
      'data-view-mode',
      'compact'
    );
    await expect(page.getByTestId('saga-compact-covers')).toHaveCount(2);

    await page.reload();
    await expect(page.locator('app-saga-bento-card article').first()).toHaveAttribute(
      'data-view-mode',
      'compact'
    );

    // Mobile 375px compact view has zero overflow
    await page.setViewportSize({ width: 375, height: 812 });
    await assertNoHorizontalOverflow(page, '/series compact mode at 375px');

    // Back to Showcase mode and switch theme to editorial -> no yarn ball or paw seal
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByTestId('series-view-mode-showcase').click();
    await expect(page.getByTestId('saga-showcase-stage')).toHaveCount(2);

    await setThemePack(page, 'editorial');
    await page.goto('/series');
    await expect(page.getByTestId('saga-shelf-ledge').first()).toHaveAttribute(
      'data-shelf-style',
      'clean'
    );
    await expect(page.getByTestId('saga-yarn-ball-indicator')).toHaveCount(0);
    await expect(page.getByTestId('saga-card-feline-paw')).toHaveCount(0);
  });

  test('SagaDetailModal renders hero, large covers, integrated missing volume, and toggleable Organize mode', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedSeriesLibrary(page, PHASE_32_BOOKS, PHASE_32_META);

    await page
      .getByRole('button', { name: /Abrir detalles de la saga: Nacidos de la bruma/i })
      .click();

    const modal = page.locator('app-saga-detail-modal [role="dialog"]');
    await expect(modal).toBeVisible();
    // Feline ears are intentionally hidden on desktop side-drawers (md:h-dvh) so they aren't clipped
    await expect(modal.getByTestId('feline-hero-ears')).toBeHidden();
    await expect(modal.getByTestId('saga-detail-hero')).toBeVisible();
    await expect(modal.getByTestId('saga-detail-shelf-ledge')).toHaveAttribute(
      'data-shelf-style',
      'feline'
    );
    await expect(modal.getByTestId('saga-hero-continue-cta')).toBeVisible();
    await expect(modal.getByTestId('saga-segmented-progress')).toBeVisible();
    await expect(modal.getByTestId('saga-volume-feline-paw').first()).toBeVisible();
    await expect(modal.getByTestId('saga-editorial-description')).toBeVisible();

    // Desktop volume cover width >= 90px
    const desktopCoverBox = await modal
      .getByTestId('saga-volume-card')
      .first()
      .locator('.book-cover-frame')
      .boundingBox();
    expect(desktopCoverBox).not.toBeNull();
    expect(desktopCoverBox!.width).toBeGreaterThanOrEqual(90);

    // Organize controls are hidden by default
    await expect(modal.getByTestId('saga-volume-organize-strip')).toHaveCount(0);
    await expect(modal.locator('#vol-input-p32-mb-1')).toHaveCount(0);

    // Toggle Organize mode -> reveals Vol. # input & Unlink button
    await modal.getByTestId('saga-organize-toggle-btn').click();
    await expect(modal.getByTestId('saga-volume-organize-strip')).toHaveCount(5);
    const volInput = modal.locator('#vol-input-p32-mb-6');
    await expect(volInput).toBeVisible();
    await volInput.fill('7');
    await volInput.press('Enter');
    await expect(
      modal.getByTestId('saga-volume-card').filter({ hasText: 'Brazales de duelo' })
    ).toContainText('Vol. 7');

    // Unlink a volume via Organize mode
    const cardToUnlink = modal
      .getByTestId('saga-volume-card')
      .filter({ hasText: 'Brazales de duelo' });
    await cardToUnlink.getByRole('button', { name: /Desvincular/i }).click();
    const confirmDialog = page.locator('app-confirm-dialog [role="alertdialog"]');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Desvincular', exact: true }).click();
    await expect(modal.getByTestId('saga-volume-card')).toHaveCount(4);

    // Turn Organize mode off and verify missing volume card triggers create modal prefilled
    await modal.getByTestId('saga-organize-toggle-btn').click();
    await expect(modal.getByTestId('saga-volume-organize-strip')).toHaveCount(0);

    const missingCard = modal.getByTestId('saga-missing-volume-card').first();
    await expect(missingCard).toBeVisible();
    await missingCard.getByRole('button', { name: /\+ Añadir Vol\. 3/i }).click();
    await expect(page.locator('#create-modal-title')).toBeVisible();
    await expect(page.locator('#create-book-series-name')).toHaveValue('Nacidos de la bruma');
    await expect(page.locator('#create-book-series-volume')).toHaveValue('3');
    await page.keyboard.press('Escape');
    await expect(page.locator('#create-modal-title')).toBeHidden();

    // Mobile 375px volume cover width >= 76px and zero overflow
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileCoverBox = await modal
      .getByTestId('saga-volume-card')
      .first()
      .locator('.book-cover-frame')
      .boundingBox();
    expect(mobileCoverBox).not.toBeNull();
    expect(mobileCoverBox!.width).toBeGreaterThanOrEqual(76);
    await assertNoHorizontalOverflow(page, 'SagaDetailModal at 375px');

    // Clicking volume card body opens BookDetailModal
    await modal
      .getByTestId('saga-volume-card')
      .filter({ hasText: 'El Imperio Final' })
      .locator('button')
      .first()
      .click();
    await expect(page.locator('app-book-detail-modal .modal-panel')).toBeVisible();
  });
});
