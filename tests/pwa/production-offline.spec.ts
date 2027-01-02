import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { expect, test as baseTest } from '@playwright/test';

const test = baseTest.extend({
  context: async ({ browserName, playwright, viewport }, use) => {
    // Match an installed PWA's persistent IndexedDB, including Blob/File records.
    const profile = await mkdtemp(join(tmpdir(), 'pawlum-pwa-'));
    try {
      const context = await playwright[browserName].launchPersistentContext(profile, { viewport });
      try {
        await use(context);
      } finally {
        await context.close();
      }
    } finally {
      await rm(profile, { recursive: true, force: true });
    }
  },
});

const prefix = '/pawlum-web/';
const root = resolve('dist/pwa-smoke/browser');
const types: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.mjs': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};
const versionMeta = 'meta[name="pwa-smoke-version"]';
const profileConnection = process.env['PWA_PROFILE_CONNECTION'] === '1';

interface BuildManifest {
  index: string;
  hashTable: Record<string, string>;
  assetGroups: { name: string; urls: string[] }[];
}

test('installs, reloads offline, opens a new route and upgrades the cached production app', async ({
  browserName,
  context,
  page,
}) => {
  const index = await readFile(resolve(root, 'index.html'), 'utf8');
  const manifest = JSON.parse(await readFile(resolve(root, 'ngsw.json'), 'utf8')) as BuildManifest;
  const assets = manifest.assetGroups.find((group) => group.name === 'app')!.urls;
  const payloads = new Map(
    await Promise.all(
      assets.map(async (url) => {
        const file = await readFile(resolve(root, url.slice(prefix.length)));
        return [url, gzipSync(file)] as const;
      })
    )
  );
  const downloadBytes = Array.from(payloads.values()).reduce((size, data) => size + data.length, 0);
  let linkAvailableAt = 0;
  let version = 1;
  let disconnected = false;
  const server = createServer(async (req, res) => {
    if (disconnected) {
      res.destroy();
      return;
    }
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    const relative = pathname.slice(prefix.length);
    const file = resolve(root, relative);
    if (!pathname.startsWith(prefix) || (file !== root && !file.startsWith(root + sep))) {
      res.writeHead(404).end();
      return;
    }

    // Two releases of the same artifact with a visible cache identity. Keep the
    // generated manifest valid so Angular must install the new version normally.
    const html = index.replace(
      '</head>',
      `<meta name="pwa-smoke-version" content="${version}"></head>`
    );
    if (relative === 'ngsw.json') {
      const hash = createHash('sha1').update(html).digest('hex');
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
      res.end(
        JSON.stringify({
          ...manifest,
          hashTable: { ...manifest.hashTable, [manifest.index]: hash },
        })
      );
      return;
    }
    if (!extname(file) || relative === 'index.html') {
      res.writeHead(relative && relative !== 'index.html' ? 404 : 200, {
        'Content-Type': 'text/html',
      });
      res.end(html);
      return;
    }
    try {
      const contentType = types[extname(file)] ?? 'application/octet-stream';
      const zipped = profileConnection && payloads.get(pathname);
      if (zipped) {
        // Model one shared 10 Mbps link and 80 ms request latency, including SW fetches.
        linkAvailableAt = Math.max(Date.now() + 80, linkAvailableAt) + zipped.length / 1_250;
        await new Promise((ready) => setTimeout(ready, linkAvailableAt - Date.now()));
        res.writeHead(200, { 'Content-Type': contentType, 'Content-Encoding': 'gzip' });
        res.end(zipped);
      } else {
        const data = await readFile(file);
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(data);
      }
    } catch {
      res.destroy();
    }
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const base = origin + prefix;
  const errors: string[] = [];
  let stage = 'initial load';
  page.on('pageerror', (error) =>
    errors.push(`${stage} (${page.url()}): ${error.stack ?? error.message}`)
  );
  page.on('requestfailed', (request) => {
    if (request.url().startsWith(base) && request.resourceType() === 'script') {
      errors.push(`${stage} (${page.url()}): ${request.url()} ${request.failure()?.errorText}`);
    }
  });
  page.on('console', (message) => {
    if (message.type() === 'error' || message.text().includes('standardFontDataUrl')) {
      errors.push(`${stage} (${page.url()}): ${message.text()} (${message.location().url})`);
    }
  });

  try {
    const installedAt = Date.now();
    await page.goto(base);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator(versionMeta)).toHaveAttribute('content', '1');
    await expect
      .poll(
        () =>
          page.evaluate(
            async ({ scope, count }) => {
              if (!navigator.serviceWorker.controller) return 'uncontrolled';
              const cache = (await caches.keys()).find((key) => key.endsWith(':assets:app:cache'));
              if (!cache) return 'precache pending';
              const cached = (await (await caches.open(cache)).keys()).length;
              if (cached < count) return `precache ${cached}/${count}`;
              const response = await fetch(scope + 'ngsw/state');
              return (await response.text()).split('\n').slice(0, 12).join('\n');
            },
            { scope: prefix, count: assets.length }
          ),
        { timeout: 35_000 }
      )
      .toContain('Driver state: NORMAL');
    const network = profileConnection ? '10 Mbps / 80 ms' : 'local';
    console.info(
      `[${browserName}] shell cached in ${Date.now() - installedAt} ms (${network}, ${assets.length} files, ${(downloadBytes / 1000).toFixed(0)} kB gzip)`
    );

    if (browserName === 'chromium') {
      const cdp = await context.newCDPSession(page);
      const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
      expect(installabilityErrors).toEqual([]);
      await cdp.detach();
    }

    await expect(page.locator('app-dashboard-page h1')).toBeVisible();
    await page.waitForLoadState('networkidle');
    stage = 'offline reload';
    disconnected = true;
    const reload = await page.reload();
    expect(reload?.status()).toBe(200);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator(versionMeta)).toHaveAttribute('content', '1');
    // Load a font from a different theme for the first time while disconnected.
    expect(
      await page.evaluate(
        async () => (await document.fonts.load('400 16px "Newsreader Variable"')).length
      )
    ).toBeGreaterThan(0);
    await expect(page.locator('app-dashboard-page h1')).toBeVisible();
    await page.waitForLoadState('networkidle');
    stage = 'first offline catalog and PDF';
    const firstVisit = await page.goto(base + 'books');
    expect(firstVisit?.status()).toBe(200);
    await expect(page.getByTestId('top-header-add-book-btn')).toBeVisible();
    // This profile has never opened the PDF reader or downloaded its worker.
    await page.getByTestId('top-header-add-book-btn').click();
    await page.getByTestId('create-import-ebook-btn').click();
    const attach = page.locator('app-ebook-attach-modal [role="dialog"]');
    await attach
      .locator('input[type="file"]')
      .setInputFiles(resolve('tests/e2e/fixtures/sample-book.pdf'));
    await expect(attach.getByTestId('ebook-selected-summary')).toBeVisible();
    await attach.getByTestId('ebook-attach-confirm').click();
    const bookTitle = 'Offline PDF';
    await page.locator('#create-book-title').fill(bookTitle);
    await page.locator('#create-book-author').fill('Pawlum');
    await page.getByRole('button', { name: 'Añadir libro', exact: true }).click();
    await expect(page.locator('#create-modal-title')).toBeHidden();
    await page
      .getByRole('button', { name: `Ver detalles: ${bookTitle}`, exact: true })
      .first()
      .click();
    await page.getByTestId('detail-read-ebook-cta').click();
    const canvas = page.getByTestId('pdf-reader-canvas');
    await expect(canvas).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(() => canvas.evaluate((el: HTMLCanvasElement) => el.width))
      .toBeGreaterThan(300);
    await expect(page.getByTestId('pdf-reader-text-layer')).toContainText(
      'Bienvenido al lector PDF'
    );

    stage = 'update';
    disconnected = false;
    version = 2;
    // Trigger Angular's normal navigation-driven version check from a second tab.
    const secondTab = await context.newPage();
    await secondTab.goto(base);
    await expect(page.getByTestId('pwa-update-banner')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(versionMeta)).toHaveAttribute('content', '1');
    await page.getByTestId('pwa-update-reload-btn').click();
    await expect(page.locator(versionMeta)).toHaveAttribute('content', '2');
    await secondTab.close();
    await expect(page.getByTestId('pdf-reader-canvas')).toBeVisible();
    await page.waitForLoadState('networkidle');

    stage = 'offline after update';
    disconnected = true;
    await page.goto(base + 'settings');
    await expect(page.getByTestId('settings-search-input')).toBeVisible();
    await expect(page.locator(versionMeta)).toHaveAttribute('content', '2');
    await page.waitForLoadState('networkidle');
    await page.goto(base + 'books');
    await expect(
      page.getByRole('button', { name: `Ver detalles: ${bookTitle}`, exact: true }).first()
    ).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((closed) => server.close(() => closed()));
  }
});
