import { setTimeout as delay } from 'node:timers/promises';
import { expect, test, type Page } from '@playwright/test';

async function seedCatalog(page: Page): Promise<void> {
  await page.goto('/about');
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase('bookstackDB');
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Database deletion blocked'));
    });
    const canvas = document.createElement('canvas');
    canvas.width = 80;
    canvas.height = 120;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.fillStyle = '#795548';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) => (value ? resolve(value) : reject(new Error('WebP encoding failed'))),
        'image/webp'
      )
    );
    if (blob.type !== 'image/webp') throw new Error('WebP encoding unavailable');
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('bookstackDB', 10);
      request.onupgradeneeded = () => {
        const db = request.result;
        const store = (name: string, keyPath: string, indexes: string[] = []) => {
          const objectStore = db.createObjectStore(name, { keyPath });
          for (const index of indexes) objectStore.createIndex(`by_${index}`, index);
        };
        store('books', 'id', ['status']);
        store('readingLogs', 'id', ['bookId', 'date']);
        store('seriesMetadata', 'id');
        store('ebookFiles', 'bookId');
        store('ebookMetadata', 'bookId');
        store('bookCovers', 'bookId');
        store('readingAnnotations', 'id', ['bookId', 'type']);
        store('metadataCache', 'key', ['expiresAt', 'lastAccessedAt']);
        store('settingsHandles', 'id');
        store('audiobookFiles', 'id', ['bookId']);
        store('audiobookMetadata', 'bookId');
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(['books', 'bookCovers'], 'readwrite');
        for (let i = 0; i < 240; i++) {
          const id = `scroll-book-${i}`;
          tx.objectStore('books').put({
            id,
            title: `Scroll Book ${i}`,
            author: `Author ${i}`,
            totalPages: 300,
            currentPage: 0,
            status: 'pending',
            format: 'Físico',
            genre: ['Fantasía'],
            coverUrl: `idb-cover://${id}`,
            createdAt: '2025-01-01T00:00:00.000Z',
            updatedAt: '2025-01-01T00:00:00.000Z',
            series: {
              id: `saga-${i % 80}`,
              name: `Saga ${i % 80}`,
              volumeNumber: Math.floor(i / 80) + 1,
            },
          });
          tx.objectStore('bookCovers').put({
            bookId: id,
            blob,
            mimeType: 'image/webp',
            sizeBytes: blob.size,
            updatedAt: '2025-01-01T00:00:00.000Z',
          });
        }
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
  });
}

