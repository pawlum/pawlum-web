import { expect, Page, test } from '@playwright/test';
import { Book } from '../../src/app/domain/books/models/book.model';

/**
 * Generates a tiny valid mono 8-bit PCM WAV buffer in memory so no binary fixture is committed.
 */
function createSyntheticWavBuffer(durationSeconds = 1, sampleRate = 8000): Buffer {
  const numSamples = Math.max(1, Math.round(durationSeconds * sampleRate));
  const dataSize = numSamples;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate, 28); // byte rate
  buffer.writeUInt16LE(1, 32); // block align
  buffer.writeUInt16LE(8, 34); // bits per sample
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  buffer.fill(128, 44); // silence in unsigned 8-bit PCM

  return buffer;
}

function makeSeedBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'p33a-book-1',
    title: 'Dune',
    author: 'Frank Herbert',
    status: 'reading',
    totalPages: 412,
    currentPage: 120,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-02T10:00:00.000Z',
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

async function assertTouchTargetMinHeight(page: Page, selector: string): Promise<void> {
  const height = await page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const htmlEl = el as HTMLElement;
      return Math.max(htmlEl.offsetHeight, htmlEl.getBoundingClientRect().height);
    });
  expect(height, `Touch target height < 44px for ${selector}`).toBeGreaterThanOrEqual(44);
}

async function seedBook(page: Page, book: Book): Promise<void> {
  await page.goto('/books');
  await page.evaluate(async (item) => {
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
        const tx = db.transaction(['books', 'audiobookFiles', 'audiobookMetadata'], 'readwrite');
        tx.objectStore('books').clear();
        tx.objectStore('books').put(item);
        tx.objectStore('audiobookFiles').clear();
        tx.objectStore('audiobookMetadata').clear();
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
  }, book);
  await page.reload();
}

