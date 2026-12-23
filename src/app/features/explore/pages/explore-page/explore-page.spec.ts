import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { NetworkStatusService } from '@core/services/network-status.service';
import { UiStateService } from '@core/services/ui-state.service';
import type { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { BookMetadataService } from '@features/books/services/book-metadata.service';
import type { ExploreAuthorWorksResult, ExploreBookItem } from '../../models/explore.model';
import type { ExploreSagaItem } from '../../models/explore-saga.model';
import {
  EXPLORE_RECOMMENDATIONS_PROVIDER,
  type ExploreRecommendationsProvider,
  type RecommendedExploreBookItem,
} from '../../models/explore-recommendations.model';
import { ExploreDiscoveryService } from '../../services/explore-discovery.service';
import { ExploreSagaService } from '../../services/explore-saga.service';
import { ExplorePage } from './explore-page';

function makeBookItem(index: number, overrides: Partial<ExploreBookItem> = {}): ExploreBookItem {
  return {
    id: `explore-${index}`,
    title: `Book Title ${index}`,
    author: `Author ${index}`,
    authors: [`Author ${index}`],
    isbn: `978000000${String(index).padStart(4, '0')}`,
    publicationYear: 2024,
    totalPages: 320,
    source: 'openlibrary',
    rank: index,
    ...overrides,
  };
}

function makeLibraryBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'lib-1',
    title: 'Book Title 1',
    author: 'Author 1',
    isbn: '9780000000001',
    totalPages: 320,
    currentPage: 100,
    status: 'reading',
    rating: 5,
    genre: ['Fantasy'],
    dateAdded: '2026-01-01T00:00:00.000Z',
    ...overrides,
  } as Book;
}

