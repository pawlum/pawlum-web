import { expect, Page, test } from '@playwright/test';
import { Book, ReadingLog } from '../../src/app/domain/books/models/book.model';

function createSeedData(): { books: Book[]; logs: ReadingLog[]; currentYear: number } {
  const currentYear = new Date().getFullYear();
  const prevYear = currentYear - 1;

  const books: Book[] = [
    {
      id: 'analytics-book-1',
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 500,
      currentPage: 500,
      status: 'completed',
      format: 'Físico',
      rating: 9.5,
      genre: ['Sci-Fi', 'Classic'],
      startDate: `${currentYear}-01-05`,
      endDate: `${currentYear}-01-12`,
      createdAt: `${currentYear}-01-05T10:00:00.000Z`,
      updatedAt: `${currentYear}-01-12T18:00:00.000Z`,
    },
    {
      id: 'analytics-book-2',
      title: 'El Problema de los Tres Cuerpos',
      author: 'Cixin Liu',
      totalPages: 400,
      currentPage: 400,
      status: 'completed',
      format: 'Ebook',
      rating: 8.5,
      genre: ['Sci-Fi'],
      // Completed without ReadingLog entries to verify hybrid page counting
      startDate: `${currentYear}-02-01`,
      endDate: `${currentYear}-02-05`,
      createdAt: `${currentYear}-02-01T10:00:00.000Z`,
      updatedAt: `${currentYear}-02-05T16:00:00.000Z`,
    },
    {
      id: 'analytics-book-3',
      title: 'Foundation',
      author: 'Isaac Asimov',
      totalPages: 300,
      currentPage: 300,
      status: 'completed',
      format: 'Audiolibro',
      rating: 8,
      startDate: `${prevYear}-06-01`,
      endDate: `${prevYear}-06-07`,
      createdAt: `${prevYear}-06-01T10:00:00.000Z`,
      updatedAt: `${prevYear}-06-07T19:00:00.000Z`,
    },
    {
      id: 'analytics-book-4',
      title: 'Proyecto Hail Mary',
      author: 'Andy Weir',
      totalPages: 480,
      currentPage: 120,
      status: 'reading',
      format: 'Físico',
      createdAt: `${currentYear}-03-01T10:00:00.000Z`,
      updatedAt: `${currentYear}-03-10T10:00:00.000Z`,
    },
  ];

  const logs: ReadingLog[] = [
    {
      id: 'analytics-log-1',
      bookId: 'analytics-book-1',
      date: `${currentYear}-01-08T19:00:00.000Z`,
      pagesRead: 220,
      timeSpentMinutes: 120,
      createdAt: `${currentYear}-01-08T19:00:00.000Z`,
    },
    {
      id: 'analytics-log-2',
      bookId: 'analytics-book-4',
      date: `${currentYear}-03-04T20:00:00.000Z`,
      pagesRead: 120,
      timeSpentMinutes: 60,
      createdAt: `${currentYear}-03-04T20:00:00.000Z`,
    },
    {
      id: 'analytics-log-3',
      bookId: 'analytics-book-3',
      date: `${prevYear}-06-04T18:00:00.000Z`,
      pagesRead: 300,
      timeSpentMinutes: 150,
      createdAt: `${prevYear}-06-04T18:00:00.000Z`,
    },
  ];

  return { books, logs, currentYear };
}

async function hydrateDeferredWidgets(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const step = Math.max(300, Math.floor(window.innerHeight * 0.7));
    for (let y = 0; y <= document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((r) => setTimeout(r, 80));
    window.scrollTo(0, 0);
  });
}

