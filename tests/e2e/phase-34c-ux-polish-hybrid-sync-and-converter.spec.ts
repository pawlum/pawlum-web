import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, Page, test } from '@playwright/test';
import { Book, ReadingLog } from '../../src/app/domain/books/models/book.model';
import { AudiobookMetadataRecord } from '../../src/app/domain/books/models/audiobook.model';

const SAMPLE_TXT_PATH = resolve(__dirname, 'fixtures/sample-book.txt');

function trackRuntimeErrors(page: Page): {
  consoleErrors: string[];
  pageErrors: string[];
  cspViolations: string[];
} {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const cspViolations: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      consoleErrors.push(text);
      if (/content security policy|csp/i.test(text)) {
        cspViolations.push(text);
      }
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  return { consoleErrors, pageErrors, cspViolations };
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

async function assertMinTouchSize(
  page: Page,
  selector: string,
  minWidth = 44,
  minHeight = 44
): Promise<void> {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, `Expected bounding box for ${selector}`).not.toBeNull();
  expect(box!.width, `Expected ${selector} width >= ${minWidth}px`).toBeGreaterThanOrEqual(
    minWidth
  );
  expect(box!.height, `Expected ${selector} height >= ${minHeight}px`).toBeGreaterThanOrEqual(
    minHeight
  );
}

async function importEbookAsNewBook(
  page: Page,
  filePath: string,
  manualPhysicalPages: number
): Promise<void> {
  await page.goto('/books');
  await page.getByTestId('top-header-add-book-btn').click();
  await expect(page.locator('#create-modal-title')).toBeVisible();
  await page.getByTestId('create-import-ebook-btn').click();

  const attachDialog = page.locator('app-ebook-attach-modal [role="dialog"]');
  await expect(attachDialog).toBeVisible();
  await attachDialog.locator('input[type="file"]').setInputFiles(filePath);
  await expect(attachDialog.getByTestId('ebook-selected-summary')).toBeVisible({ timeout: 20000 });

  await attachDialog.getByTestId('strategy-manual-physical').click();
  await attachDialog.getByTestId('manual-physical-pages-input').fill(String(manualPhysicalPages));
  await attachDialog.getByTestId('ebook-attach-confirm').click();
  await expect(attachDialog).toBeHidden();

  const authorInput = page.locator('#create-book-author');
  if ((await authorInput.inputValue()).trim() === '') {
    await authorInput.fill('Autor de prueba');
  }
  await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
  await expect(page.locator('#create-modal-title')).toBeHidden();
}

function makeSeedBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'p34c-book-1',
    title: 'Dune',
    author: 'Frank Herbert',
    status: 'reading',
    totalPages: 400,
    currentPage: 100,
    audiobook: {
      format: 'wav',
      totalDurationSeconds: 120,
      totalSizeBytes: 80088,
      trackCount: 2,
      narrator: 'Scott Brick',
      uploadedAt: '2026-12-25T10:00:00.000Z',
      positionSeconds: 72,
      progressFraction: 0.6,
      playbackRate: 1,
      chaptersCount: 2,
      bookmarksCount: 0,
    },
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-12-25T10:00:00.000Z',
    ...overrides,
  };
}

