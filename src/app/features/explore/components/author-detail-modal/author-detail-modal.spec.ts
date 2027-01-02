import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { UiStateService } from '@core/services/ui-state.service';
import { BooksService } from '@domain/books/services/books.service';
import type { ExploreAuthorWorksResult } from '../../models/explore.model';
import type { ExploreSagaItem } from '../../models/explore-saga.model';
import { AuthorProfileService } from '../../services/author-profile.service';
import { ExploreSagaService } from '../../services/explore-saga.service';
import { AuthorDetailModal } from './author-detail-modal';

describe('AuthorDetailModal', () => {
  let fixture: ComponentFixture<AuthorDetailModal>;
  let mockLoadAuthorProfile: ReturnType<typeof vi.fn>;
  let mockLoadAuthorSagas: ReturnType<typeof vi.fn>;
  let uiState: UiStateService;

  const sampleAuthorSaga: ExploreSagaItem = {
    id: 'saga:kingkiller',
    title: 'The Kingkiller Chronicle',
    normalizedKey: 'the-kingkiller-chronicle',
    authors: ['Patrick Rothfuss'],
    expectedVolumes: 3,
    publicationStatus: 'hiatus',
    genres: ['fantasy'],
    coverUrls: [],
    source: 'wikidata',
    fetchedAt: Date.now(),
    volumes: [
      {
        id: 'vol-1',
        title: 'The Name of the Wind',
        author: 'Patrick Rothfuss',
        volumeNumber: 1,
      },
    ],
  };

  const longBio = 'A'.repeat(300) + ' end of biography.';

  const enrichedProfile: ExploreAuthorWorksResult = {
    author: {
      name: 'Patrick Rothfuss',
      normalizedName: 'patrick rothfuss',
      workCount: 1,
      topGenres: ['Fantasy'],
      birthYear: 1973,
      country: 'American',
      photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/rothfuss.jpg',
      bio: longBio,
    },
    books: [
      {
        id: 'ol:/works/OL1W',
        title: 'The Name of the Wind',
        author: 'Patrick Rothfuss',
        authors: ['Patrick Rothfuss'],
        publicationYear: 2007,
        language: 'en',
        source: 'openlibrary',
      },
    ],
    fetchedAt: Date.now(),
  };

  beforeEach(async () => {
    mockLoadAuthorProfile = vi.fn().mockResolvedValue(enrichedProfile);
    mockLoadAuthorSagas = vi.fn().mockResolvedValue({
      items: [sampleAuthorSaga],
      origin: 'network',
      fetchedAt: Date.now(),
    });

    await TestBed.configureTestingModule({
      imports: [AuthorDetailModal],
      providers: [
        provideRouter([]),
        I18nService,
        AppPreferencesService,
        UiStateService,
        BooksService,
        {
          provide: AuthorProfileService,
          useValue: {
            loadAuthorProfile: mockLoadAuthorProfile,
          },
        },
        {
          provide: ExploreSagaService,
          useValue: {
            loadAuthorSagas: mockLoadAuthorSagas,
            hydrateSagaVolumes: vi.fn(async (saga: ExploreSagaItem) => saga),
          },
        },
      ],
    }).compileComponents();

    uiState = TestBed.inject(UiStateService);
    await TestBed.inject(I18nService).setLocale('en');
    fixture = TestBed.createComponent(AuthorDetailModal);
    fixture.componentRef.setInput('authorName', 'Patrick Rothfuss');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('renders enriched author portrait, lifespan, country, genres, and bibliography', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Patrick Rothfuss');
    expect(el.textContent).toContain('b. 1973');
    expect(el.textContent).toContain('American');
    expect(el.textContent).toContain('Fantasy');
    expect(el.textContent).toContain('The Name of the Wind');

    const img = el.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/rothfuss.jpg'
    );
  });

  it('hides the portrait gracefully when image loading fails', () => {
    const el: HTMLElement = fixture.nativeElement;
    const img = el.querySelector('img');
    expect(img).not.toBeNull();

    img?.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(el.querySelector('header img')).toBeNull();
  });

  it('toggles expandable biography text when bio exceeds preview limit', () => {
    const el: HTMLElement = fixture.nativeElement;
    const toggleBtn = el.querySelector(
      '[data-testid="author-bio-toggle-btn"]'
    ) as HTMLButtonElement | null;
    expect(toggleBtn).not.toBeNull();
    expect(toggleBtn?.textContent).toContain('Read more');

    toggleBtn?.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('end of biography.');
    expect(toggleBtn?.textContent).toContain('Read less');
  });

  it('emits closed on Escape key and releases scroll lock on destroy', () => {
    vi.useFakeTimers();
    try {
      const closedSpy = vi.fn();
      fixture.componentInstance.closed.subscribe(closedSpy);

      const acquireSpy = vi.spyOn(uiState, 'releaseScrollLock');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(closedSpy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(1);

      fixture.destroy();
      expect(acquireSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('separates preferred-language editions from original/other editions and auto-expands when preferred < 4', async () => {
    mockLoadAuthorProfile.mockResolvedValue({
      ...enrichedProfile,
      books: [
        {
          id: 'es-1',
          title: 'El nombre del viento',
          author: 'Patrick Rothfuss',
          authors: ['Patrick Rothfuss'],
          language: 'spa',
          source: 'openlibrary',
        },
        {
          id: 'en-1',
          title: 'The Name of the Wind',
          author: 'Patrick Rothfuss',
          authors: ['Patrick Rothfuss'],
          language: 'eng',
          source: 'openlibrary',
        },
        {
          id: 'fr-1',
          title: 'Le Nom du vent',
          author: 'Patrick Rothfuss',
          authors: ['Patrick Rothfuss'],
          language: 'fra',
          source: 'openlibrary',
        },
      ],
    });

    await TestBed.inject(I18nService).setLocale('es');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const preferredSection = el.querySelector('[data-testid="author-preferred-editions"]');
    const originalSection = el.querySelector('[data-testid="author-original-editions"]');
    const toggleBtn = el.querySelector(
      '[data-testid="author-original-editions-toggle"]'
    ) as HTMLButtonElement | null;

    expect(preferredSection?.textContent).toContain('El nombre del viento');
    expect(preferredSection?.textContent).not.toContain('Le Nom du vent');
    expect(originalSection?.textContent).toContain('The Name of the Wind');
    expect(originalSection?.textContent).toContain('Le Nom du vent');
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('true');

    const badges = Array.from(
      originalSection?.querySelectorAll('[data-testid="explore-book-card-lang-badge"]') ?? []
    ).map((node) => node.textContent?.trim());
    expect(badges).toEqual(['EN', 'FR']);
  });

  it('collapses original/other editions by default when preferred >= 4 and toggles on click', async () => {
    mockLoadAuthorProfile.mockResolvedValue({
      ...enrichedProfile,
      books: [
        ...Array.from({ length: 4 }, (_, index) => ({
          id: `en-${index}`,
          title: `English Book ${index + 1}`,
          author: 'Patrick Rothfuss',
          authors: ['Patrick Rothfuss'],
          language: 'en',
          source: 'openlibrary' as const,
        })),
        {
          id: 'ja-1',
          title: '風の名前',
          author: 'Patrick Rothfuss',
          authors: ['Patrick Rothfuss'],
          language: 'jpn',
          source: 'openlibrary' as const,
        },
      ],
    });

    fixture.componentRef.setInput('authorName', 'Brandon Sanderson');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const toggleBtn = el.querySelector(
      '[data-testid="author-original-editions-toggle"]'
    ) as HTMLButtonElement | null;
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('[data-testid="author-original-editions-grid"]')).toBeNull();

    toggleBtn?.click();
    fixture.detectChanges();
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('true');
    expect(
      el.querySelector('[data-testid="author-original-editions-grid"]')?.textContent
    ).toContain('風の名前');
  });

  it('renders author sagas section above bibliography and opens saga preview without closing author modal on first Escape', async () => {
    const el: HTMLElement = fixture.nativeElement;
    const sagasSection = el.querySelector('[data-testid="author-sagas-section"]');
    expect(sagasSection).not.toBeNull();
    expect(sagasSection?.textContent).toContain('The Kingkiller Chronicle');
    expect(mockLoadAuthorSagas).toHaveBeenCalledWith('Patrick Rothfuss', {
      signal: expect.any(AbortSignal),
    });

    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);

    sagasSection?.querySelector<HTMLButtonElement>('[data-testid="explore-saga-card"]')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(document.querySelector('[data-testid="explore-saga-preview-modal"]')).not.toBeNull();

    // First Escape closes only the saga preview modal
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(closedSpy).not.toHaveBeenCalled();

    // Second Escape closes the author modal
    vi.useFakeTimers();
    try {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(closedSpy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
