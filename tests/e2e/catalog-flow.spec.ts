import { expect, Page, test } from '@playwright/test';
import { Book } from '../../src/app/domain/books/models/book.model';

const SEED_BOOKS: Book[] = [
  {
    id: 'seed-book-1',
    title: 'El Quijote',
    author: 'Miguel de Cervantes',
    totalPages: 800,
    currentPage: 200,
    status: 'reading',
    format: 'Físico',
    rating: 9,
    series: { id: 'classics', name: 'Clásicos Universales' },
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
  },
  {
    id: 'seed-book-2',
    title: 'Cien Años de Soledad',
    author: 'Gabriel García Márquez',
    totalPages: 450,
    currentPage: 450,
    status: 'completed',
    format: 'Ebook',
    rating: 10,
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-03-05T10:00:00.000Z',
  },
  {
    id: 'seed-book-3',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 600,
    currentPage: 0,
    status: 'pending',
    format: 'Audiolibro',
    rating: undefined,
    series: { id: 'dune-series', name: 'Dune Chronicles' },
    createdAt: '2026-02-01T10:00:00.000Z',
    updatedAt: '2026-02-01T10:00:00.000Z',
  },
  {
    id: 'seed-book-4',
    title: 'La Metamorfosis',
    author: 'Franz Kafka',
    totalPages: 120,
    currentPage: 60,
    status: 'abandoned',
    format: 'Físico',
    rating: 6,
    createdAt: '2025-12-01T10:00:00.000Z',
    updatedAt: '2025-12-15T10:00:00.000Z',
  },
  {
    id: 'seed-book-5',
    title: 'Ángeles y Demonios',
    author: 'Dan Brown',
    totalPages: 550,
    currentPage: 0,
    status: 'pending',
    format: 'Ebook',
    rating: 7,
    createdAt: '2026-03-10T10:00:00.000Z',
    updatedAt: '2026-03-10T10:00:00.000Z',
  },
];

async function seedIndexedDbBooks(page: Page, books: Book[]): Promise<void> {
  await page.goto('/books');
  await page.evaluate(async (bookList) => {
    localStorage.removeItem('bookstack_catalog_view_mode');
    localStorage.removeItem('bookstack_catalog_sort');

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
      openReq.onsuccess = () => {
        const db = openReq.result;
        const tx = db.transaction('books', 'readwrite');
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
      openReq.onerror = () => reject(openReq.error);
    });
  }, books);

  await page.reload();
  await page.waitForSelector('app-catalog-toolbar');
}

