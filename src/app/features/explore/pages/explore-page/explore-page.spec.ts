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
import {
  EXPLORE_RECOMMENDATIONS_PROVIDER,
  type ExploreRecommendationsProvider,
  type RecommendedExploreBookItem,
} from '../../models/explore-recommendations.model';
import { ExploreDiscoveryService } from '../../services/explore-discovery.service';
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

  beforeEach(async () => {
    vi.clearAllMocks();
    trendingItems.set(Array.from({ length: 15 }, (_, i) => makeBookItem(i + 1)));
    newReleasesItems.set([makeBookItem(101, { title: 'Fresh Novel', author: 'Elena Vance' })]);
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

    const hiddenOnDesktop = section.querySelectorAll('.md\\:hidden');
    expect(hiddenOnDesktop.length).toBe(3);

    toggleBtn.click();
    fixture.detectChanges();

    expect(toggleBtn.textContent).toContain('Mostrar menos');
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');
    expect(section.querySelector('.no-scrollbar')).toBeNull();
    expect(section.querySelectorAll('.md\\:hidden').length).toBe(0);
    expect(section.querySelectorAll('app-explore-book-card').length).toBe(8);
  });
});