describe('ExplorePage', () => {
  let fixture: ComponentFixture<ExplorePage>;
  let appPreferences: AppPreferencesService;

  const libraryBooks = signal<Book[]>([
    makeLibraryBook({
      id: 'lib-1',
      title: 'Book Title 1',
      author: 'Author 1',
      status: 'reading',
      rating: 5,
    }),
    makeLibraryBook({
      id: 'lib-2',
      title: 'Owned Classic',
      author: 'Author 1',
      isbn: '9780000009999',
      status: 'completed',
      rating: 4.5,
    }),
  ]);

  const trendingItems = signal<readonly ExploreBookItem[]>(
    Array.from({ length: 15 }, (_, i) => makeBookItem(i + 1))
  );
  const newReleasesItems = signal<readonly ExploreBookItem[]>([
    makeBookItem(101, { title: 'Fresh Novel', author: 'Elena Vance' }),
  ]);
  const isLoadingTrending = signal(false);
  const isLoadingNewReleases = signal(false);
  const lastUpdatedAt = signal<number | null>(Date.now());
  const isOfflineNetwork = signal(false);

  const mockExploreDiscovery = {
    trendingItems: trendingItems.asReadonly(),
    newReleasesItems: newReleasesItems.asReadonly(),
    isLoadingTrending: isLoadingTrending.asReadonly(),
    isLoadingNewReleases: isLoadingNewReleases.asReadonly(),
    lastUpdatedAt: lastUpdatedAt.asReadonly(),
    loadTrending: vi.fn().mockResolvedValue({
      section: 'trending',
      language: 'es',
      items: trendingItems(),
      fetchedAt: Date.now(),
      expiresAt: Date.now() + 86_400_000,
      origin: 'network',
    }),
    loadNewReleases: vi.fn().mockResolvedValue({
      section: 'new-releases',
      language: 'es',
      items: newReleasesItems(),
      fetchedAt: Date.now(),
      expiresAt: Date.now() + 86_400_000,
      origin: 'network',
    }),
    searchAuthorWorks: vi
      .fn()
      .mockImplementation(async (authorName: string): Promise<ExploreAuthorWorksResult> => ({
        author: {
          name: authorName,
          normalizedName: authorName.toLowerCase(),
          workCount: 2,
          topGenres: ['Fantasy'],
        },
        books: [
          makeBookItem(1, { title: 'Book Title 1', author: authorName }),
          makeBookItem(202, { title: 'Another Work', author: authorName }),
        ],
        fetchedAt: Date.now(),
      })),
  };

  const mockRecommendations: readonly RecommendedExploreBookItem[] = [
    {
      ...makeBookItem(301, { title: 'Recommended Gem', author: 'Brandon Sanderson' }),
      reason: { kind: 'genre', seed: 'Fantasy' },
    },
  ];

  const mockRecommendationsProvider: ExploreRecommendationsProvider = {
    id: 'test-provider',
    getRecommendations: vi.fn().mockResolvedValue(mockRecommendations),
  };

  const mockBookMetadata = {
    searchByQuery: vi.fn().mockResolvedValue([
      {
        id: 'meta-1',
        title: 'Dune',
        author: 'Frank Herbert',
        isbn: '9780441172719',
        publicationYear: 1965,
        totalPages: 412,
        source: 'openlibrary',
      },
    ]),
  };

  const sampleRecommendedSagas: readonly ExploreSagaItem[] = Array.from({ length: 6 }, (_, i) => ({
    id: `saga-${i + 1}`,
    title: `Epic Saga ${i + 1}`,
    normalizedKey: `epic-saga-${i + 1}`,
    authors: [`Author ${i + 1}`],
    expectedVolumes: 3,
    publicationStatus: 'completed',
    genres: ['fantasy'],
    coverUrls: [],
    source: 'wikidata',
    reason: { kind: 'curated', seed: 'Epic' },
    fetchedAt: Date.now(),
    volumes: [
      { id: `v-${i}-1`, title: `Book ${i + 1}.1`, author: `Author ${i + 1}`, volumeNumber: 1 },
    ],
  }));

  const mockExploreSagaService = {
    loadRecommendedSagas: vi.fn().mockResolvedValue({
      items: sampleRecommendedSagas,
      origin: 'network',
      fetchedAt: Date.now(),
    }),
    searchSagas: vi.fn().mockResolvedValue({
      items: [sampleRecommendedSagas[0]],
      origin: 'network',
      fetchedAt: Date.now(),
    }),
    hydrateSagaVolumes: vi.fn(async (saga: ExploreSagaItem) => saga),
    clearSessionCache: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    trendingItems.set(Array.from({ length: 15 }, (_, i) => makeBookItem(i + 1)));
    newReleasesItems.set([makeBookItem(101, { title: 'Fresh Novel', author: 'Elena Vance' })]);
    isLoadingTrending.set(false);
    isLoadingNewReleases.set(false);
    isOfflineNetwork.set(false);

    await TestBed.configureTestingModule({
      imports: [ExplorePage],
      providers: [
        provideRouter([]),
        {
          provide: BooksService,
          useValue: { books: libraryBooks.asReadonly() },
        },
        {
          provide: ExploreDiscoveryService,
          useValue: mockExploreDiscovery,
        },
        {
          provide: ExploreSagaService,
          useValue: mockExploreSagaService,
        },
        {
          provide: EXPLORE_RECOMMENDATIONS_PROVIDER,
          useValue: mockRecommendationsProvider,
        },
        {
          provide: BookMetadataService,
          useValue: mockBookMetadata,
        },
        {
          provide: NetworkStatusService,
          useValue: { isOffline: isOfflineNetwork.asReadonly() },
        },
      ],
    }).compileComponents();

    appPreferences = TestBed.inject(AppPreferencesService);
    appPreferences.updatePreferences({
      offlineMode: false,
      exploreRecommendationsEnabled: true,
      exploreLanguageScope: 'app',
    });

    fixture = TestBed.createComponent(ExplorePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('renders Top 10 trending by default with library ownership badge and expands to full list', () => {
    const el: HTMLElement = fixture.nativeElement;
    const trendingSection = el.querySelector('[aria-labelledby="explore-trending-title"]');
    expect(trendingSection).toBeTruthy();

    let cards = trendingSection!.querySelectorAll('app-explore-book-card');
    expect(cards.length).toBe(10);
    expect(trendingSection!.textContent).toContain('En biblioteca');

    const expandBtn = Array.from(trendingSection!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Ver Top 50')
    );
    expect(expandBtn).toBeTruthy();
    expandBtn!.click();
    fixture.detectChanges();

    cards = trendingSection!.querySelectorAll('app-explore-book-card');
    expect(cards.length).toBe(15);
    expect(expandBtn!.getAttribute('aria-expanded')).toBe('true');
  });

  it('renders For You recommendations section with reason badge when enabled and non-cold-start', () => {
    const el: HTMLElement = fixture.nativeElement;
    const forYouSection = el.querySelector('[aria-labelledby="explore-for-you-title"]');
    expect(forYouSection).toBeTruthy();
    expect(forYouSection!.textContent).toContain('Recommended Gem');
    expect(forYouSection!.textContent).toContain('Porque te gusta Fantasy');
  });

  it('debounces free search and displays matching books and local authors', async () => {
    vi.useFakeTimers();
    try {
      const el: HTMLElement = fixture.nativeElement;
      const input = el.querySelector('#explore-search-input') as HTMLInputElement;
      expect(input).toBeTruthy();
      expect(input.getAttribute('name')).toBe('exploreSearch');

      input.value = 'Dune';
      input.dispatchEvent(new Event('input'));
      await vi.advanceTimersByTimeAsync(220);
      fixture.detectChanges();

      expect(mockBookMetadata.searchByQuery).toHaveBeenCalledWith(
        'Dune',
        undefined,
        expect.any(Object)
      );
      expect(el.textContent).toContain('Dune');
      expect(el.textContent).toContain('Frank Herbert');
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens global AuthorDetailModal via UiStateService when tapping a local author chip', async () => {
    const uiState = TestBed.inject(UiStateService);
    const el: HTMLElement = fixture.nativeElement;
    const authorChip = Array.from(el.querySelectorAll('[role="listitem"]')).find((btn) =>
      btn.textContent?.includes('Author 1')
    ) as HTMLButtonElement | undefined;
    expect(authorChip).toBeTruthy();

    authorChip!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(uiState.selectedAuthorName()).toBe('Author 1');

    uiState.closeAuthorModal();
    fixture.detectChanges();
    expect(uiState.selectedAuthorName()).toBeNull();
  });

  it('shows offline cached banner and disables search input and refresh button when offline', () => {
    appPreferences.updatePreferences({ offlineMode: true });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Sin conexión · Mostrando datos guardados en caché.');
    const input = el.querySelector('#explore-search-input') as HTMLInputElement;
    expect(input.disabled).toBe(true);
  });

  it('shows offline empty state with privacy settings link when offline and no cache exists', async () => {
    trendingItems.set([]);
    newReleasesItems.set([]);
    (mockRecommendationsProvider.getRecommendations as ReturnType<typeof vi.fn>).mockResolvedValue(
      []
    );
    mockExploreSagaService.loadRecommendedSagas.mockResolvedValueOnce({
      items: [],
      origin: 'offline',
      fetchedAt: Date.now(),
    });
    appPreferences.updatePreferences({ offlineMode: true });

    fixture = TestBed.createComponent(ExplorePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Explorar requiere conexión para nuevas consultas');
    const privacyLink = el.querySelector('a[href*="/settings"]');
    expect(privacyLink).toBeTruthy();
  });

  it('updates exploreLanguageScope preference and reloads feeds when switching language pill', () => {
    const el: HTMLElement = fixture.nativeElement;
    const enBtn = Array.from(
      el.querySelectorAll('[aria-label="Idioma de descubrimiento"] button')
    ).find((b) => b.textContent?.trim() === 'English') as HTMLButtonElement;
    expect(enBtn).toBeTruthy();

    mockExploreDiscovery.loadTrending.mockClear();
    mockExploreDiscovery.loadNewReleases.mockClear();

    enBtn.click();
    fixture.detectChanges();

    expect(appPreferences.exploreLanguageScope()).toBe('en');
    expect(mockExploreDiscovery.loadTrending).toHaveBeenCalledWith(
      expect.objectContaining({ scopeOverride: 'en' })
    );
    expect(mockExploreDiscovery.loadNewReleases).toHaveBeenCalledWith(
      expect.objectContaining({ scopeOverride: 'en' })
    );
  });

  it('links the Explore settings gear button directly to catalog explore section', () => {
    const el: HTMLElement = fixture.nativeElement;
    const gearLink = el.querySelector('a[aria-label="Ajustes de Explorar"]') as HTMLAnchorElement;
    expect(gearLink).toBeTruthy();
    const href = gearLink.getAttribute('href') ?? '';
    expect(href).toContain('/settings');
    expect(href).toContain('tab=catalog');
    expect(href).toContain('section=explore');
  });

  it('shows 5-book desktop grid / mobile .no-scrollbar carousel with View all expansion for New Releases', async () => {
    newReleasesItems.set(Array.from({ length: 8 }, (_, i) => makeBookItem(400 + i)));
    fixture = TestBed.createComponent(ExplorePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const section = el.querySelector('[aria-labelledby="explore-new-releases-title"]')!;
    const toggleBtn = section.querySelector(
      '[data-testid="explore-new-releases-toggle"]'
    ) as HTMLButtonElement;
    expect(toggleBtn).toBeTruthy();
    expect(toggleBtn.textContent).toContain('Ver todos');
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');

    const collapsedContainer = section.querySelector('.no-scrollbar');
    expect(collapsedContainer).toBeTruthy();
    expect(collapsedContainer!.className).toContain('md:grid-cols-5');
    expect(collapsedContainer!.className).toContain('@[1280px]:grid-cols-6');
    expect(collapsedContainer!.className).toContain('@[1560px]:grid-cols-7');

    expect(section.querySelectorAll('.md\\:\\@max-\\[1279px\\]\\:hidden').length).toBe(1);
    expect(section.querySelectorAll('.md\\:\\@max-\\[1559px\\]\\:hidden').length).toBe(1);
    expect(section.querySelectorAll('.md\\:hidden').length).toBe(1);

    toggleBtn.click();
    fixture.detectChanges();

    expect(toggleBtn.textContent).toContain('Mostrar menos');
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');
    expect(section.querySelector('.no-scrollbar')).toBeNull();
    expect(section.querySelectorAll('.md\\:hidden').length).toBe(0);
    expect(section.querySelectorAll('.md\\:\\@max-\\[1279px\\]\\:hidden').length).toBe(0);
    expect(section.querySelectorAll('.md\\:\\@max-\\[1559px\\]\\:hidden').length).toBe(0);
    expect(section.querySelectorAll('app-explore-book-card').length).toBe(8);
  });

  it('displays author book counts, expands/collapses >8 authors on desktop, and keeps scrollbar hidden on Trending pills', async () => {
    const manyAuthors = Array.from({ length: 12 }, (_, i) =>
      makeLibraryBook({
        id: `auth-book-${i}`,
        title: `Title ${i}`,
        author: `Author ${i + 1}`,
        isbn: `978111111${String(i).padStart(4, '0')}`,
        status: 'completed',
        rating: 4,
      })
    );
    manyAuthors.push(
      makeLibraryBook({
        id: 'auth-book-extra',
        title: 'Second Book by Author 1',
        author: 'Author 1',
        isbn: '9781111199999',
        status: 'reading',
        rating: 5,
      })
    );
    libraryBooks.set(manyAuthors);

    fixture = TestBed.createComponent(ExplorePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const authorsList = el.querySelector('[role="list"]') as HTMLElement;
    expect(authorsList).toBeTruthy();
    expect(authorsList.className).toContain('no-scrollbar');
    expect(authorsList.className).toContain('md:flex-wrap');

    const firstChip = authorsList.querySelector('[role="listitem"]') as HTMLButtonElement;
    expect(firstChip.textContent).toContain('Author 1');
    expect(firstChip.textContent).toContain('2');
    expect(firstChip.getAttribute('aria-label')).toContain('2 libros en tu biblioteca');

    const toggleBtn = el.querySelector(
      '[data-testid="explore-authors-toggle"]'
    ) as HTMLButtonElement;
    expect(toggleBtn).toBeTruthy();
    expect(toggleBtn.textContent).toContain('Ver todos');
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(authorsList.querySelectorAll('.md\\:hidden').length).toBe(4);

    toggleBtn.click();
    fixture.detectChanges();

    expect(toggleBtn.textContent).toContain('Mostrar menos');
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');
    expect(authorsList.querySelectorAll('.md\\:hidden').length).toBe(0);

    const trendingSection = el.querySelector('[aria-labelledby="explore-trending-title"]')!;
    const pillsRow = trendingSection.querySelector('.no-scrollbar') as HTMLElement;
    expect(pillsRow).toBeTruthy();
    expect(pillsRow.className).toContain('md:flex-wrap');
  });

  it('renders short "Por leer" reason badge on For You author recommendations without repeating author name', async () => {
    (
      mockRecommendationsProvider.getRecommendations as ReturnType<typeof vi.fn>
    ).mockResolvedValueOnce([
      {
        ...makeBookItem(501, { title: 'Author Pick', author: 'Brandon Sanderson' }),
        reason: { kind: 'author', seed: 'Brandon Sanderson' },
      },
    ]);

    fixture = TestBed.createComponent(ExplorePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const forYouSection = el.querySelector('[aria-labelledby="explore-for-you-title"]')!;
    const badge = forYouSection.querySelector('span[title]') as HTMLElement;
    expect(badge).toBeTruthy();
    expect(badge.textContent?.trim()).toBe('Por leer');
    expect(badge.getAttribute('title')).toBe('Por leer · Brandon Sanderson');
  });

  it('renders fixed 24x24 circular initials monograms on author chips when no photo is cached', () => {
    const el: HTMLElement = fixture.nativeElement;
    const firstChip = el.querySelector('[role="listitem"]') as HTMLButtonElement;
    expect(firstChip).toBeTruthy();
    const monogram = firstChip.querySelector('span[aria-hidden="true"]') as HTMLElement;
    expect(monogram).toBeTruthy();
    expect(monogram.className).toContain('h-6');
    expect(monogram.className).toContain('w-6');
    expect(monogram.className).toContain('rounded-full');
    expect(monogram.textContent?.trim()).toBe('A1');
  });

  it('shows instant editorial loading stage with genre label and hides stale trending cards', () => {
    const el: HTMLElement = fixture.nativeElement;
    const trendingSection = el.querySelector('[aria-labelledby="explore-trending-title"]')!;
    const genrePill = Array.from(trendingSection.querySelectorAll('button')).find(
      (b) => b.getAttribute('aria-pressed') === 'false' && b.textContent?.trim() !== 'Ver Top 50'
    ) as HTMLButtonElement;
    expect(genrePill).toBeTruthy();
    const expectedLabel = genrePill.textContent!.trim();

    genrePill.click();
    isLoadingTrending.set(true);
    fixture.detectChanges();

    expect(trendingSection.getAttribute('aria-busy')).toBe('true');
    const loadingStage = trendingSection.querySelector(
      '[data-testid="explore-trending-loading"]'
    ) as HTMLElement;
    expect(loadingStage).toBeTruthy();
    expect(loadingStage.getAttribute('role')).toBe('status');
    expect(loadingStage.textContent).toContain(`Buscando tendencias de ${expectedLabel}`);
    expect(trendingSection.querySelectorAll('app-explore-book-card').length).toBe(0);
    expect(loadingStage.querySelector('svg')?.getAttribute('class')).toContain(
      'motion-safe:animate-spin'
    );
    expect(loadingStage.querySelector('.motion-safe\\:animate-pulse')).toBeTruthy();
  });

  it('shows instant loading stage for new releases even when previous items exist', () => {
    const el: HTMLElement = fixture.nativeElement;
    const section = el.querySelector('[aria-labelledby="explore-new-releases-title"]')!;

    isLoadingNewReleases.set(true);
    fixture.detectChanges();

    expect(section.getAttribute('aria-busy')).toBe('true');
    const loadingStage = section.querySelector(
      '[data-testid="explore-new-releases-loading"]'
    ) as HTMLElement;
    expect(loadingStage).toBeTruthy();
    expect(loadingStage.textContent).toContain('Buscando novedades recientes');
    expect(section.querySelectorAll('app-explore-book-card').length).toBe(0);
  });

  it('renders recommended sagas section with expandable toggle', () => {
    const el: HTMLElement = fixture.nativeElement;
    const section = el.querySelector('[data-testid="explore-sagas-section"]');
    expect(section).not.toBeNull();
    expect(section?.textContent).toContain('Sagas recomendadas');
    expect(section?.textContent).toContain('Epic Saga 1');

    const toggle = section?.querySelector<HTMLButtonElement>(
      '[data-testid="explore-sagas-toggle"]'
    );
    expect(toggle).not.toBeNull();
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    toggle?.click();
    fixture.detectChanges();
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
  });

  it('supports dedicated Sagas search mode in ExploreSearchBar', async () => {
    const el: HTMLElement = fixture.nativeElement;
    const sagasModeBtn = Array.from(el.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Sagas'
    ) as HTMLButtonElement;
    expect(sagasModeBtn).toBeTruthy();

    sagasModeBtn.click();
    fixture.detectChanges();
    expect(sagasModeBtn.getAttribute('aria-pressed')).toBe('true');

    const input = el.querySelector('#explore-search-input') as HTMLInputElement;
    input.value = 'Epic Saga';
    input.dispatchEvent(new Event('input'));
    const form = el.querySelector('form[role="search"]') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockExploreSagaService.searchSagas).toHaveBeenCalledWith('Epic Saga', {
      signal: expect.any(AbortSignal),
    });
    expect(el.querySelector('[data-testid="explore-search-sagas"]')?.textContent).toContain(
      'Epic Saga 1'
    );
  });

  it('renders Explore controls bar with symmetrical equal-width scope grid and full-width action pair on mobile', () => {
    const el: HTMLElement = fixture.nativeElement;
    const controlsBar = el.querySelector('[data-testid="explore-controls-bar"]') as HTMLElement;
    expect(controlsBar).not.toBeNull();
    expect(controlsBar.className).toContain('w-full');
    expect(controlsBar.className).toContain('md:w-auto');

    const scopeGroup = controlsBar.querySelector('[role="group"]') as HTMLElement;
    expect(scopeGroup.className).toContain('grid');
    expect(scopeGroup.className).toContain('grid-cols-2');
    expect(scopeGroup.className).toContain('sm:grid-cols-4');
    expect(scopeGroup.className).toContain('w-full');
    expect(scopeGroup.className).toContain('sm:w-auto');

    const scopeButtons = Array.from(scopeGroup.querySelectorAll('button'));
    expect(scopeButtons.length).toBe(4);
    for (const btn of scopeButtons) {
      expect(btn.className).toContain('min-h-11');
      expect(btn.className).toContain('w-full');
    }

    const actionsRow = el.querySelector('[data-testid="explore-controls-actions"]') as HTMLElement;
    expect(actionsRow.className).toContain('flex');
    expect(actionsRow.className).toContain('w-full');
    expect(actionsRow.className).toContain('sm:w-auto');

    const refreshBtn = actionsRow.querySelector('button') as HTMLButtonElement;
    const settingsLink = actionsRow.querySelector('a') as HTMLAnchorElement;
    expect(refreshBtn.className).toContain('flex-1');
    expect(refreshBtn.className).toContain('min-h-11');
    expect(refreshBtn.className).toContain('sm:flex-initial');
    expect(settingsLink.className).toContain('min-h-11');
    expect(settingsLink.className).toContain('min-w-11');
    expect(settingsLink.className).toContain('shrink-0');
  });
});