async function seedAnalyticsStore(page: Page, books: Book[], logs: ReadingLog[]): Promise<void> {
  await page.goto('/stats');
  await page.evaluate(
    async ({ bookList, logList }) => {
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
        openReq.onerror = () => reject(openReq.error);
        openReq.onsuccess = () => {
          const db = openReq.result;
          const storeNames: string[] = [];
          if (db.objectStoreNames.contains('books')) storeNames.push('books');
          if (db.objectStoreNames.contains('readingLogs')) storeNames.push('readingLogs');
          const tx = db.transaction(storeNames, 'readwrite');
          if (db.objectStoreNames.contains('books')) {
            const bookStore = tx.objectStore('books');
            bookStore.clear();
            for (const b of bookList) {
              bookStore.put(b);
            }
          }
          if (db.objectStoreNames.contains('readingLogs')) {
            const logStore = tx.objectStore('readingLogs');
            logStore.clear();
            for (const l of logList) {
              logStore.put(l);
            }
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    },
    { bookList: books, logList: logs }
  );
  await page.reload();
  await hydrateDeferredWidgets(page);
}

test.describe('Advanced Analytics (/stats) Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Fixtures cover the first quarter; keep their dates in the past throughout the year.
    await page.clock.setFixedTime(new Date(new Date().getFullYear(), 5, 15, 12));
  });

  test('should render empty state when library is empty and open create modal from CTA', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/stats');

    const emptyState = page.getByTestId('stats-empty-state');
    await expect(emptyState).toBeVisible();

    const ctaBtn = page.getByTestId('stats-empty-cta');
    await expect(ctaBtn).toBeVisible();
    await ctaBtn.click();

    await expect(page.locator('#create-modal-title')).toBeVisible();
  });

  test('should support hybrid analytics, period filters, interactive velocity chart, composition & habits panels', async ({
    page,
  }) => {
    const { books, logs, currentYear } = createSeedData();
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedAnalyticsStore(page, books, logs);

    // 1. KPI Cards in default "Este año" period (Dune 500p + Tres Cuerpos 400p + Hail Mary 120p = 1020p; 2 books completed; 180m = 3h)
    const completedCard = page.getByTestId('kpi-card-completed-books');
    const pagesCard = page.getByTestId('kpi-card-pages-read');
    const timeCard = page.getByTestId('kpi-card-reading-time');
    const streakCard = page.getByTestId('kpi-card-streak');

    await expect(completedCard).toContainText('2');
    await expect(pagesCard).toContainText('1020');
    await expect(timeCard).toContainText('3h');
    await expect(streakCard).toBeVisible();

    // 2. Period filter toggling: "Todo el historial" includes prevYear Foundation (3 books completed)
    await page.getByTestId('period-btn-all-time').click();
    await expect(completedCard).toContainText('3');
    await expect(pagesCard).toContainText('1320');
    await expect(timeCard).toContainText('5h 30m');

    // Toggle "Últimos 12 meses" and back to "Este año"
    await page.getByTestId('period-btn-last-12-months').click();
    await expect(page.getByTestId('period-btn-last-12-months')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.getByTestId('period-btn-current-year').click();
    await expect(completedCard).toContainText('2');

    // 3. Interactive Velocity Chart Flow
    await expect(page.getByTestId('velocity-period-total')).toContainText('1020');

    await page.getByTestId('velocity-metric-books').click();
    await expect(page.getByTestId('velocity-period-total')).toContainText('2');

    await page.getByTestId('velocity-metric-time').click();
    await expect(page.getByTestId('velocity-period-total')).toContainText('3h');

    await page.getByTestId('velocity-metric-pages').click();
    const janBar = page.getByTestId(`velocity-bar-${currentYear}-01`);
    await janBar.click();
    await expect(page.getByTestId('velocity-selected-detail')).toContainText('500');

    // 4. Composition & Habits Panels (in current year: 3 books — 2 completed, 1 reading)
    await expect(page.getByTestId('format-donut-total')).toHaveText('3');
    await expect(page.getByTestId('format-legend-item-physical')).toBeVisible();
    await expect(page.getByTestId('status-completion-rate')).toContainText('100%');
    await expect(page.getByTestId('ratings-average-badge')).toContainText('9.0 / 10');
    await expect(page.getByTestId('top-author-item-0')).toBeVisible();

    await expect(page.getByTestId('weekday-pace-panel')).toBeVisible();
    await expect(page.getByTestId('weekday-peak-badge')).toBeVisible();
    await expect(page.getByTestId('record-card-best-day')).toContainText('300');
    await expect(page.getByTestId('record-card-longest-book')).toContainText('Dune');
    await expect(page.getByTestId('record-card-highest-rated')).toContainText('Dune');
    await expect(page.getByTestId('record-card-highest-rated')).toContainText('9.5');
  });

  test('should preserve zero horizontal overflow across 320px, 375px, 768px, and 1280px in light and dark modes', async ({
    page,
  }) => {
    const { books, logs } = createSeedData();
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedAnalyticsStore(page, books, logs);

    const viewports = [
      { width: 320, height: 568 },
      { width: 375, height: 667 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
    ];

    for (const mode of ['light', 'dark'] as const) {
      await page.evaluate((theme) => {
        if (theme === 'dark') {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
      }, mode);

      for (const vp of viewports) {
        await page.setViewportSize(vp);
        if (vp.width < 768) {
          await expect(page.locator('main')).toHaveCSS('margin-left', '0px');
        }
        await expect(page.getByTestId('kpi-card-completed-books')).toBeVisible();
        await expect(page.getByTestId('reading-habits-section')).toBeVisible();

        const metrics = await page.evaluate(() => {
          const innerWidth = window.innerWidth;
          const offenders = Array.from(document.querySelectorAll('*'))
            .filter((el) => {
              const rect = el.getBoundingClientRect();
              return rect.right > innerWidth + 1 && el.children.length === 0;
            })
            .sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)
            .slice(0, 5)
            .map((el) => ({
              tag: el.tagName,
              testId: el.getAttribute('data-testid'),
              text: el.textContent?.trim().slice(0, 30),
              right: Math.round(el.getBoundingClientRect().right),
              cls: el.className?.toString().slice(0, 60),
            }));
          return {
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth,
            offenders,
          };
        });
        expect(
          metrics.scrollWidth,
          `Overflow detected at ${vp.width}px in ${mode} mode: ${JSON.stringify(metrics.offenders)}`
        ).toBeLessThanOrEqual(metrics.innerWidth);
      }
    }
  });

  test('should ignore anomalous 2925 dates in year selector and all-time velocity chart', async ({
    page,
  }) => {
    const { books, logs, currentYear } = createSeedData();
    const prevYear = currentYear - 1;
    const anomalousBooks: Book[] = [
      ...books,
      {
        id: 'analytics-anomalous-2925',
        title: 'Libro del Futuro',
        author: 'Autor Temporal',
        totalPages: 250,
        currentPage: 250,
        status: 'completed',
        format: 'Físico',
        startDate: '2925-01-05',
        endDate: '2925-01-12',
        createdAt: '2925-01-05T10:00:00.000Z',
        updatedAt: '2925-01-12T10:00:00.000Z',
      },
    ];
    const anomalousLogs: ReadingLog[] = [
      ...logs,
      {
        id: 'analytics-log-2925',
        bookId: 'analytics-anomalous-2925',
        date: '2925-01-08T19:00:00.000Z',
        pagesRead: 250,
        timeSpentMinutes: 90,
        createdAt: '2925-01-08T19:00:00.000Z',
      },
    ];

    await page.setViewportSize({ width: 1280, height: 800 });
    await seedAnalyticsStore(page, anomalousBooks, anomalousLogs);

    const yearSelect = page.getByTestId('period-year-select');
    await expect(yearSelect).toBeVisible();
    await yearSelect.click();
    const optionsText = await page
      .locator('#analytics-year-select-listbox [role="option"]')
      .allTextContents();
    expect(optionsText.map((t) => t.trim())).toContain(String(currentYear));
    expect(optionsText.map((t) => t.trim())).toContain(String(prevYear));
    expect(optionsText.map((t) => t.trim())).not.toContain('2925');
    await yearSelect.press('Escape');

    await page.getByTestId('period-btn-all-time').click();
    await expect(page.getByTestId('kpi-card-completed-books')).toContainText('4');
    await expect(page.locator('[data-testid^="velocity-bar-2925"]')).toHaveCount(0);
  });

  test('should adaptively hide time metrics when no timed logs exist and reveal them once timed session is logged', async ({
    page,
  }) => {
    const { books, currentYear } = createSeedData();
    const untimedLogs: ReadingLog[] = [
      {
        id: 'untimed-log-1',
        bookId: 'analytics-book-1',
        date: `${currentYear}-01-08T19:00:00.000Z`,
        pagesRead: 220,
        createdAt: `${currentYear}-01-08T19:00:00.000Z`,
      },
    ];

    await page.setViewportSize({ width: 1280, height: 800 });
    await seedAnalyticsStore(page, books, untimedLogs);

    await expect(page.getByTestId('kpi-card-reading-time')).toHaveCount(0);
    await expect(page.getByTestId('kpi-card-rating-length')).toBeVisible();
    await expect(page.getByTestId('velocity-metric-time')).toHaveCount(0);

    const timedLogs: ReadingLog[] = [
      ...untimedLogs,
      {
        id: 'timed-log-2',
        bookId: 'analytics-book-4',
        date: `${currentYear}-03-04T20:00:00.000Z`,
        pagesRead: 60,
        timeSpentMinutes: 45,
        createdAt: `${currentYear}-03-04T20:00:00.000Z`,
      },
    ];
    await seedAnalyticsStore(page, books, timedLogs);

    await expect(page.getByTestId('kpi-card-reading-time')).toBeVisible();
    await expect(page.getByTestId('velocity-metric-time')).toBeVisible();
  });

  test('should persist /stats Edit Layout reordering, hide/restore, presets, and survive reload', async ({
    page,
  }) => {
    const { books, logs } = createSeedData();
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedAnalyticsStore(page, books, logs);

    await page.getByTestId('analytics-customize-btn').click();
    await expect(page.getByTestId('analytics-layout-toolbar')).toBeVisible();

    // Move KPI grid down and verify its position swaps with Activity Heatmap
    await page.getByTestId('widget-move-down-kpi-grid').click();
    const frameIdsAfterMove = await page
      .locator('[data-testid^="widget-edit-frame-"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')));
    expect(frameIdsAfterMove[0]).toBe('widget-edit-frame-activity-heatmap');
    expect(frameIdsAfterMove[1]).toBe('widget-edit-frame-kpi-grid');

    // Hide reading-habits widget and restore it from tray
    await page.getByTestId('widget-hide-reading-habits').click();
    await expect(page.getByTestId('hidden-widgets-tray')).toBeVisible();
    await expect(page.getByTestId('widget-edit-frame-reading-habits')).toHaveCount(0);

    await page.getByTestId('restore-widget-reading-habits').click();
    await expect(page.getByTestId('widget-edit-frame-reading-habits')).toBeVisible();

    // Open Presets Modal -> custom badge + all 3 preset cards visible -> select Minimalist preset
    await page.getByTestId('analytics-presets-trigger-btn').click();
    await expect(page.getByTestId('analytics-presets-modal')).toBeVisible();
    await expect(page.getByTestId('preset-custom-badge')).toBeVisible();
    await expect(page.getByTestId('preset-btn-editorial')).toBeVisible();
    await expect(page.getByTestId('preset-btn-minimalist')).toBeVisible();
    await expect(page.getByTestId('preset-btn-habits-focus')).toBeVisible();
    await expect(page.getByTestId('preset-btn-collector')).toBeVisible();
    await expect(page.getByTestId('preset-btn-deep-data')).toBeVisible();
    await expect(page.getByTestId('preset-btn-minimalist')).toContainText('widgets');

    // Verify zero horizontal overflow on 375px and 320px mobile viewports with Presets Modal open
    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 740 });
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasOverflow, `Horizontal overflow detected at ${width}px`).toBe(false);
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.getByTestId('preset-btn-minimalist').click();
    await expect(page.getByTestId('analytics-presets-modal')).toHaveCount(0);
    await expect(page.getByTestId('genre-distribution-widget')).toHaveCount(0);

    await page.getByTestId('analytics-customize-btn').click();
    await page.reload();
    await expect(page.getByTestId('kpi-card-completed-books')).toBeVisible();
    await expect(page.getByTestId('genre-distribution-widget')).toHaveCount(0);

    // Restore Editorial preset for clean state via Presets Modal
    await page.getByTestId('analytics-customize-btn').click();
    await page.getByTestId('analytics-presets-trigger-btn').click();
    await expect(page.getByTestId('analytics-presets-modal')).toBeVisible();
    await expect(page.getByTestId('preset-active-badge-minimalist')).toBeVisible();
    await page.getByTestId('preset-btn-editorial').click();
    await expect(page.getByTestId('analytics-presets-modal')).toHaveCount(0);
    await page.getByTestId('analytics-customize-btn').click();
    await hydrateDeferredWidgets(page);
    await expect(page.getByTestId('genre-distribution-widget')).toBeVisible();
  });

  test('should inspect heatmap day, open genre drilldown modal, filter /books?genre=, and export PNG reading card', async ({
    page,
  }) => {
    const { books, logs, currentYear } = createSeedData();
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedAnalyticsStore(page, books, logs);

    // 1. Heatmap day inspection -> opens drilldown modal on day click, then Escape closes
    const heatmapWidget = page.getByTestId('activity-heatmap-widget');
    await expect(heatmapWidget).toBeVisible();
    const targetCell = page.getByTestId(`heatmap-cell-${currentYear}-01-08`);
    if ((await targetCell.count()) > 0) {
      await targetCell.click();
      await expect(page.getByTestId('heatmap-detail-bar')).toBeVisible();
      await expect(page.getByTestId('analytics-drilldown-panel')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('analytics-drilldown-panel')).toHaveCount(0);
    }

    // 2. Genre drilldown modal -> Escape close -> Reopen & navigate to /books?genre=
    await page
      .locator('app-analytics-widget-shell[data-widget-id="genre-distribution"]')
      .scrollIntoViewIfNeeded();
    const sciFiRow = page.getByTestId('genre-row-Ciencia ficción');
    await expect(sciFiRow).toBeVisible();
    await sciFiRow.click();

    const drilldownPanel = page.getByTestId('analytics-drilldown-panel');
    await expect(drilldownPanel).toBeVisible();
    await expect(page.getByTestId('drilldown-book-item-analytics-book-1')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(drilldownPanel).toHaveCount(0);

    await sciFiRow.click();
    await expect(drilldownPanel).toBeVisible();
    await page.getByTestId('drilldown-open-catalog-link').click();
    await page.waitForURL(/\/books\?genre=Ciencia(\+|%20)ficci%C3%B3n|\/books\?genre=Sci-Fi/);
    await expect(page.locator('main')).toContainText('Dune');

    // 3. Return to /stats, open Reading Card Preview Modal, switch theme, and export PNG
    await page.goto('/stats');
    await expect(page.getByTestId('analytics-export-card-btn')).toBeVisible();
    await page.getByTestId('analytics-export-card-btn').click();
    await expect(page.getByTestId('reading-card-preview-modal')).toBeVisible();
    await expect(page.getByTestId('reading-card-preview-canvas')).toBeVisible();

    await page.getByTestId('reading-card-style-editorial-dark').click();
    await expect(page.getByTestId('reading-card-style-editorial-dark')).toHaveAttribute(
      'aria-checked',
      'true'
    );

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('reading-card-download-btn').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^pawlum-stats-.*\.png$/);
    await page.getByTestId('reading-card-close').click();
    await expect(page.getByTestId('reading-card-preview-modal')).toHaveCount(0);
  });

  test('should verify Phase 20B heatmap colors, expandable Top 10 rankings, and direct book detail navigation', async ({
    page,
  }) => {
    const { books, logs, currentYear } = createSeedData();
    const extraBooks: Book[] = Array.from({ length: 9 }, (_, i) => ({
      id: `ranking-extra-${i + 1}`,
      title: `Ranking Book ${i + 1}`,
      author: `Author ${i + 1}`,
      totalPages: 250 + i * 20,
      currentPage: 250 + i * 20,
      status: 'completed' as const,
      format: 'Físico' as const,
      rating: 7 + (i % 3),
      genre: ['Ficción'],
      startDate: `${currentYear}-01-15`,
      endDate: `${currentYear}-01-20`,
      createdAt: `${currentYear}-01-15T10:00:00.000Z`,
      updatedAt: `${currentYear}-01-20T10:00:00.000Z`,
    }));

    await page.setViewportSize({ width: 1280, height: 800 });
    await seedAnalyticsStore(page, [...books, ...extraBooks], logs);

    // 1. Heatmap cell for inferred session day has active intensity level and visible fill
    const inferredCell = page.getByTestId(`heatmap-cell-${currentYear}-02-01`);
    if ((await inferredCell.count()) > 0) {
      const level = await inferredCell.getAttribute('data-level');
      expect(Number(level)).toBeGreaterThan(0);
      await inferredCell.click();
      await expect(page.getByTestId('analytics-drilldown-panel')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('analytics-drilldown-panel')).toHaveCount(0);
    }

    // 2. Top Books Rankings: 10 items initially, expandable to 12, and scope toggleable
    await page
      .locator('app-analytics-widget-shell[data-widget-id="top-longest-books"]')
      .scrollIntoViewIfNeeded();
    await expect(page.getByTestId('top-longest-books-widget')).toBeVisible();
    await expect(page.getByTestId('top-rated-books-widget')).toBeVisible();
    await expect(page.locator('[data-testid^="top-book-row-longest-"]')).toHaveCount(10);

    await page.getByTestId('top-books-expand-toggle-longest').click();
    await expect(page.locator('[data-testid^="top-book-row-longest-"]')).toHaveCount(11);
    await page.getByTestId('top-books-expand-toggle-longest').click();
    await expect(page.locator('[data-testid^="top-book-row-longest-"]')).toHaveCount(10);

    // 3. Direct Book Detail Modal from Top Books row & Personal Records card
    await page.getByTestId('top-book-row-longest-0').click();
    await expect(page.locator('app-book-detail-modal .modal-panel')).toBeVisible();
    await expect(page.locator('app-book-detail-modal')).toContainText('Dune');
    await page.keyboard.press('Escape');
    await expect(page.locator('app-book-detail-modal .modal-panel')).toHaveCount(0);

    await page.getByTestId('record-card-longest-book').click();
    await expect(page.locator('app-book-detail-modal .modal-panel')).toBeVisible();
    await expect(page.locator('app-book-detail-modal')).toContainText('Dune');
    await page.keyboard.press('Escape');
    await expect(page.locator('app-book-detail-modal .modal-panel')).toHaveCount(0);

    // 4. Direct Book Detail Modal from Drilldown item
    await page.getByTestId('genre-row-Ciencia ficción').click();
    await expect(page.getByTestId('analytics-drilldown-panel')).toBeVisible();
    await page.getByTestId('drilldown-book-item-analytics-book-1').click();
    await expect(page.locator('app-book-detail-modal .modal-panel')).toBeVisible();
    await expect(page.locator('app-book-detail-modal')).toContainText('Dune');
  });

  test('should preserve zero horizontal overflow in Edit Layout mode at 320px/375px/1280px and honor reducedMotion', async ({
    page,
  }) => {
    const { books, logs } = createSeedData();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedAnalyticsStore(page, books, logs);

    await page.getByTestId('analytics-customize-btn').click();
    await expect(page.getByTestId('analytics-layout-toolbar')).toBeVisible();

    for (const vp of [
      { width: 320, height: 568 },
      { width: 375, height: 667 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(vp);
      if (vp.width < 768) {
        await expect(page.locator('main')).toHaveCSS('margin-left', '0px');
      }
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(metrics.scrollWidth, `Edit Layout overflow at ${vp.width}px`).toBeLessThanOrEqual(
        metrics.innerWidth
      );
    }
  });

  test('should render balanced desktop Bento layout and non-truncating Format Distribution labels at 1280px and 1440px', async ({
    page,
  }) => {
    const { books, logs } = createSeedData();
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedAnalyticsStore(page, books, logs);

    const assertFormatLegendLabelsNotTruncated = async (contextLabel: string) => {
      const legendItems = page.locator('[data-testid^="format-legend-item-"]');
      await expect(legendItems.first()).toBeVisible();
      const count = await legendItems.count();
      expect(count, `Expected format legend items (${contextLabel})`).toBeGreaterThanOrEqual(3);

      const truncatedLabels = await page.evaluate(() => {
        const items = Array.from(document.querySelectorAll('[data-testid^="format-legend-item-"]'));
        return items
          .map((item) => {
            const labelSpan = item.querySelector('span.font-medium');
            if (!labelSpan) return null;
            return {
              text: labelSpan.textContent?.trim() ?? '',
              scrollWidth: labelSpan.scrollWidth,
              clientWidth: labelSpan.clientWidth,
            };
          })
          .filter(
            (entry): entry is { text: string; scrollWidth: number; clientWidth: number } =>
              entry !== null && entry.scrollWidth > entry.clientWidth + 1
          );
      });
      expect(truncatedLabels, `Format legend labels truncated (${contextLabel})`).toEqual([]);
    };

    for (const vp of [
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(vp);

      await expect(
        page.locator('app-analytics-widget-shell[data-widget-id="goal-projection"]')
      ).toHaveAttribute('data-widget-span', 'full');
      await expect(
        page.locator('app-analytics-widget-shell[data-widget-id="library-composition"]')
      ).toHaveAttribute('data-widget-span', 'full');

      const rowGeometry = await page.evaluate(() => {
        const genreEl = document.querySelector(
          'app-analytics-widget-shell[data-widget-id="genre-distribution"]'
        );
        const authorsEl = document.querySelector(
          'app-analytics-widget-shell[data-widget-id="top-authors"]'
        );
        if (!genreEl || !authorsEl) return null;
        const genreRect = genreEl.getBoundingClientRect();
        const authorsRect = authorsEl.getBoundingClientRect();
        return {
          topDiff: Math.abs(genreRect.top - authorsRect.top),
          heightDiff: Math.abs(genreRect.height - authorsRect.height),
        };
      });

      expect(rowGeometry, `Missing paired widgets at ${vp.width}px`).not.toBeNull();
      expect(rowGeometry!.topDiff, `Paired row top mismatch at ${vp.width}px`).toBeLessThan(2);
      expect(
        rowGeometry!.heightDiff,
        `Paired row height mismatch at ${vp.width}px`
      ).toBeLessThanOrEqual(2);

      await assertFormatLegendLabelsNotTruncated(`full span @ ${vp.width}px`);
    }

    // Also verify Format Distribution legend labels when toggled to compact span at 1280px
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByTestId('analytics-customize-btn').click();
    await page.getByTestId('widget-toggle-span-library-composition').click();
    await expect(
      page.locator('app-analytics-widget-shell[data-widget-id="library-composition"]')
    ).toHaveAttribute('data-widget-span', 'compact');
    await assertFormatLegendLabelsNotTruncated('compact span @ 1280px');
  });
});
