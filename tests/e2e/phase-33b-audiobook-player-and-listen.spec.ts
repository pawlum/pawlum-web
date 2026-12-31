import { expect, Page, test } from '@playwright/test';
import { Book, ReadingLog } from '../../src/app/domain/books/models/book.model';
import { AudiobookMetadataRecord } from '../../src/app/domain/books/models/audiobook.model';

function makeSeedBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'p33b-book-1',
    title: 'Dune',
    author: 'Frank Herbert',
    status: 'reading',
    totalPages: 412,
    currentPage: 0,
    audiobook: {
      format: 'wav',
      totalDurationSeconds: 120,
      totalSizeBytes: 80088,
      trackCount: 2,
      narrator: 'Scott Brick',
      uploadedAt: '2026-12-25T10:00:00.000Z',
      positionSeconds: 0,
      playbackRate: 1,
      chaptersCount: 2,
      bookmarksCount: 0,
    },
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-12-25T10:00:00.000Z',
    ...overrides,
  };
}

function trackRuntimeErrors(page: Page): {
  consoleErrors: string[];
  pageErrors: string[];
  cspViolations: string[];
} {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const cspViolations: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error' || (msg.type() === 'warning' && /NG0953/.test(msg.text()))) {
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

async function assertTouchTargetMinSize(page: Page, selector: string): Promise<void> {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, `Missing bounding box for ${selector}`).not.toBeNull();
  expect(box!.height, `Touch target height < 44px for ${selector}`).toBeGreaterThanOrEqual(44);
  expect(box!.width, `Touch target width < 44px for ${selector}`).toBeGreaterThanOrEqual(44);
}

