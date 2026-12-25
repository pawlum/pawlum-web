import { readFileSync } from 'node:fs';
import { expect, Page, test } from '@playwright/test';
import { Book } from '../../src/app/domain/books/models/book.model';

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth > doc.clientWidth;
  });
  expect(overflow).toBe(false);
}

async function seedBooksAndOpenDataTab(page: Page, books: Book[] = []): Promise<void> {
  await page.goto('/settings?tab=data');
  await page.evaluate(async (bookList) => {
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
          tx.objectStore('readingLogs').clear();
        }
        if (db.objectStoreNames.contains('seriesMetadata')) {
          tx.objectStore('seriesMetadata').clear();
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
    });
  }, books);
  await page.reload();
  await expect(page.getByTestId('export-zip-btn')).toBeVisible();
}

test.describe('Phase 27A: Portability Studio & External Migration', () => {
  test('renders symmetrical export/import cards on desktop, collapsible secondary formats, and zero overflow on mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedBooksAndOpenDataTab(page, []);

    // Primary ZIP actions are visible by default; secondary formats are collapsed
    await expect(page.getByTestId('export-zip-with-ebooks-btn')).toBeVisible();
    await expect(page.getByTestId('export-zip-btn')).toBeVisible();
    await expect(page.getByTestId('export-json-btn')).toBeHidden();
    await expect(page.getByTestId('export-json-light-btn')).toBeHidden();
    await expect(page.getByTestId('export-csv-btn')).toBeHidden();
    await expect(page.getByTestId('export-ebook-library-btn')).toBeHidden();

    // 2-row spacious full-width layout on desktop (Export above, Import below)
    const exportBox = await page.locator('app-backup-export-panel > div').boundingBox();
    const importBox = await page.locator('app-backup-import-panel > div').boundingBox();
    expect(exportBox).toBeTruthy();
    expect(importBox).toBeTruthy();
    expect(importBox!.y).toBeGreaterThan(exportBox!.y);
    expect(Math.abs(exportBox!.width - importBox!.width)).toBeLessThanOrEqual(4);

    // Expanding secondary disclosure reveals secondary export formats
    const toggleBtn = page.getByTestId('toggle-more-export-options-btn');
    await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    await toggleBtn.click();
    await expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('export-json-btn')).toBeVisible();
    await expect(page.getByTestId('export-json-light-btn')).toBeVisible();
    await expect(page.getByTestId('export-csv-btn')).toBeVisible();
    await expect(page.getByTestId('export-ebook-library-btn')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Mobile 375px stacks cleanly with zero horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileExportBox = await page.locator('app-backup-export-panel > div').boundingBox();
    const mobileImportBox = await page.locator('app-backup-import-panel > div').boundingBox();
    expect(mobileExportBox).toBeTruthy();
    expect(mobileImportBox).toBeTruthy();
    expect(mobileImportBox!.y).toBeGreaterThan(mobileExportBox!.y);
    await expect(page.getByTestId('external-migration-section')).toBeVisible();
    await expect(page.getByTestId('import-source-goodreads-btn')).toBeVisible();
    await expect(page.getByTestId('import-source-storygraph-btn')).toBeVisible();
    await expect(page.getByTestId('import-source-calibre-btn')).toBeVisible();
    await expect(page.getByTestId('export-goodreads-csv-btn')).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test('imports Goodreads CSV with ISBN wrappers, StoryGraph CSV, and Calibre CSV via external triggers', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedBooksAndOpenDataTab(page, []);

    // 1. Goodreads CSV import via 1-click source trigger
    const goodreadsCsv = [
      'Book Id,Title,Author,ISBN,ISBN13,My Rating,Publisher,Number of Pages,Year Published,Date Read,Exclusive Shelf,My Review',
      '1001,"Dune","Frank Herbert","=""0441172717""","=""9780441172719""",5,"Ace",688,1965,2026/02/10,read,"Desert masterpiece"',
    ].join('\n');

    const [goodreadsChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByTestId('import-source-goodreads-btn').click(),
    ]);
    await goodreadsChooser.setFiles({
      name: 'goodreads_library_export.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(goodreadsCsv, 'utf8'),
    });

    await expect(page.getByTestId('import-preview-panel')).toBeVisible();
    await expect(page.getByTestId('import-preview-source-preset')).toContainText('Goodreads CSV');
    await page.getByTestId('confirm-import-btn').click();
    await expect(page.getByTestId('import-preview-panel')).toBeHidden();

    // 2. StoryGraph CSV import via 1-click source trigger
    const storygraphCsv = [
      'Title,Authors,Contributors,ISBN/UID,Format,Read Status,Date Added,Last Date Read,Dates Read,Read Count,Moods,Pace,Character- or Plot-Driven?,Strong Character Development?,Loveable Characters?,Diverse Characters?,Flawed Characters?,Star Rating,Review,Content Warnings,Content Warning Description,Tags,Owned?',
      '"Piranesi","Susanna Clarke","","9781635575637","paperback","to-read","2026-03-01","","","","mysterious, atmospheric","medium","","","","","","4.5","","","", "fantasy, standalone","Yes"',
    ].join('\n');

    const [storygraphChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByTestId('import-source-storygraph-btn').click(),
    ]);
    await storygraphChooser.setFiles({
      name: 'storygraph_export.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(storygraphCsv, 'utf8'),
    });

    await expect(page.getByTestId('import-preview-panel')).toBeVisible();
    await expect(page.getByTestId('import-preview-source-preset')).toContainText(
      'The StoryGraph CSV'
    );
    await page.getByTestId('confirm-import-btn').click();
    await expect(page.getByTestId('import-preview-panel')).toBeHidden();

    // 3. Calibre CSV import via 1-click source trigger
    const calibreCsv = [
      'title,title_sort,authors,author_sort,series,series_index,publisher,isbn,tags,rating,comments,uuid',
      '"Mistborn: The Final Empire","Mistborn: The Final Empire","Brandon Sanderson","Sanderson, Brandon","Mistborn",1,"Tor Books","9780765350381","fantasy, magic",5,"Classic heist fantasy","calibre-uuid-001"',
    ].join('\n');

    const [calibreChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByTestId('import-source-calibre-btn').click(),
    ]);
    await calibreChooser.setFiles({
      name: 'calibre_catalog.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(calibreCsv, 'utf8'),
    });

    await expect(page.getByTestId('import-preview-panel')).toBeVisible();
    await expect(page.getByTestId('import-preview-source-preset')).toContainText('Calibre CSV');
    await page.getByTestId('confirm-import-btn').click();
    await expect(page.getByTestId('import-preview-panel')).toBeHidden();

    // Verify all 3 normalized books appear in /books
    await page.goto('/books');
    await expect(page.getByText('Dune')).toBeVisible();
    await expect(page.getByText('Piranesi')).toBeVisible();
    await expect(page.getByText('Mistborn: The Final Empire')).toBeVisible();
  });

  test('exports catalog in Goodreads-compatible CSV format', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const now = '2026-04-01T10:00:00.000Z';
    const seededBooks: Book[] = [
      {
        id: 'gr-export-1',
        title: 'Project Hail Mary',
        author: 'Andy Weir',
        isbn: '9780593135204',
        publisher: 'Ballantine Books',
        totalPages: 496,
        currentPage: 496,
        status: 'completed',
        format: 'hardcover',
        rating: 5,
        tags: ['sci-fi', 'space'],
        notes: 'Great hard sci-fi',
        finishedAt: '2026-03-15',
        createdAt: now,
        updatedAt: now,
      },
    ];

    await seedBooksAndOpenDataTab(page, seededBooks);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-goodreads-csv-btn').click(),
    ]);

    expect(download.suggestedFilename()).toMatch(/goodreads.*\.csv$/i);
    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    const csvContent = readFileSync(filePath!, 'utf8');
    expect(csvContent).toContain('Book Id,Title,Author');
    expect(csvContent).toContain('Project Hail Mary');
    expect(csvContent).toContain('Andy Weir');
    expect(csvContent).toContain('read');
  });
});