async function seedBookWithAudiobookAndLogs(
  page: Page,
  book: Book,
  logs: ReadingLog[],
  options?: { trackDurationSeconds?: number; positionSeconds?: number }
): Promise<void> {
  const trackDuration = options?.trackDurationSeconds ?? 60;
  const totalDuration = trackDuration * 2;
  const sampleRate = 8000;
  const wavSizeBytes = 44 + Math.max(1, Math.round(trackDuration * sampleRate));
  const metadata: AudiobookMetadataRecord = {
    bookId: book.id,
    format: 'wav',
    narrator: 'Scott Brick',
    totalDurationSeconds: totalDuration,
    totalSizeBytes: wavSizeBytes * 2,
    trackCount: 2,
    tracks: [
      {
        id: `${book.id}::track-0`,
        bookId: book.id,
        trackIndex: 0,
        title: 'Part 1',
        fileName: '01-part-1.wav',
        mimeType: 'audio/wav',
        format: 'wav',
        durationSeconds: trackDuration,
        sizeBytes: wavSizeBytes,
        uploadedAt: '2026-12-25T10:00:00.000Z',
      },
      {
        id: `${book.id}::track-1`,
        bookId: book.id,
        trackIndex: 1,
        title: 'Part 2',
        fileName: '02-part-2.wav',
        mimeType: 'audio/wav',
        format: 'wav',
        durationSeconds: trackDuration,
        sizeBytes: wavSizeBytes,
        uploadedAt: '2026-12-25T10:00:00.000Z',
      },
    ],
    chapters: [
      {
        id: `${book.id}::ch-0`,
        title: 'Chapter 1: Caladan',
        startSeconds: 0,
        endSeconds: trackDuration,
        trackIndex: 0,
      },
      {
        id: `${book.id}::ch-1`,
        title: 'Chapter 2: Arrakis',
        startSeconds: trackDuration,
        endSeconds: totalDuration,
        trackIndex: 1,
      },
    ],
    positionSeconds: options?.positionSeconds ?? book.audiobook?.positionSeconds ?? 0,
    playbackRate: 1,
    bookmarks: [],
    uploadedAt: '2026-12-25T10:00:00.000Z',
    updatedAt: '2026-12-25T10:00:00.000Z',
  };

  await page.goto('/books');
  await page.evaluate(
    async ({ seedBook, seedMeta, seedLogs, durationSec, rate }) => {
      localStorage.removeItem('pawlum_audiobook_player_state');
      const numSamples = Math.max(1, Math.round(durationSec * rate));
      const buffer = new ArrayBuffer(44 + numSamples);
      const view = new DataView(buffer);
      const bytes = new Uint8Array(buffer);
      const writeAscii = (offset: number, text: string): void => {
        for (let i = 0; i < text.length; i++) {
          bytes[offset + i] = text.charCodeAt(i);
        }
      };
      writeAscii(0, 'RIFF');
      view.setUint32(4, 36 + numSamples, true);
      writeAscii(8, 'WAVE');
      writeAscii(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, rate, true);
      view.setUint32(28, rate, true);
      view.setUint16(32, 1, true);
      view.setUint16(34, 8, true);
      writeAscii(36, 'data');
      view.setUint32(40, numSamples, true);
      bytes.fill(128, 44);
      const blob = new Blob([buffer], { type: 'audio/wav' });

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
          for (const storeName of [
            'ebookFiles',
            'ebookMetadata',
            'bookCovers',
            'audiobookMetadata',
          ]) {
            if (!db.objectStoreNames.contains(storeName)) {
              db.createObjectStore(storeName, { keyPath: 'bookId' });
            }
          }
          if (!db.objectStoreNames.contains('audiobookFiles')) {
            const store = db.createObjectStore('audiobookFiles', { keyPath: 'id' });
            store.createIndex('by_bookId', 'bookId', { unique: false });
          }
        };
        openReq.onerror = () => reject(openReq.error);
        openReq.onsuccess = () => {
          const db = openReq.result;
          const tx = db.transaction(
            ['books', 'readingLogs', 'audiobookFiles', 'audiobookMetadata'],
            'readwrite'
          );
          tx.objectStore('books').clear();
          tx.objectStore('books').put(seedBook);
          tx.objectStore('readingLogs').clear();
          for (const log of seedLogs) {
            tx.objectStore('readingLogs').put(log);
          }
          tx.objectStore('audiobookFiles').clear();
          for (const track of seedMeta.tracks) {
            tx.objectStore('audiobookFiles').put({ ...track, blob });
          }
          tx.objectStore('audiobookMetadata').clear();
          tx.objectStore('audiobookMetadata').put(seedMeta);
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
    {
      seedBook: book,
      seedMeta: metadata,
      seedLogs: logs,
      durationSec: trackDuration,
      rate: sampleRate,
    }
  );
  await page.reload();
}

async function readBookFromIdb(page: Page, id: string): Promise<Book | undefined> {
  return page.evaluate(async (bookId) => {
    return new Promise<Book | undefined>((resolve, reject) => {
      const req = indexedDB.open('bookstackDB', 10);
      req.onsuccess = () => {
        const db = req.result;
        const getReq = db.transaction('books', 'readonly').objectStore('books').get(bookId);
        getReq.onsuccess = () => {
          db.close();
          resolve(getReq.result as Book | undefined);
        };
        getReq.onerror = () => {
          db.close();
          reject(getReq.error);
        };
      };
      req.onerror = () => reject(req.error);
    });
  }, id);
}

async function readLogsFromIdb(page: Page, bookId: string): Promise<ReadingLog[]> {
  return page.evaluate(async (id) => {
    return new Promise<ReadingLog[]>((resolve, reject) => {
      const req = indexedDB.open('bookstackDB', 10);
      req.onsuccess = () => {
        const db = req.result;
        const getAllReq = db
          .transaction('readingLogs', 'readonly')
          .objectStore('readingLogs')
          .getAll();
        getAllReq.onsuccess = () => {
          db.close();
          const all = (getAllReq.result as ReadingLog[]) ?? [];
          resolve(all.filter((log) => log.bookId === id));
        };
        getAllReq.onerror = () => {
          db.close();
          reject(getAllReq.error);
        };
      };
      req.onerror = () => reject(req.error);
    });
  }, bookId);
}

test.describe('Phase 34C: UX Polish, Expanded Converter Formats & Hybrid Sync E2E', () => {
  test('renders wider desktop modals, avoids content-visibility jank on /books cards, and stays overflow-free on mobile', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    const book = makeSeedBook();
    await seedBookWithAudiobookAndLogs(page, book, []);

    // Desktop modal widths & /books card scroll fluidity check
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');
    await expect(
      page.locator('app-book-grid-card article, app-book-detailed-card article').first()
    ).toBeVisible();

    const hasContentVisibilityAuto = await page.evaluate(() => {
      const cards = Array.from(
        document.querySelectorAll('app-book-grid-card article, app-book-detailed-card article')
      );
      return cards.some((el) => getComputedStyle(el).contentVisibility === 'auto');
    });
    expect(hasContentVisibilityAuto).toBe(false);

    // BookCreateModal width check (max-w-5xl -> up to 1024px)
    await page.getByTestId('top-header-add-book-btn').click();
    const createPanel = page.getByTestId('create-modal-panel');
    await expect(createPanel).toBeVisible();
    await expect(createPanel).toHaveClass(/max-w-5xl/);
    const createBox = await createPanel.boundingBox();
    expect(createBox?.width ?? 0).toBeGreaterThanOrEqual(850);
    await assertNoHorizontalOverflow(page, 'BookCreateModal @ 1280px');
    await page.keyboard.press('Escape');
    await expect(createPanel).toBeHidden();

    // BookDetailModal width check (max-w-6xl -> up to 1152px)
    await page.goto(`/books?bookId=${book.id}`);
    const detailPanel = page.locator('app-book-detail-modal .modal-panel');
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toHaveClass(/max-w-6xl/);
    const detailBox = await detailPanel.boundingBox();
    expect(detailBox?.width ?? 0).toBeGreaterThanOrEqual(950);
    await assertNoHorizontalOverflow(page, 'BookDetailModal @ 1280px');

    // BookEditModal width check (max-w-5xl)
    await detailPanel
      .getByRole('button', { name: /editar/i })
      .first()
      .click();
    const editPanel = page.getByTestId('edit-modal-panel');
    await expect(editPanel).toBeVisible();
    await expect(editPanel).toHaveClass(/max-w-5xl/);
    await assertNoHorizontalOverflow(page, 'BookEditModal @ 1280px');
    await page.keyboard.press('Escape');

    // Start each mobile session at its target size, independently of desktop transitions.
    for (const vp of [
      { width: 375, height: 812 },
      { width: 320, height: 568 },
    ]) {
      const mobile = await page.context().newPage();
      const mobileErrors = trackRuntimeErrors(mobile);
      try {
        await mobile.setViewportSize(vp);
        await mobile.goto('/books');
        await expect(
          mobile.locator('app-book-grid-card article, app-book-detailed-card article').first()
        ).toBeVisible();
        await assertNoHorizontalOverflow(mobile, `/books @ ${vp.width}px`);
        expect(mobileErrors.consoleErrors).toEqual([]);
        expect(mobileErrors.pageErrors).toEqual([]);
        expect(mobileErrors.cspViolations).toEqual([]);
      } finally {
        await mobile.close();
      }
    }

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.cspViolations).toEqual([]);
  });

  test('renders bottom-anchored converter modal with .fb2, .mobi, and .rtf targets across viewports and completes conversions', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    await importEbookAsNewBook(page, SAMPLE_TXT_PATH, 200);
    await page
      .getByRole('button', { name: /Ver detalles:/i })
      .first()
      .click();
    await expect(page.getByTestId('detail-convert-ebook-btn')).toBeVisible();
    await page.getByTestId('detail-convert-ebook-btn').click();

    const backdrop = page.getByTestId('ebook-converter-modal-backdrop');
    const modal = page.getByTestId('ebook-converter-modal');
    await expect(modal).toBeVisible({ timeout: 15000 });

    // Bottom-anchored on both desktop and mobile
    await expect(backdrop).toHaveClass(/items-end/);
    const desktopModalBox = await modal.boundingBox();
    expect(desktopModalBox).not.toBeNull();
    expect(desktopModalBox!.y + desktopModalBox!.height).toBeGreaterThanOrEqual(795);

    for (const format of ['fb2', 'mobi', 'rtf'] as const) {
      await expect(page.getByTestId(`converter-target-${format}`)).toBeVisible();
    }

    // Mobile overflow & touch target check
    for (const vp of [
      { width: 375, height: 812 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(vp);
      await assertNoHorizontalOverflow(page, `Converter modal @ ${vp.width}px`);
      await assertMinTouchSize(page, '[data-testid="converter-target-fb2"]');
      await assertMinTouchSize(page, '[data-testid="converter-target-mobi"]');
      await assertMinTouchSize(page, '[data-testid="converter-target-rtf"]');
    }

    await page.setViewportSize({ width: 1280, height: 800 });

    // 1. TXT -> FB2 conversion
    await page.getByTestId('converter-target-fb2').click();
    await page.getByTestId('converter-start-btn').click();
    await expect(page.getByTestId('converter-modal-result')).toBeVisible({ timeout: 25000 });
    const fb2DownloadPromise = page.waitForEvent('download');
    await page.getByTestId('converter-download-btn').click();
    const fb2Download = await fb2DownloadPromise;
    expect(fb2Download.suggestedFilename().toLowerCase()).toMatch(/\.fb2$/);
    const fb2Path = await fb2Download.path();
    expect(fb2Path).toBeTruthy();
    if (fb2Path) {
      expect((await stat(fb2Path)).size).toBeGreaterThan(0);
    }

    // 2. TXT -> MOBI conversion
    await page.getByTestId('converter-target-mobi').click();
    await page.getByTestId('converter-start-btn').click();
    await expect(page.getByTestId('converter-modal-result')).toBeVisible({ timeout: 25000 });
    await expect(page.getByTestId('converter-download-btn')).toBeVisible();
    await expect(page.getByTestId('converter-modal-result')).toContainText(/\.mobi/i);

    // 3. TXT -> RTF conversion (download-only notice, no replace button)
    await page.getByTestId('converter-target-rtf').click();
    await page.getByTestId('converter-start-btn').click();
    await expect(page.getByTestId('converter-modal-result')).toBeVisible({ timeout: 25000 });
    await expect(page.getByTestId('converter-rtf-download-only-notice')).toBeVisible();
    await expect(page.getByTestId('converter-replace-btn')).toHaveCount(0);
    await expect(page.getByTestId('converter-download-btn')).toBeVisible();

    await page.getByTestId('converter-modal-close-btn').click();
    await expect(modal).toBeHidden();

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.cspViolations).toEqual([]);
  });

  test('verifies mini-player spacing, feline SVG yarn-ball scrubber, bidirectional hybrid sync, rollback, and activity decimal % badges', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    const todayIso = new Date().toISOString().slice(0, 10);
    const book = makeSeedBook({
      totalPages: 400,
      currentPage: 100, // 25% physical progress
      audiobook: {
        format: 'wav',
        totalDurationSeconds: 120,
        totalSizeBytes: 80088,
        trackCount: 2,
        narrator: 'Scott Brick',
        uploadedAt: '2026-12-25T10:00:00.000Z',
        positionSeconds: 72, // 60% audiobook progress (diverges from 25% physical)
        progressFraction: 0.6,
        playbackRate: 1,
        chaptersCount: 2,
        bookmarksCount: 0,
      },
    });
    const seedLogs: ReadingLog[] = [
      {
        id: 'audio-p34c-1',
        bookId: book.id,
        date: todayIso,
        pagesRead: 0,
        timeSpentMinutes: 18,
        source: 'audiobook',
        progressPercentDelta: 15.25,
        createdAt: `${todayIso}T10:00:00.000Z`,
      },
      {
        id: 'log-p34c-2',
        bookId: book.id,
        date: todayIso,
        pagesRead: 25,
        timeSpentMinutes: 30,
        progressPercentDelta: 6.25,
        createdAt: `${todayIso}T09:00:00.000Z`,
      },
    ];

    await seedBookWithAudiobookAndLogs(page, book, seedLogs, {
      trackDurationSeconds: 60,
      positionSeconds: 72,
    });

    // 1. Open BookDetailModal while diverged (25% physical vs 60% audiobook)
    //    -> bidirectional hybrid sync updates currentPage without inflating logs
    await page.goto(`/books?bookId=${book.id}`);
    await expect(page.getByTestId('detail-hybrid-sync-banner')).toBeVisible();
    await page.getByTestId('detail-hybrid-sync-apply-btn').click();
    await expect(page.getByTestId('detail-hybrid-sync-banner')).toHaveCount(0);

    await expect
      .poll(async () => {
        const updatedBook = await readBookFromIdb(page, book.id);
        return updatedBook?.currentPage;
      })
      .toBe(240);

    const logsAfterSync = await readLogsFromIdb(page, book.id);
    expect(logsAfterSync.length).toBe(2);
    const totalPhysicalPagesLogged = logsAfterSync.reduce((sum, log) => sum + log.pagesRead, 0);
    expect(totalPhysicalPagesLogged).toBe(25);

    // 2. Re-seed diverged state for /listen/:id format sync + rollback + Feline yarn-ball check
    await seedBookWithAudiobookAndLogs(page, book, seedLogs, {
      trackDurationSeconds: 60,
      positionSeconds: 72,
    });

    await page.goto(`/listen/${book.id}`);
    await expect(page.getByTestId('listen-yarn-ball')).toBeVisible();
    await expect(page.locator('[data-testid="listen-yarn-ball"] svg')).toBeVisible();
    await expect(page.getByTestId('listen-elapsed-time')).toContainText('1:12');

    // Hybrid sync prompt offers jump to 25% (0:30)
    await expect(page.getByTestId('listen-format-sync-banner')).toBeVisible();
    await page.getByTestId('listen-format-sync-apply-btn').click();
    await expect(page.getByTestId('listen-format-sync-banner')).toHaveCount(0);
    await expect(page.getByTestId('listen-elapsed-time')).toContainText('0:30');

    // Rollback banner appears and restores 1:12
    await expect(page.getByTestId('listen-revert-sync-btn')).toBeVisible();
    await page.getByTestId('listen-revert-sync-btn').click();
    await expect(page.getByTestId('listen-elapsed-time')).toContainText('1:12');

    // 3. Navigate to / -> Mini-player transport button spacing + Activity badges
    await page.goto('/');
    const miniPlayer = page.getByTestId('audiobook-mini-player');
    await expect(miniPlayer).toBeVisible();

    const skipBackBox = await page.getByTestId('mini-player-skip-back-btn').boundingBox();
    const playPauseBox = await page.getByTestId('mini-player-play-pause-btn').boundingBox();
    const closeBox = await page.getByTestId('mini-player-close-btn').boundingBox();
    expect(skipBackBox).not.toBeNull();
    expect(playPauseBox).not.toBeNull();
    expect(closeBox).not.toBeNull();
    expect(playPauseBox!.x - (skipBackBox!.x + skipBackBox!.width)).toBeGreaterThanOrEqual(4);
    expect(closeBox!.x - (playPauseBox!.x + playPauseBox!.width)).toBeGreaterThanOrEqual(4);

    // Activity feed shows audiobook duration badge + decimal % tramo badges
    await expect(page.getByTestId('recent-activity-audiobook-badge')).toBeVisible();
    await expect(page.getByTestId('recent-activity-audiobook-badge')).toContainText('18');
    const percentBadges = page.getByTestId('recent-activity-percent-badge');
    await expect(percentBadges).toHaveCount(2);
    await expect(percentBadges.nth(0)).toContainText(/15[,.]25%/);
    await expect(percentBadges.nth(1)).toContainText(/6[,.]25%/);

    // 4. Mobile viewport check on / with mini-player & activity feed
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await expect(page.getByTestId('audiobook-mini-player')).toBeVisible();
    await assertNoHorizontalOverflow(page, '/ with mini-player and activity @ 375px');

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.cspViolations).toEqual([]);
  });
});
