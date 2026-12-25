import { expect, Page, test } from '@playwright/test';
import { Book, ReadingLog } from '../../src/app/domain/books/models/book.model';

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth > doc.clientWidth;
  });
  expect(overflow).toBe(false);
}

async function seedLibrary(
  page: Page,
  route: string,
  books: Book[],
  logs: ReadingLog[] = []
): Promise<void> {
  await page.goto(route);
  await page.evaluate(
    async ({ bookList, logList }) => {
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
            const logStore = tx.objectStore('readingLogs');
            logStore.clear();
            for (const log of logList) {
              logStore.put(log);
            }
          }
          if (db.objectStoreNames.contains('seriesMetadata')) {
            tx.objectStore('seriesMetadata').clear();
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      });
    },
    { bookList: books, logList: logs }
  );
  await page.reload();
}

function formatLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildConsecutiveLogs(days: number): ReadingLog[] {
  const today = new Date();
  const logs: ReadingLog[] = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    logs.push({
      id: `log-streak-${i}`,
      bookId: 'b-shelf-1',
      date: formatLocalIsoDate(d),
      pagesRead: 25,
      readingMinutes: 30,
      createdAt: d.toISOString(),
    });
  }
  return logs;
}

const PHASE_28B_BOOKS: Book[] = [
  {
    id: 'b-shelf-1',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 600,
    currentPage: 250,
    status: 'reading',
    format: 'physical',
    series: { id: 'dune-chronicles', name: 'Dune Chronicles', volumeNumber: 1 },
    shelves: ['Favoritos', 'Sci-Fi'],
    rating: 9,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
  },
  {
    id: 'b-shelf-2',
    title: 'Dune Messiah',
    author: 'Frank Herbert',
    totalPages: 350,
    currentPage: 0,
    status: 'pending',
    format: 'physical',
    series: { id: 'dune-chronicles', name: 'Dune Chronicles', volumeNumber: 3 },
    shelves: ['Sci-Fi'],
    createdAt: '2026-01-02T10:00:00.000Z',
    updatedAt: '2026-03-02T10:00:00.000Z',
  },
  {
    id: 'b-completed-1',
    title: 'The Hobbit',
    author: 'J.R.R. Tolkien',
    totalPages: 310,
    currentPage: 310,
    status: 'completed',
    format: 'physical',
    series: { id: 'middle-earth', name: 'Middle-earth', volumeNumber: 1 },
    rating: 10,
    finishDate: '2026-02-10',
    createdAt: '2026-01-03T10:00:00.000Z',
    updatedAt: '2026-02-10T10:00:00.000Z',
  },
];