async function seedBookWithAudiobook(
  page: Page,
  book: Book,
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
    positionSeconds: options?.positionSeconds ?? 0,
    playbackRate: 1,
    bookmarks: [],
    uploadedAt: '2026-12-25T10:00:00.000Z',
    updatedAt: '2026-12-25T10:00:00.000Z',
  };

  await page.goto('/books');
  await page.evaluate(
    async ({ seedBook, seedMeta, durationSec, rate }) => {
      localStorage.removeItem('pawlum_audiobook_player_state');
      // Build a valid mono 8-bit PCM WAV Blob directly inside the browser context.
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
    { seedBook: book, seedMeta: metadata, durationSec: trackDuration, rate: sampleRate }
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

test.describe('Phase 33B: Audiobook Background Player, Mini-Player, /listen/:id & Session Sync', () => {
  test('launches /listen/:id from BookDetailModal and CurrentlyReadingHero and drives player controls', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    const book = makeSeedBook({
      ebook: {
        format: 'epub',
        fileName: 'dune.epub',
        sizeBytes: 2048,
        uploadedAt: '2026-12-25T10:00:00.000Z',
        progressFraction: 0.5,
      },
    });
    await seedBookWithAudiobook(page, book, { trackDurationSeconds: 60, positionSeconds: 0 });

    // 1. Launch from BookDetailModal
    await page.goto(`/books?bookId=${book.id}`);
    await page.getByTestId('detail-listen-audiobook-cta').click();
    await expect(page).toHaveURL(new RegExp(`/listen/${book.id}`));
    await expect(page.getByTestId('listen-page')).toBeVisible();
    await expect(page.getByTestId('listen-book-title')).toContainText('Dune');

    // Immersive shell hidden
    await expect(page.locator('app-sidebar')).toHaveCount(0);
    await expect(page.locator('app-bottom-nav')).toHaveCount(0);
    await expect(page.getByTestId('audiobook-mini-player')).toHaveCount(0);
    await expect(page.getByTestId('reading-familiar-desktop')).toHaveCount(0);
    await expect(page.getByTestId('reading-familiar-mobile')).toHaveCount(0);

    // Feline yarn ball motif visible by default
    await expect(page.getByTestId('listen-yarn-ball')).toBeVisible();

    // 2. One-click eBook -> Audiobook format sync prompt (50% delta > 2%)
    await expect(page.getByTestId('listen-format-sync-banner')).toBeVisible();
    await expect(page.getByTestId('listen-format-sync-banner')).toContainText('50%');
    await page.getByTestId('listen-format-sync-apply-btn').click();
    await expect(page.getByTestId('listen-format-sync-banner')).toHaveCount(0);
    await expect(page.getByTestId('listen-elapsed-time')).toContainText('1:00');

    // 3. Play, pause, skip controls
    await page.getByTestId('listen-play-pause-btn').click();
    await expect(page.getByTestId('listen-play-pause-btn')).toHaveAttribute(
      'aria-label',
      /pausar|pause/i
    );
    await page.getByTestId('listen-play-pause-btn').click();
    await expect(page.getByTestId('listen-play-pause-btn')).toHaveAttribute(
      'aria-label',
      /reproducir|play/i
    );
    await page.getByTestId('listen-skip-back-btn').click();
    await expect(page.getByTestId('listen-elapsed-time')).toContainText('0:45');
    await page.getByTestId('listen-skip-forward-btn').click();
    await expect(page.getByTestId('listen-elapsed-time')).toContainText('1:15');

    // 4. Speed sheet
    await page.getByTestId('listen-speed-btn').click();
    await expect(page.getByTestId('audiobook-speed-sheet')).toBeVisible();
    await page.getByTestId('speed-preset-1.5').click();
    await expect(page.getByTestId('speed-current-value')).toContainText('1.5×');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('listen-speed-btn')).toContainText('1.5×');

    // 5. Sleep timer sheet (selecting a preset activates and auto-closes the sheet)
    await page.getByTestId('listen-sleep-btn').click();
    await expect(page.getByTestId('audiobook-sleep-timer-sheet')).toBeVisible();
    await page.getByTestId('sleep-preset-15').click();
    await expect(page.getByTestId('audiobook-sleep-timer-sheet')).toHaveCount(0);
    await expect(page.getByTestId('listen-sleep-badge')).toBeVisible();

    // Reopen sheet via badge to verify active banner and cancel timer
    await page.getByTestId('listen-sleep-badge').click();
    await expect(page.getByTestId('sleep-timer-active-banner')).toBeVisible();
    await page.getByTestId('sleep-timer-cancel-btn').click();
    await expect(page.getByTestId('listen-sleep-badge')).toHaveCount(0);

    // 6. Chapters drawer
    await page.getByTestId('listen-chapters-btn').click();
    await expect(page.getByTestId('audiobook-chapters-drawer')).toBeVisible();
    await page.getByTestId('chapter-item-0').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('listen-elapsed-time')).toContainText('0:00');
    await expect(page.getByTestId('listen-active-chapter')).toContainText('Chapter 1');

    // 7. Bookmarks drawer (add, jump, delete)
    await page.getByTestId('listen-bookmarks-btn').click();
    await expect(page.getByTestId('audiobook-bookmarks-drawer')).toBeVisible();
    await page.locator('#audiobook-bookmark-label').fill('Gom Jabbar');
    await page.getByTestId('bookmark-add-submit-btn').click();
    await expect(page.getByTestId('audiobook-bookmarks-drawer')).toContainText('Gom Jabbar');
    await page.keyboard.press('Escape');

    // Move forward, then jump back via bookmark
    await page.getByTestId('listen-skip-forward-btn').click();
    await expect(page.getByTestId('listen-elapsed-time')).toContainText('0:30');
    await page.getByTestId('listen-bookmarks-btn').click();
    await page.locator('[data-testid^="bookmark-jump-"]').first().click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('listen-elapsed-time')).toContainText('0:00');

    await page.getByTestId('listen-bookmarks-btn').click();
    await page.locator('[data-testid^="bookmark-delete-"]').first().click();
    await expect(page.getByTestId('audiobook-bookmarks-drawer')).not.toContainText('Gom Jabbar');
    await page.keyboard.press('Escape');

    // 8. Navigate to / and relaunch from CurrentlyReadingHero
    await page.goto('/');
    await expect(page.getByTestId('audiobook-mini-player')).toBeVisible();
    await page.getByTestId('hero-listen-audiobook-cta').click();
    await expect(page).toHaveURL(new RegExp(`/listen/${book.id}`));

    // Confirm Book.totalPages was never mutated
    const storedBook = await readBookFromIdb(page, book.id);
    expect(storedBook?.totalPages).toBe(412);

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.cspViolations).toEqual([]);
  });

  test('persists mini-player across routes, hides on immersive routes, avoids familiar overlap, and stays responsive', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const errors = trackRuntimeErrors(page);
    const book = makeSeedBook();
    await seedBookWithAudiobook(page, book, { trackDurationSeconds: 10, positionSeconds: 0 });

    // Open /listen/:id to initialize active session
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/listen/${book.id}`);
    await expect(page.getByTestId('listen-book-title')).toContainText('Dune');

    // Navigate to / and /books -> mini-player persists across routes
    await page.goto('/');
    await expect(page.getByTestId('audiobook-mini-player')).toBeVisible();
    await page.goto('/books');
    await expect(page.getByTestId('audiobook-mini-player')).toBeVisible();

    // Check desktop familiar does not overlap mini-player
    const desktopFamiliar = page.getByTestId('reading-familiar-desktop');
    if (await desktopFamiliar.isVisible()) {
      const miniBox = await page.getByTestId('audiobook-mini-player').boundingBox();
      const famBox = await desktopFamiliar.boundingBox();
      if (miniBox && famBox) {
        const overlapsX =
          miniBox.x < famBox.x + famBox.width && miniBox.x + miniBox.width > famBox.x;
        const overlapsY =
          miniBox.y < famBox.y + famBox.height && miniBox.y + miniBox.height > famBox.y;
        expect(overlapsX && overlapsY, 'Mini-player overlaps desktop reading familiar').toBe(false);
      }
    }

    // Mini-player hides on immersive /reader/:id and /listen/:id
    await page.goto(`/reader/${book.id}`);
    await expect(page.getByTestId('audiobook-mini-player')).toHaveCount(0);
    await page.goto(`/listen/${book.id}`);
    await expect(page.getByTestId('audiobook-mini-player')).toHaveCount(0);

    // Responsive zero-overflow, 100dvh, and >= 44x44px touch targets
    for (const width of [320, 375, 412, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/listen/${book.id}`);
      await expect(page.getByTestId('listen-play-pause-btn')).toBeVisible();
      await assertNoHorizontalOverflow(page, `/listen/${book.id} @ ${width}px`);

      const pageHeight = await page
        .getByTestId('listen-page')
        .evaluate((el) => Math.round(el.getBoundingClientRect().height));
      expect(pageHeight, `/listen/:id should fill 100dvh @ ${width}px`).toBeGreaterThanOrEqual(840);

      for (const selector of [
        '[data-testid="listen-back-btn"]',
        '[data-testid="listen-play-pause-btn"]',
        '[data-testid="listen-skip-back-btn"]',
        '[data-testid="listen-skip-forward-btn"]',
        '[data-testid="listen-speed-btn"]',
        '[data-testid="listen-sleep-btn"]',
        '[data-testid="listen-chapters-btn"]',
        '[data-testid="listen-bookmarks-btn"]',
      ]) {
        await assertTouchTargetMinSize(page, selector);
      }

      // Check mini-player on / across viewports
      await page.goto('/');
      await expect(page.getByTestId('audiobook-mini-player')).toBeVisible();
      await assertNoHorizontalOverflow(page, `/ with mini-player @ ${width}px`);
      await assertTouchTargetMinSize(page, '[data-testid="mini-player-play-pause-btn"]');
      await assertTouchTargetMinSize(page, '[data-testid="mini-player-close-btn"]');

      // On mobile (< 768px), mobile reading familiar hides when overlay above (mini-player) is active
      if (width < 768) {
        await expect(page.getByTestId('reading-familiar-mobile')).toHaveCount(0);
        const miniBox = await page.getByTestId('audiobook-mini-player').boundingBox();
        const navBox = await page.locator('app-bottom-nav nav').first().boundingBox();
        if (miniBox && navBox) {
          expect(
            miniBox.y + miniBox.height,
            `Mini-player must clear BottomNav @ ${width}px`
          ).toBeLessThanOrEqual(navBox.y + 1);
        }
      }
    }

    // Closing mini-player removes it cleanly
    await page.getByTestId('mini-player-close-btn').click();
    await expect(page.getByTestId('audiobook-mini-player')).toHaveCount(0);

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.cspViolations).toEqual([]);
  });

  test('records an automatic ReadingLog entry after active listening duration passes 1 minute', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    const book = makeSeedBook({ status: 'pending', totalPages: 412, currentPage: 0 });
    await seedBookWithAudiobook(page, book, { trackDurationSeconds: 180, positionSeconds: 0 });

    await page.clock.install();
    await page.goto(`/listen/${book.id}`);
    await expect(page.getByTestId('listen-play-pause-btn')).toBeVisible();

    await page.getByTestId('listen-play-pause-btn').click();
    await expect(page.getByTestId('listen-play-pause-btn')).toHaveAttribute(
      'aria-label',
      /pausar|pause/i
    );
    await page.clock.fastForward(125_000);
    await page.getByTestId('listen-play-pause-btn').click();

    await expect
      .poll(async () => {
        const logs = await readLogsFromIdb(page, book.id);
        return logs[0]?.timeSpentMinutes ?? 0;
      })
      .toBeGreaterThanOrEqual(2);

    await expect
      .poll(async () => {
        const updatedBook = await readBookFromIdb(page, book.id);
        return { totalPages: updatedBook?.totalPages, status: updatedBook?.status };
      })
      .toEqual({ totalPages: 412, status: 'reading' });

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.cspViolations).toEqual([]);
  });
});