test.describe('Phase 33A: Audiobook Storage, Attach UI, Portability & Settings', () => {
  test('attaches single-file and multi-track audiobooks with reordering, quota meter, and catalog badge', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    const book = makeSeedBook();
    await seedBook(page, book);

    // Open book detail modal directly via query param
    await page.goto(`/books?bookId=${book.id}`);
    await expect(page.getByTestId('detail-audiobook-section')).toBeVisible();

    // 1. Attach single-file WAV audiobook
    await page.getByTestId('detail-attach-audiobook-btn').click();
    await expect(page.getByRole('dialog')).toBeVisible();

    const fileInput = page.locator('#audiobook-attach-file-input');
    await fileInput.setInputFiles({
      name: 'dune-single.wav',
      mimeType: 'audio/wav',
      buffer: createSyntheticWavBuffer(1),
    });

    await expect(page.getByTestId('audiobook-summary-card')).toBeVisible();
    await expect(page.getByTestId('audiobook-track-row-0')).toBeVisible();
    await page.getByTestId('audiobook-narrator-input').fill('Scott Brick');
    await page.getByTestId('audiobook-attach-confirm').click();

    await expect(page.getByTestId('detail-audiobook-card')).toBeVisible();
    await expect(page.getByTestId('detail-audiobook-format-badge')).toContainText(/wav/i);
    await expect(page.getByTestId('detail-audiobook-card')).toContainText('Scott Brick');

    // Close detail modal and verify Headphones badge on catalog card (default view is 'detailed')
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('detailed-audiobook-badge')).toBeVisible();

    // 2. Replace with multi-track WAV bundle and reorder tracks
    await page.goto(`/books?bookId=${book.id}`);
    await page.getByTestId('detail-replace-audiobook-btn').click();
    await page.getByRole('alertdialog').getByRole('button').last().click();
    await expect(page.locator('#audiobook-attach-file-input')).toBeAttached();
    await page.locator('#audiobook-attach-file-input').setInputFiles([
      {
        name: '01-intro.wav',
        mimeType: 'audio/wav',
        buffer: createSyntheticWavBuffer(1),
      },
      {
        name: '02-arrakis.wav',
        mimeType: 'audio/wav',
        buffer: createSyntheticWavBuffer(1),
      },
    ]);

    await expect(page.getByTestId('audiobook-track-row-0')).toContainText('01-intro');
    await expect(page.getByTestId('audiobook-track-row-1')).toContainText('02-arrakis');

    // Move second track up
    await page.getByTestId('audiobook-track-up-1').click();
    await expect(page.getByTestId('audiobook-track-row-0')).toContainText('02-arrakis');

    // Verify quota meter when navigator.storage.estimate returns quota
    const quotaVisible = await page.getByTestId('audiobook-quota-meter').isVisible();
    if (quotaVisible) {
      await expect(page.getByTestId('audiobook-quota-meter')).toContainText(/\d/);
    }

    await page.getByTestId('audiobook-attach-confirm').click();
    await expect(page.getByTestId('detail-audiobook-card')).toContainText('2');

    // Verify physical totalPages is never overwritten
    const storedBook = await page.evaluate(async (id) => {
      return new Promise<Book | undefined>((resolve, reject) => {
        const req = indexedDB.open('bookstackDB', 10);
        req.onsuccess = () => {
          const db = req.result;
          const getReq = db.transaction('books', 'readonly').objectStore('books').get(id);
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
    }, book.id);
    expect(storedBook?.totalPages).toBe(412);

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.cspViolations).toEqual([]);
  });

  test('verifies symmetric mobile buttons, zero overflow, and touch targets across viewports', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    const book = makeSeedBook();
    await seedBook(page, book);

    // Attach audio first at desktop viewport
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/books?bookId=${book.id}`);
    await page.getByTestId('detail-attach-audiobook-btn').click();
    await page.locator('#audiobook-attach-file-input').setInputFiles({
      name: 'dune.wav',
      mimeType: 'audio/wav',
      buffer: createSyntheticWavBuffer(1),
    });
    await page.getByTestId('audiobook-attach-confirm').click();
    await expect(page.getByTestId('detail-audiobook-card')).toBeVisible();

    for (const width of [320, 375, 412, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/books?bookId=${book.id}`);
      await expect(page.getByTestId('detail-audiobook-actions')).toBeVisible();
      await assertNoHorizontalOverflow(page, `BookDetailModal @ ${width}px`);
      await assertTouchTargetMinHeight(page, '[data-testid="detail-replace-audiobook-btn"]');
      await assertTouchTargetMinHeight(page, '[data-testid="detail-remove-audiobook-btn"]');

      // Check symmetry on mobile widths
      if (width <= 412) {
        const replaceBox = await page.getByTestId('detail-replace-audiobook-btn').boundingBox();
        const removeBox = await page.getByTestId('detail-remove-audiobook-btn').boundingBox();
        expect(Math.abs(replaceBox!.width - removeBox!.width)).toBeLessThanOrEqual(2);
      }

      // Open BookEditModal and check audiobook section layout & overflow
      await page.locator('[data-testid="detail-secondary-actions"] button').first().click();
      await expect(page.getByTestId('edit-audiobook-section')).toBeVisible();
      await assertNoHorizontalOverflow(page, `BookEditModal @ ${width}px`);
      await assertTouchTargetMinHeight(page, '[data-testid="edit-replace-audiobook-btn"]');
      await assertTouchTargetMinHeight(page, '[data-testid="edit-remove-audiobook-btn"]');
      await page.keyboard.press('Escape');
    }

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.cspViolations).toEqual([]);
  });

  test('persists audiobook playback settings, supports search, and manages audio storage & portability defaults', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    const book = makeSeedBook();
    await seedBook(page, book);

    // Attach audio so storage manager shows a real row
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/books?bookId=${book.id}`);
    await page.getByTestId('detail-attach-audiobook-btn').click();
    await page.locator('#audiobook-attach-file-input').setInputFiles({
      name: 'dune.wav',
      mimeType: 'audio/wav',
      buffer: createSyntheticWavBuffer(1),
    });
    await page.getByTestId('audiobook-attach-confirm').click();
    await expect(page.getByTestId('detail-audiobook-card')).toBeVisible();

    // 1. Settings -> Catalog & Reading: audiobook playback preferences persistence
    await page.goto('/settings?tab=catalog');
    const audioSection = page.locator('[data-setting-id="pref-audiobook-playback"]');
    await expect(audioSection).toBeVisible();

    const speedRange = page.getByTestId('audiobook-default-speed-range');
    await speedRange.fill('1.75');
    await speedRange.dispatchEvent('input');
    await expect(page.getByTestId('audiobook-default-speed-value')).toContainText('1.75');

    await page.getByTestId('toggle-audiobook-auto-log-sessions').click();
    await expect(page.getByTestId('toggle-audiobook-auto-log-sessions')).toHaveAttribute(
      'aria-checked',
      'false'
    );

    await page.reload();
    await expect(page.getByTestId('audiobook-default-speed-value')).toContainText('1.75');
    await expect(page.getByTestId('toggle-audiobook-auto-log-sessions')).toHaveAttribute(
      'aria-checked',
      'false'
    );

    // 2. Settings search discoverability (ES + EN)
    const searchInput = page.getByTestId('settings-search-input');
    for (const query of ['audiobook', 'audiolibro', 'sleep timer', 'playback speed']) {
      await searchInput.fill(query);
      await expect(page.getByTestId('settings-search-result-audiobook-playback')).toBeVisible();
    }

    // 3. Settings -> Data: default opt-in ZIP toggle OFF + storage manager delete audio only
    await page.goto('/settings?tab=data');
    const includeAudioToggle = page.getByTestId('include-audiobooks-in-zip-toggle');
    await expect(includeAudioToggle).toBeVisible();
    await expect(includeAudioToggle).toHaveAttribute('aria-checked', 'false');

    // Expand audiobook storage manager & inspect row
    await expect(page.getByTestId('audiobook-manager-count')).toContainText('1');
    await page.getByTestId('toggle-audiobook-manager-btn').click();
    await expect(page.getByTestId(`audiobook-storage-row-${book.id}`)).toBeVisible();

    // Check responsive overflow across key viewports on /settings?tab=data and /settings?tab=catalog
    for (const width of [320, 375, 412, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await assertNoHorizontalOverflow(page, `/settings?tab=data @ ${width}px`);
    }
    await page.goto('/settings?tab=catalog');
    for (const width of [320, 375, 412, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await assertNoHorizontalOverflow(page, `/settings?tab=catalog @ ${width}px`);
    }

    // Delete audio files only and confirm book remains intact
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings?tab=data');
    await page.getByTestId('toggle-audiobook-manager-btn').click();
    await page.getByTestId(`delete-audiobook-file-${book.id}`).click();
    await page.getByRole('alertdialog').getByRole('button').last().click();

    await expect(page.getByTestId('audiobook-delete-feedback')).toBeVisible();
    await expect(page.getByTestId('audiobook-manager-empty')).toBeVisible();
    await expect(page.getByTestId('audiobook-manager-count')).toContainText('0');

    // Book remains in catalog without headphones badge
    await page.goto(`/books?bookId=${book.id}`);
    await expect(page.getByTestId('detail-audiobook-card')).toHaveCount(0);
    await expect(page.getByTestId('detail-attach-audiobook-btn')).toBeVisible();

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.cspViolations).toEqual([]);
  });
});