test.describe('Catalog Filtering, Omni-Search & View Modes', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedIndexedDbBooks(page, SEED_BOOKS);
  });

  test('should perform live omni-search with accent and case insensitivity, then clear', async ({
    page,
  }) => {
    const searchInput = page.getByRole('textbox', {
      name: 'Buscar en la biblioteca',
    });

    // 1. Search by title
    await searchInput.fill('Quijote');
    await expect(page.getByRole('heading', { name: 'El Quijote' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cien Años de Soledad' })).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Dune' })).toBeHidden();

    // 2. Search accent-insensitively for "soledad" / "anos"
    await searchInput.fill('anos');
    await expect(page.getByRole('heading', { name: 'Cien Años de Soledad' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'El Quijote' })).toBeHidden();

    // 3. Search by author
    await searchInput.fill('kafka');
    await expect(page.getByRole('heading', { name: 'La Metamorfosis' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cien Años de Soledad' })).toBeHidden();

    // 4. Search by saga/series name
    await searchInput.fill('Chronicles');
    await expect(page.getByRole('heading', { name: 'Dune' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'La Metamorfosis' })).toBeHidden();

    // 5. Clear search via clear button
    const clearBtn = page.getByRole('button', { name: 'Limpiar búsqueda' });
    await expect(clearBtn).toBeVisible();
    await clearBtn.click();

    await expect(searchInput).toHaveValue('');
    await expect(page.getByRole('heading', { name: 'El Quijote' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cien Años de Soledad' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dune' })).toBeVisible();
  });

  test('should filter books by status chips and show dynamic counters', async ({ page }) => {
    // 1. Filter by "Leyendo"
    const readingChip = page.getByRole('button', { name: /^Leyendo/ });
    await readingChip.click();

    await expect(page.getByRole('heading', { name: 'El Quijote' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cien Años de Soledad' })).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Dune' })).toBeHidden();
    await expect(page.locator('app-book-detailed-card')).toHaveCount(1);

    // 2. Filter by "Completados"
    const completedChip = page.getByRole('button', { name: /^Completados/ });
    await completedChip.click();

    await expect(page.getByRole('heading', { name: 'Cien Años de Soledad' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'El Quijote' })).toBeHidden();
    await expect(page.locator('app-book-detailed-card')).toHaveCount(1);

    // 3. Filter by "Por leer" (pending)
    const pendingChip = page.getByRole('button', { name: /^Por leer/ });
    await pendingChip.click();

    await expect(page.getByRole('heading', { name: 'Dune' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ángeles y Demonios' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'El Quijote' })).toBeHidden();
    await expect(page.locator('app-book-detailed-card')).toHaveCount(2);

    // 4. Return to "Todos"
    const allChip = page.getByRole('button', { name: /^Todos/ });
    await allChip.click();

    await expect(page.locator('app-book-detailed-card')).toHaveCount(5);
  });

  test('should open advanced filter modal, apply format, dismiss active chip, and reset', async ({
    page,
  }) => {
    // Open advanced filters modal
    const filterToggleBtn = page.getByRole('button', {
      name: 'Abrir filtros avanzados',
    });
    await filterToggleBtn.click();

    const modal = page.getByRole('dialog', { name: 'Filtros avanzados' });
    await expect(modal).toBeVisible();

    // Select format "Audiolibro"
    const audioChip = modal.getByRole('button', { name: 'Audiolibro', exact: true });
    await expect(audioChip).toBeVisible();
    await audioChip.click();

    // Close modal via live results button
    const showResultsBtn = modal.getByRole('button', { name: 'Ver 1 libro' });
    await showResultsBtn.click();
    await expect(modal).toBeHidden();

    await expect(page.getByRole('heading', { name: 'Dune' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'El Quijote' })).toBeHidden();
    await expect(page.locator('app-book-detailed-card')).toHaveCount(1);

    // Dismiss active filter chip directly from the Active Filter Chips Bar
    const activeChip = page.getByRole('button', { name: 'Quitar filtro Formato: Audiolibro' });
    await expect(activeChip).toBeVisible();
    await activeChip.click();

    await expect(page.locator('app-book-detailed-card')).toHaveCount(5);
  });

  test('should sort books deterministically by title and rating', async ({ page }) => {
    const sortSelect = page.getByRole('combobox', { name: 'Ordenar libros' });

    // 1. Sort by Title (A-Z)
    await sortSelect.click();
    await page
      .locator('#catalog-sort-select-listbox [role="option"][data-value="title-asc"]')
      .click();
    await expect(page.locator('app-book-detailed-card h2').nth(2)).toHaveText('Dune');

    const cardTitles = await page
      .locator('app-book-detailed-card h2')
      .evaluateAll((headings) => headings.map((h) => h.textContent?.trim()));

    expect(cardTitles).toEqual([
      'Ángeles y Demonios',
      'Cien Años de Soledad',
      'Dune',
      'El Quijote',
      'La Metamorfosis',
    ]);

    // 2. Sort by Title (Z-A)
    await sortSelect.click();
    await page
      .locator('#catalog-sort-select-listbox [role="option"][data-value="title-desc"]')
      .click();
    await expect(page.locator('app-book-detailed-card h2').first()).toHaveText('La Metamorfosis');

    const cardTitlesDesc = await page
      .locator('app-book-detailed-card h2')
      .evaluateAll((headings) => headings.map((h) => h.textContent?.trim()));

    expect(cardTitlesDesc).toEqual([
      'La Metamorfosis',
      'El Quijote',
      'Dune',
      'Cien Años de Soledad',
      'Ángeles y Demonios',
    ]);
  });

  test('should switch between Grid, Detailed, and Compact view modes and persist selection', async ({
    page,
  }) => {
    // 1. Default is Detailed Cards
    await expect(page.locator('app-book-detailed-card')).toHaveCount(5);

    // 2. Switch to Visual Bookshelf Grid
    const gridBtn = page.getByRole('button', { name: 'Vista de cuadrícula' });
    await gridBtn.click();

    await expect(page.locator('app-book-grid-card')).toHaveCount(5);
    await expect(page.locator('app-book-detailed-card')).toHaveCount(0);

    // 3. Switch to Compact List
    const compactBtn = page.getByRole('button', { name: 'Vista compacta' });
    await compactBtn.click();

    await expect(page.locator('app-book-compact-row')).toHaveCount(5);
    await expect(page.locator('app-book-grid-card')).toHaveCount(0);

    // 4. Reload page to verify LocalStorage persistence of 'compact' mode
    await page.reload();
    await expect(page.locator('app-book-compact-row')).toHaveCount(5);

    // 5. Restore back to Detailed
    const detailedBtn = page.getByRole('button', { name: 'Vista detallada' });
    await detailedBtn.click();
    await expect(page.locator('app-book-detailed-card')).toHaveCount(5);
  });

  test('should show zero-match empty state when search finds no books and restore on 1-click reset', async ({
    page,
  }) => {
    const searchInput = page.getByRole('textbox', {
      name: 'Buscar en la biblioteca',
    });

    await searchInput.fill('LibroInexistenteXYZ123');

    // Zero-match empty state appears
    await expect(page.getByRole('heading', { name: 'No se encontraron libros' })).toBeVisible();
    await expect(
      page.getByText('No hay libros que coincidan con los criterios de búsqueda')
    ).toBeVisible();

    // Both contextual toolbar reset and empty-state reset are available; click empty-state reset
    const emptyStateResetBtn = page.getByRole('button', { name: 'Restablecer filtros' }).last();
    await expect(emptyStateResetBtn).toBeVisible();
    await emptyStateResetBtn.click();

    // All books restored and search cleared
    await expect(searchInput).toHaveValue('');
    await expect(page.locator('app-book-detailed-card')).toHaveCount(5);
    await expect(page.getByRole('heading', { name: 'No se encontraron libros' })).toBeHidden();
  });

  test('should filter via mobile status menu and preserve zero horizontal overflow on mobile viewports', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/books');
    await page.waitForSelector('app-catalog-toolbar');

    // Mobile status select is visible instead of horizontal chip strip
    const mobileStatusSelect = page.locator('#catalog-mobile-status-select');
    await expect(mobileStatusSelect).toBeVisible();
    await mobileStatusSelect.click();
    await page
      .locator('#catalog-mobile-status-select-listbox [role="option"][data-value="reading"]')
      .click();
    await expect(page.locator('app-book-detailed-card')).toHaveCount(1);

    // Contextual quick reset button appears in toolbar and restores all books
    const quickResetBtn = page
      .locator('app-catalog-toolbar')
      .getByRole('button', { name: 'Restablecer filtros' });
    await expect(quickResetBtn).toBeVisible();
    await quickResetBtn.click();
    await expect(page.locator('app-book-detailed-card')).toHaveCount(5);

    // Verify zero horizontal overflow in Detailed mode
    const detailedOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(detailedOverflow.scrollWidth).toBeLessThanOrEqual(detailedOverflow.innerWidth);

    // Switch to Grid mode on mobile
    await page.getByRole('button', { name: 'Vista de cuadrícula' }).click();
    const gridOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(gridOverflow.scrollWidth).toBeLessThanOrEqual(gridOverflow.innerWidth);

    // Switch to Compact mode on mobile
    await page.getByRole('button', { name: 'Vista compacta' }).click();
    const compactOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(compactOverflow.scrollWidth).toBeLessThanOrEqual(compactOverflow.innerWidth);
  });

  test('should preserve unclipped hover paint box on catalog cards and respect reduced-motion', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/books');
    await page.waitForSelector('app-book-detailed-card');

    const cardHost = page.locator('app-book-detailed-card').first();
    const article = cardHost.locator('article').first();
    await expect(article).toHaveAttribute('data-book-tint-active', 'true');

    // Paint-box padding prevents top border/shadow clipping when card lifts on hover
    const hostPaddingTop = await cardHost.evaluate((el) =>
      parseFloat(getComputedStyle(el).paddingTop)
    );
    expect(hostPaddingTop).toBeGreaterThanOrEqual(6);

    // Enabling reduced-motion disables hover transform on cards
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-reduced-motion', 'reduce');
    });
    await article.hover();
    await expect(article).toHaveCSS('translate', 'none');

    await page.evaluate(() => {
      document.documentElement.removeAttribute('data-reduced-motion');
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(article).toHaveCSS('translate', 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(article).toHaveCSS('translate', '0px -2px');
  });

  test('suspends hover lift during scrolling and lets the first native click open a book', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Vista de cuadrícula' }).click();
    const cover = page.locator('app-book-grid-card article [role="button"]').first();
    const card = page.locator('app-book-grid-card article').first();
    const sleepingFamiliar = page.locator('app-reading-familiar .familiar-sleep-z:visible');
    await cover.hover();
    await expect(card).toHaveCSS('translate', '0px -4px');
    await expect(card).not.toHaveCSS('transition-duration', '0s');
    await expect(sleepingFamiliar).toHaveCSS('animation-play-state', 'running');
    const clickPosition = await cover.boundingBox();
    if (!clickPosition) throw new Error('Book cover must be visible');

    // Keep the scrolling interval open long enough to make assertions and send a native click.
    await page.evaluate(() => {
      window.dispatchEvent(new Event('scroll'));
      window.dispatchEvent(new Event('scroll'));
      const interval = window.setInterval(() => window.dispatchEvent(new Event('scroll')), 40);
      window.addEventListener('pointerdown', () => window.clearInterval(interval), { once: true });
    });

    await expect(page.locator('html')).toHaveClass(/pawlum-scrolling/);
    await expect(card).toHaveCSS('translate', 'none');
    await expect(card).toHaveCSS('transition-duration', '0s');
    await expect(sleepingFamiliar).toHaveCSS('animation-play-state', 'paused');
    await page.mouse.click(
      clickPosition.x + clickPosition.width / 2,
      clickPosition.y + clickPosition.height / 2
    );
    await expect(page.locator('html')).not.toHaveClass(/pawlum-scrolling/);
    await expect(card).not.toHaveCSS('transition-duration', '0s');
    await expect(page.locator('app-book-detail-modal').getByRole('dialog')).toBeVisible();
    await expect(sleepingFamiliar).toHaveCSS('animation-play-state', 'running');
  });

  test('should support smart genre expansion, missing cover, publication/reading year, and publisher filters with 1-click chip removal', async ({
    page,
  }) => {
    const genres = [
      'Fantasía',
      'Ciencia Ficción',
      'Clásicos',
      'Misterio',
      'Terror',
      'Historia',
      'Ensayo',
      'Poesía',
      'Biografía',
      'Ciberpunk',
    ];
    const richBooks: Book[] = genres.map((genre, index) => ({
      id: `adv-book-${index + 1}`,
      title: `Libro ${genre}`,
      author: `Autor ${index + 1}`,
      totalPages: 250 + index * 20,
      currentPage: 250 + index * 20,
      status: 'completed',
      format: 'Físico',
      genre: [genre],
      publisher: index === 9 ? 'Minotauro' : 'Editorial Alfa',
      publicationYear: index === 9 ? 1984 : 2020,
      endDate: index === 9 ? '2025-06-15T10:00:00.000Z' : '2026-02-10T10:00:00.000Z',
      coverUrl: index === 0 ? 'data:image/png;base64,iVBORw0KGgo=' : undefined,
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
    }));

    await seedIndexedDbBooks(page, richBooks);

    await page.getByRole('button', { name: 'Abrir filtros avanzados' }).click();
    const modal = page.getByRole('dialog', { name: 'Filtros avanzados' });
    await expect(modal).toBeVisible();

    // Smart genre expansion: Top 8 shown initially + "Ver todos (10)" button ("Terror" is off-top alphabetically)
    const showAllBtn = modal.getByRole('button', { name: 'Ver todos (10)' });
    await expect(showAllBtn).toBeVisible();
    await expect(modal.getByRole('button', { name: /^Terror\b/ })).toHaveCount(0);

    // Genre search reveals matching off-top genre
    const genreSearch = modal.getByPlaceholder('Buscar género...');
    await genreSearch.fill('Terror');
    await expect(modal.getByRole('button', { name: /^Terror\b/ })).toBeVisible();
    await genreSearch.fill('');

    // Clicking "Ver todos (10)" reveals all genres
    await showAllBtn.click();
    await expect(modal.getByRole('button', { name: /^Terror\b/ })).toBeVisible();

    // Apply Sin portada + publication year + reading year + publisher
    await modal.getByRole('button', { name: 'Sin portada', exact: true }).click();
    await modal.locator('#advanced-filters-pub-year-min').fill('1980');
    await modal.locator('#advanced-filters-pub-year-max').fill('1990');
    await modal.locator('#advanced-filters-reading-year').click();
    await modal
      .locator('#advanced-filters-reading-year-listbox [role="option"][data-value="2025"]')
      .click();
    await modal.locator('#advanced-filters-publisher').click();
    await modal
      .locator('#advanced-filters-publisher-listbox [role="option"][data-value="Minotauro"]')
      .click();

    await modal.getByRole('button', { name: 'Ver 1 libro' }).click();
    await expect(modal).toBeHidden();

    await expect(page.locator('app-book-detailed-card')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Libro Ciberpunk' })).toBeVisible();

    // 1-click active filter chip removal restores matching set
    const chipsBar = page.getByRole('region', { name: 'Filtros activos' });
    await expect(chipsBar).toBeVisible();
    await chipsBar.getByRole('button', { name: /Quitar filtro Editorial: Minotauro/ }).click();
    await chipsBar.getByRole('button', { name: /Quitar filtro Año lectura: 2025/ }).click();
    await chipsBar.getByRole('button', { name: /Quitar filtro Publicación/ }).click();
    await chipsBar.getByRole('button', { name: /Quitar filtro .*Sin portada/ }).click();

    await expect(page.locator('app-book-detailed-card')).toHaveCount(10);
  });

  test('unifies E-Book/Ebook format chip, shows visible Filtros label, and uses a mobile bottom sheet', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const formatBooks: Book[] = [
      {
        id: 'fmt-1',
        title: 'Libro E-Book',
        author: 'Autor A',
        totalPages: 200,
        currentPage: 100,
        status: 'reading',
        format: 'E-Book',
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-01T10:00:00.000Z',
      },
      {
        id: 'fmt-2',
        title: 'Libro Ebook',
        author: 'Autor B',
        totalPages: 220,
        currentPage: 220,
        status: 'completed',
        format: 'Ebook',
        createdAt: '2026-01-02T10:00:00.000Z',
        updatedAt: '2026-01-02T10:00:00.000Z',
      },
    ];

    await seedIndexedDbBooks(page, formatBooks);

    const filterBtn = page.getByRole('button', { name: 'Abrir filtros avanzados' });
    await expect(filterBtn).toBeVisible();
    await expect(filterBtn).toContainText('Filtros');
    await filterBtn.click();

    const modal = page.getByRole('dialog', { name: 'Filtros avanzados' });
    await expect(modal).toBeVisible();

    const panel = modal.locator('.modal-panel');
    await expect(panel).toHaveClass(/sheet-bottom/);
    await panel.evaluate(async (el) => {
      await Promise.allSettled(el.getAnimations().map((animation) => animation.finished));
    });
    const settledBox = await panel.boundingBox();
    expect(settledBox).not.toBeNull();
    expect(Math.abs(settledBox!.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(settledBox!.width - 375)).toBeLessThanOrEqual(2);
    expect(Math.abs(settledBox!.y + settledBox!.height - 812)).toBeLessThanOrEqual(2);

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasOverflow).toBe(false);

    // Unified Ebook chip (no duplicate E-Book chip)
    await expect(modal.getByRole('button', { name: 'Ebook', exact: true })).toHaveCount(1);
    await expect(modal.getByRole('button', { name: 'E-Book', exact: true })).toHaveCount(0);

    await modal.getByRole('button', { name: 'Ebook', exact: true }).click();
    await modal.getByRole('button', { name: 'Ver 2 libros' }).click();
    await expect(modal).toBeHidden();
    await expect(page.locator('app-book-detailed-card')).toHaveCount(2);
  });
});