test('measures mounted wheel scrolling and hover recovery in all catalog views', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await seedCatalog(page);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const views = [
    { name: 'Grid', button: 'Vista de cuadrícula', selector: 'app-book-grid-card' },
    { name: 'Detailed', button: 'Vista detallada', selector: 'app-book-detailed-card' },
    { name: 'Compact', button: 'Vista compacta', selector: 'app-book-compact-row' },
    { name: 'Series', button: '', selector: 'app-saga-bento-card' },
  ];
  await page.goto('/books');
  for (const view of views) {
    if (view.name === 'Series') await page.goto('/series');
    else await page.getByRole('button', { name: view.button }).click();
    await expect(page.locator(view.selector).first()).toBeVisible();
    await expect(page.locator(`${view.selector} img[src^="blob:"]`).first()).toBeVisible();
    await page.mouse.move(640, 420);
    await page.waitForTimeout(500);
    // Mount the measured area before recording rather than timing progressive rendering.
    await page.mouse.wheel(0, 640);
    await page.waitForTimeout(500);
    await page.mouse.wheel(0, -640);
    await page.waitForTimeout(500);
    const idleFrameMs = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const times: number[] = [];
          const frame = (time: number) => {
            times.push(time);
            if (times.length < 25) requestAnimationFrame(frame);
            else resolve((times[times.length - 1] - times[0]) / (times.length - 1));
          };
          requestAnimationFrame(frame);
        })
    );
    console.info(`[scroll-perf] ${view.name} idle frame=${idleFrameMs.toFixed(2)}ms`);
    for (const [direction, delta] of [
      ['down', 32],
      ['up', -32],
    ] as const) {
      const startY = await page.evaluate(() => window.scrollY);
      await page.evaluate(() => {
        const state = { lastScroll: 0, released: 0, activated: false, cleanup: () => {} };
        const onScroll = () => {
          state.lastScroll = performance.now();
        };
        const observer = new MutationObserver(() => {
          if (document.documentElement.classList.contains('pawlum-scrolling')) {
            state.activated = true;
          } else if (state.lastScroll) {
            state.released = performance.now();
          }
        });
        window.addEventListener('scroll', onScroll, { passive: true });
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['class'],
        });
        state.cleanup = () => {
          window.removeEventListener('scroll', onScroll);
          observer.disconnect();
        };
        (window as Window & { perfIdle?: typeof state }).perfIdle = state;
      });
      const before = await cdp.send('Performance.getMetrics');
      await page.evaluate(() => {
        const samples: number[] = [];
        (window as Window & { perfRecording?: boolean }).perfRecording = true;
        (window as Window & { perfFrames?: number[] }).perfFrames = samples;
        const tick = (time: number) => {
          samples.push(time);
          if ((window as Window & { perfRecording?: boolean }).perfRecording)
            requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      // Maintain a steady input rate independent of the previous wheel command's latency.
      const wheelStart = performance.now();
      const wheelEvents: Promise<void>[] = [];
      for (let i = 0; i < 20; i++) {
        const remaining = wheelStart + i * 40 - performance.now();
        if (remaining > 0) await delay(remaining);
        wheelEvents.push(page.mouse.wheel(0, delta));
      }
      await Promise.all(wheelEvents);
      await page.waitForFunction(
        (targetY) => Math.abs(window.scrollY - targetY) <= 1,
        startY + delta * 20,
        { timeout: 1_000 }
      );
      const after = await cdp.send('Performance.getMetrics');
      const frames = await page.evaluate(() => {
        (window as Window & { perfRecording?: boolean }).perfRecording = false;
        return (window as Window & { perfFrames?: number[] }).perfFrames ?? [];
      });
      expect(frames.length).toBeGreaterThanOrEqual(20);
      const intervals = frames.slice(1).map((time, index) => time - frames[index]);
      const average = (frames.at(-1)! - frames[0]) / intervals.length;
      const p95 = intervals.sort((a, b) => a - b)[Math.ceil(0.95 * intervals.length) - 1];
      const metric = (name: string) =>
        (after.metrics.find((m) => m.name === name)?.value ?? 0) -
        (before.metrics.find((m) => m.name === name)?.value ?? 0);
      for (const name of ['LayoutCount', 'RecalcStyleCount', 'RecalcStyleDuration']) {
        expect(before.metrics.some((entry) => entry.name === name)).toBe(true);
        expect(after.metrics.some((entry) => entry.name === name)).toBe(true);
      }
      const layouts = metric('LayoutCount');
      const styleCount = metric('RecalcStyleCount');
      const styles = metric('RecalcStyleDuration') * 1000;
      console.info(
        `[scroll-perf] ${view.name} ${direction}: frame=${average.toFixed(2)}ms p95=${p95.toFixed(2)}ms layouts=${layouts} styleCount=${styleCount} recalc=${styles.toFixed(2)}ms`
      );
      expect.soft(average).toBeLessThanOrEqual(18.5);
      expect.soft(layouts).toBeLessThanOrEqual(3);
      expect.soft(styleCount).toBeLessThanOrEqual(25);
      expect.soft(styles).toBeLessThanOrEqual(45);
      // Acknowledging a wheel event can precede its last scroll update. The observer
      // measures release against that update instead of the host-side command.
      await expect(page.locator('html')).not.toHaveClass(/pawlum-scrolling/, { timeout: 1_000 });
      const { idleDelay, activated } = await page.evaluate(() => {
        const state = (
          window as Window & {
            perfIdle?: {
              lastScroll: number;
              released: number;
              activated: boolean;
              cleanup: () => void;
            };
          }
        ).perfIdle;
        if (!state) throw new Error('Missing scroll idle telemetry');
        state.cleanup();
        return { idleDelay: state.released - state.lastScroll, activated: state.activated };
      });
      expect(activated).toBe(true);
      expect(idleDelay).toBeGreaterThan(0);
      expect(idleDelay).toBeLessThanOrEqual(250);
    }
    const card = page.locator(`${view.selector} article`).first();
    await card.scrollIntoViewIfNeeded();
    await expect(page.locator('html')).not.toHaveClass(/pawlum-scrolling/, { timeout: 500 });
    await page.mouse.move(10, 100);
    await page.waitForTimeout(300);
    const colorProperty = view.name === 'Compact' ? 'borderLeftColor' : 'borderTopColor';
    const idleColor = await card.evaluate(
      (element, property) => getComputedStyle(element)[property],
      colorProperty
    );
    await card.hover();
    await expect(card).toHaveClass(/catalog-hover-active/);
    await expect
      .poll(() =>
        card.evaluate((element, property) => getComputedStyle(element)[property], colorProperty)
      )
      .not.toBe(idleColor);
  }
  expect(errors).toEqual([]);
});