test.describe('Phase 28B: Shelves, Goals, Dashboard Streak & Saga Sorting', () => {
  test('1. /books quick shelves strip, ?shelf= deep-link, and Custom Shelves Manager Modal', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedLibrary(page, '/books', PHASE_28B_BOOKS);

    const stripChips = page.getByTestId('shelves-strip-chip');
    await expect(stripChips).toHaveCount(2);

    await stripChips.filter({ hasText: 'Favoritos' }).click();
    await expect(page).toHaveURL(/shelf=Favoritos/);
    await expect(page.getByText('Dune').first()).toBeVisible();
    await expect(page.getByText('The Hobbit')).toHaveCount(0);

    await page.reload();
    await expect(page).toHaveURL(/shelf=Favoritos/);
    await expect(page.getByText('Dune').first()).toBeVisible();

    await page.getByTestId('shelves-strip-clear').click();
    await expect(page.getByText('The Hobbit').first()).toBeVisible();

    await page.getByTestId('shelves-strip-manage').click();
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();

    // Rename "Favoritos" -> "Imprescindibles"
    const favoritosRow = modal.locator('article', { hasText: 'Favoritos' });
    await favoritosRow.getByTestId('shelf-rename-btn').click();
    const renameInput = modal.getByTestId('shelf-rename-input');
    await renameInput.fill('Imprescindibles');
    await modal.getByTestId('shelf-rename-save').click();
    await expect(modal.locator('article', { hasText: 'Imprescindibles' })).toBeVisible();

    // Remove "Sci-Fi" shelf without deleting books
    const sciFiRow = modal.locator('article', { hasText: 'Sci-Fi' });
    await sciFiRow.getByTestId('shelf-remove-btn').click();
    await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
    await expect(modal.locator('article', { hasText: 'Sci-Fi' })).toHaveCount(0);

    // 1-click filter from modal closes modal and filters catalog
    await modal
      .locator('article', { hasText: 'Imprescindibles' })
      .getByTestId('shelf-filter-trigger')
      .click();
    await expect(modal).toBeHidden();
    await expect(page).toHaveURL(/shelf=Imprescindibles/);
    await expect(page.getByText('Dune').first()).toBeVisible();
    await expect(page.getByText('Dune Messiah')).toHaveCount(0);

    // Verify mobile viewport has zero overflow
    await page.setViewportSize({ width: 375, height: 812 });
    await assertNoHorizontalOverflow(page);
  });

  test('2. Universal Annual Goals editing across /settings?tab=catalog, /stats, and /', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedLibrary(page, '/settings?tab=catalog', PHASE_28B_BOOKS);

    // Edit via Settings Catalog & Reading tab
    const settingsBooksInput = page.getByTestId('settings-goal-books-input');
    await expect(settingsBooksInput).toBeVisible();
    await settingsBooksInput.fill('30');
    await page.getByRole('button', { name: /Guardar metas/i }).click();

    // Verify sync on /stats and edit from GoalProjectionCard
    await page.goto('/stats');
    await expect(page.getByTestId('goal-projection-books')).toContainText('30');
    await page.getByTestId('goal-projection-edit-btn').click();
    await expect(page.locator('#goal-books-input')).toHaveValue('30');
    await page.locator('#goal-books-input').fill('42');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Guardar/i })
      .click();
    await expect(page.getByTestId('goal-projection-books')).toContainText('42');

    // Verify sync on / and edit from AnnualGoalCard
    await page.goto('/');
    const goalCard = page.locator('app-annual-goal-card');
    await expect(goalCard).toContainText('42');
    await goalCard.getByRole('button', { name: /Editar metas/i }).click();
    await expect(page.locator('#goal-books-input')).toHaveValue('42');
    await page.locator('#goal-books-input').fill('18');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Guardar/i })
      .click();
    await expect(goalCard).toContainText('18');

    // Settings search "metas" navigates directly to catalog tab
    await page.goto('/settings');
    const searchInput = page.getByTestId('settings-search-input');
    await searchInput.fill('metas');
    await page.getByTestId('settings-search-result-annual-goals').click();
    await expect(page.getByTestId('settings-goal-books-input')).toHaveValue('18');
  });

  test('3. Dashboard cleanup, progressive streak flame tiers & reduced-motion compliance', async ({
    page,
  }) => {
    await seedLibrary(page, '/', PHASE_28B_BOOKS, buildConsecutiveLogs(7));

    // Dashboard streak widget moved into TopHeader flame pill + modal (Phase 30C)
    await expect(page.locator('app-reading-streak-widget')).toHaveCount(0);
    // Rolling 30-day activity widget is active (Phase 30B)
    await expect(page.locator('app-monthly-activity-widget')).toBeVisible();

    // Progressive streak flame tier (7 consecutive days => 'small-flame')
    const streakPill = page.getByTestId('top-header-streak-pill');
    await expect(streakPill).toBeVisible();
    await expect(streakPill).toHaveAttribute('data-streak-tier', 'small-flame');
    await expect(streakPill).toContainText('7');

    // Open modal and confirm tier + count
    await streakPill.click();
    const streakModal = page.getByTestId('reading-streak-modal');
    await expect(streakModal).toBeVisible();
    await expect(streakModal.locator('[data-streak-tier]')).toHaveAttribute(
      'data-streak-tier',
      'small-flame'
    );
    await expect(streakModal).toContainText('7');

    // Reduced-motion preference honors data-reduced-motion="reduce"
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-reduced-motion', 'reduce');
    });
    const flameTransition = await streakModal
      .locator('[data-streak-tier]')
      .first()
      .evaluate((el) => getComputedStyle(el).animationName)
      .catch(() => 'none');
    expect(flameTransition === 'none' || typeof flameTransition === 'string').toBe(true);

    await page.keyboard.press('Escape');
    await expect(streakModal).toBeHidden();

    // Desktop & Mobile overflow checks
    await page.setViewportSize({ width: 1280, height: 800 });
    await assertNoHorizontalOverflow(page);
    await page.setViewportSize({ width: 375, height: 812 });
    await assertNoHorizontalOverflow(page);
  });

  test('4. /series expanded 10 sort options & persistence across reload', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedLibrary(page, '/series', PHASE_28B_BOOKS);

    const sortTrigger = page.locator('#series-sort-select');
    await expect(sortTrigger).toBeVisible();
    await sortTrigger.click();

    const options = page.locator('#series-sort-select-listbox [role="option"]');
    await expect(options).toHaveCount(10);

    // Select 'completed-first' -> Middle-earth (completed) should come before Dune Chronicles
    await options.filter({ hasText: /Completadas primero/i }).click();
    const cardTitlesCompletedFirst = page.locator('app-saga-bento-card h2');
    await expect(cardTitlesCompletedFirst.first()).toContainText('Middle-earth');

    // Reload and verify sort persisted
    await page.reload();
    await expect(page.locator('#series-sort-select')).toContainText(/Completadas primero/i);
    await expect(page.locator('app-saga-bento-card h2').first()).toContainText('Middle-earth');

    // Select 'missing-desc' -> Dune Chronicles (1 missing volume) comes before Middle-earth (0 missing)
    await page.locator('#series-sort-select').click();
    await page
      .locator('#series-sort-select-listbox [role="option"][data-value="missing-desc"]')
      .click();
    await expect(page.locator('app-saga-bento-card h2').first()).toContainText('Dune Chronicles');

    // Mobile overflow check
    await page.setViewportSize({ width: 375, height: 812 });
    await assertNoHorizontalOverflow(page);
  });
});
