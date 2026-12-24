import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import type { ThemePackId } from '@core/models/theme-pack.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { CoverBlobService } from '@core/services/cover-blob.service';
import { ThemeService } from '@core/services/theme.service';
import { UiStateService } from '@core/services/ui-state.service';
import { UndoHistoryService } from '@core/services/undo-history.service';
import type { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import type { RecommendedExploreBookItem } from '@features/explore/models/explore-recommendations.model';
import { ExploreBackgroundEnrichmentService } from '@features/explore/services/explore-background-enrichment.service';
import { LocalHeuristicRecommendationsProvider } from '@features/explore/services/local-recommendations.provider';
import { DiscoveryShelfWidgetComponent } from './discovery-shelf-widget';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: overrides.id ?? crypto.randomUUID(),
    title: overrides.title ?? 'Dune',
    author: overrides.author ?? 'Frank Herbert',
    totalPages: overrides.totalPages ?? 658,
    currentPage: overrides.currentPage ?? 0,
    status: overrides.status ?? 'pending',
    genre: overrides.genre ?? ['Sci-Fi'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

function makeRecommendation(idx: number): RecommendedExploreBookItem {
  return {
    id: `rec-${idx}`,
    title: `Discovery Book ${idx}`,
    author: `Author ${idx}`,
    authors: [`Author ${idx}`],
    totalPages: 250 + idx * 10,
    coverUrl: `https://covers.example.com/${idx}.jpg`,
    source: 'openlibrary',
    reason: { kind: 'genre', seed: 'Sci-Fi' },
  };
}

interface SetupOptions {
  themePack?: ThemePackId;
  offlineMode?: boolean;
  recommendationsEnabled?: boolean;
  reducedMotion?: boolean;
  recommendations?: readonly RecommendedExploreBookItem[];
  books?: readonly Book[];
}

async function setup(options: SetupOptions = {}) {
  const themePackSig = signal<ThemePackId>(options.themePack ?? 'editorial');
  const offlineModeSig = signal<boolean>(options.offlineMode ?? false);
  const recsEnabledSig = signal<boolean>(options.recommendationsEnabled ?? true);
  const reducedMotionSig = signal<boolean>(options.reducedMotion ?? false);
  const recsSig = signal<readonly RecommendedExploreBookItem[]>(options.recommendations ?? []);
  const scopeSig = signal<'app' | 'es' | 'en' | 'global'>('app');

  const addSpy = vi.fn().mockResolvedValue(undefined);
  const removeSpy = vi.fn().mockResolvedValue(undefined);
  const enqueueHydrationSpy = vi.fn();
  const loadRecsSpy = vi.fn().mockResolvedValue({
    items: recsSig(),
    fetchedAt: Date.now(),
    expiresAt: Date.now() + 86_400_000,
    origin: 'cache',
    isColdStart: false,
    disabled: false,
    signature: 'sig',
  });
  const showToastSpy = vi.fn();

  await TestBed.configureTestingModule({
    imports: [DiscoveryShelfWidgetComponent],
    providers: [
      provideRouter([]),
      I18nService,
      {
        provide: ThemeService,
        useValue: {
          themePack: themePackSig.asReadonly(),
        },
      },
      {
        provide: AppPreferencesService,
        useValue: {
          offlineMode: offlineModeSig.asReadonly(),
          exploreRecommendationsEnabled: recsEnabledSig.asReadonly(),
          exploreLanguageScope: scopeSig.asReadonly(),
          reducedMotion: reducedMotionSig.asReadonly(),
        },
      },
      {
        provide: BooksService,
        useValue: {
          add: addSpy,
          remove: removeSpy,
        },
      },
      {
        provide: ExploreBackgroundEnrichmentService,
        useValue: {
          enqueueBookHydration: enqueueHydrationSpy,
        },
      },
      {
        provide: LocalHeuristicRecommendationsProvider,
        useValue: {
          recommendations: recsSig.asReadonly(),
          loadRecommendations: loadRecsSpy,
        },
      },
      {
        provide: UiStateService,
        useValue: {
          showToast: showToastSpy,
        },
      },
      {
        provide: UndoHistoryService,
        useValue: {
          undoStack: signal([]).asReadonly(),
          undoById: vi.fn().mockResolvedValue(undefined),
        },
      },
      {
        provide: CoverBlobService,
        useValue: {
          getResolvedCover: () => '',
          retainCover: () => undefined,
          releaseCover: () => undefined,
        },
      },
    ],
  }).compileComponents();

  const fixture: ComponentFixture<DiscoveryShelfWidgetComponent> = TestBed.createComponent(
    DiscoveryShelfWidgetComponent
  );
  fixture.componentRef.setInput(
    'books',
    options.books ?? [
      makeBook({ id: 'b-1', title: 'Completed 1', status: 'completed' }),
      makeBook({ id: 'b-2', title: 'Completed 2', status: 'completed' }),
    ]
  );
  fixture.detectChanges();

  return {
    fixture,
    themePackSig,
    offlineModeSig,
    recsEnabledSig,
    recsSig,
    addSpy,
    enqueueHydrationSpy,
    loadRecsSpy,
    showToastSpy,
  };
}

describe('DiscoveryShelfWidgetComponent', () => {
  it('renders up to 5 cached recommendations and saves a book in 1 click', async () => {
    const recs = [1, 2, 3, 4, 5, 6].map(makeRecommendation);
    const { fixture, addSpy, enqueueHydrationSpy, showToastSpy } = await setup({
      recommendations: recs,
    });
    const el: HTMLElement = fixture.nativeElement;

    const cards = el.querySelectorAll('[data-testid="discovery-shelf-card"]');
    expect(cards.length).toBe(5);
    expect(el.querySelector('[data-testid="discovery-shelf-explore-link"]')).toBeTruthy();

    const saveBtn = el.querySelector(
      '[data-testid="discovery-shelf-save-btn"]'
    ) as HTMLButtonElement;
    saveBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(addSpy).toHaveBeenCalledTimes(1);
    const addedBook = addSpy.mock.calls[0][0] as Book;
    expect(addedBook).toMatchObject({
      title: 'Discovery Book 1',
      author: 'Author 1',
      status: 'pending',
      currentPage: 0,
    });
    expect(addedBook.coverUrl).toBeUndefined();
    expect(enqueueHydrationSpy).toHaveBeenCalledWith(addedBook.id, recs[0]);
    expect(showToastSpy).toHaveBeenCalledTimes(1);
    expect(saveBtn.disabled).toBe(true);
  });

  it('falls back to local pending TBR books when offlineMode is true and skips network', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const pendingBooks = [
      makeBook({ id: 'tbr-1', title: 'Pending One', status: 'pending' }),
      makeBook({ id: 'tbr-2', title: 'Pending Two', status: 'pending' }),
    ];
    const { fixture, loadRecsSpy } = await setup({
      offlineMode: true,
      recommendations: [makeRecommendation(1)],
      books: pendingBooks,
    });
    const el: HTMLElement = fixture.nativeElement;

    expect(loadRecsSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(el.querySelectorAll('[data-testid="discovery-shelf-card"]').length).toBe(2);
    expect(el.querySelectorAll('img').length).toBe(0);

    const emitted: Book[] = [];
    fixture.componentInstance.startReading.subscribe((b) => emitted.push(b));
    const startBtn = el.querySelector(
      '[data-testid="discovery-shelf-start-btn"]'
    ) as HTMLButtonElement;
    startBtn.click();
    expect(emitted.length).toBe(1);
    expect(emitted[0].status).toBe('pending');
    fetchSpy.mockRestore();
  });

  it('falls back to local pending TBR books when exploreRecommendationsEnabled is false', async () => {
    const { fixture, loadRecsSpy } = await setup({
      recommendationsEnabled: false,
      recommendations: [makeRecommendation(1)],
      books: [makeBook({ id: 'tbr-1', title: 'Pending Book', status: 'pending' })],
    });
    const el: HTMLElement = fixture.nativeElement;

    expect(loadRecsSpy).not.toHaveBeenCalled();
    expect(el.querySelector('[data-shelf-mode="tbr"]')).toBeTruthy();
    expect(el.querySelectorAll('[data-testid="discovery-shelf-start-btn"]').length).toBe(1);
  });

  it('hides the shelf cleanly when both recommendations and pending books are empty', async () => {
    const { fixture } = await setup({
      recommendations: [],
      books: [makeBook({ id: 'c-1', status: 'completed' })],
    });
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="discovery-shelf-widget"]')).toBeNull();
  });

  it('renders editorial gallery ledge, minimal hairline ledge, and cozy feline wooden shelf with vignettes', async () => {
    const { fixture, themePackSig } = await setup({
      themePack: 'editorial',
      recommendations: [makeRecommendation(1)],
    });
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('[data-testid="editorial-shelf-ledge"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="feline-shelf-ledge"]')).toBeNull();
    expect(el.querySelector('[data-testid="feline-floating-vignette"]')).toBeNull();

    themePackSig.set('minimal');
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="minimal-shelf-ledge"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="feline-shelf-ledge"]')).toBeNull();
    expect(el.querySelector('[data-testid="feline-floating-vignette"]')).toBeNull();

    themePackSig.set('feline');
    fixture.detectChanges();
    const felineLedge = el.querySelector('[data-testid="feline-shelf-ledge"]');
    expect(felineLedge).toBeTruthy();
    expect(felineLedge?.getAttribute('aria-hidden')).toBe('true');
    expect(felineLedge?.querySelector('.feline-wood-tabletop')).toBeTruthy();
    expect(felineLedge?.querySelector('.feline-wood-plank-bevel')).toBeTruthy();
    expect(felineLedge?.querySelectorAll('svg').length).toBeGreaterThanOrEqual(2);
    const vignette = el.querySelector('[data-testid="feline-floating-vignette"]');
    expect(vignette).toBeTruthy();
    expect(vignette?.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelector('[data-testid="minimal-shelf-ledge"]')).toBeNull();
    expect(el.querySelector('[data-testid="editorial-shelf-ledge"]')).toBeNull();
  });

  it('uses a single-row flex-nowrap track with hidden scrollbar and no wrapping grid', async () => {
    const recs = [1, 2, 3, 4, 5].map(makeRecommendation);
    const { fixture } = await setup({ recommendations: recs });
    const el: HTMLElement = fixture.nativeElement;

    const track = el.querySelector('[data-testid="discovery-shelf-track"]') as HTMLElement;
    expect(track).toBeTruthy();
    expect(track.classList.contains('flex')).toBe(true);
    expect(track.classList.contains('flex-nowrap')).toBe(true);
    expect(track.classList.contains('no-scrollbar')).toBe(true);
    expect(track.className).not.toContain('md:grid-cols-4');
    expect(track.className).not.toContain('lg:grid-cols-5');
    expect(el.querySelectorAll('[data-testid="discovery-shelf-card"]').length).toBe(5);
  });

  it('shows overflow chevrons with aria labels and scrolls respecting reducedMotion', async () => {
    const recs = [1, 2, 3, 4, 5].map(makeRecommendation);
    const { fixture } = await setup({ recommendations: recs, reducedMotion: true });
    const el: HTMLElement = fixture.nativeElement;

    const track = el.querySelector('[data-testid="discovery-shelf-track"]') as HTMLElement;
    const scrollBySpy = vi.fn();
    Object.defineProperty(track, 'scrollWidth', { configurable: true, value: 1200 });
    Object.defineProperty(track, 'clientWidth', { configurable: true, value: 600 });
    Object.defineProperty(track, 'scrollLeft', { configurable: true, writable: true, value: 0 });
    Object.defineProperty(track, 'scrollBy', { configurable: true, value: scrollBySpy });

    track.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="discovery-shelf-scroll-left"]')).toBeNull();
    const rightBtn = el.querySelector(
      '[data-testid="discovery-shelf-scroll-right"]'
    ) as HTMLButtonElement;
    expect(rightBtn).toBeTruthy();
    expect(rightBtn.getAttribute('aria-label')).toBeTruthy();

    rightBtn.click();
    expect(scrollBySpy).toHaveBeenCalledWith({
      left: expect.any(Number),
      behavior: 'auto',
    });

    track.scrollLeft = 200;
    track.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();

    const leftBtn = el.querySelector(
      '[data-testid="discovery-shelf-scroll-left"]'
    ) as HTMLButtonElement;
    expect(leftBtn).toBeTruthy();
    expect(leftBtn.getAttribute('aria-label')).toBeTruthy();
  });

  it('bounds edge fades and chevrons inside the track container above the shelf ledge', async () => {
    const recs = [1, 2, 3, 4, 5].map(makeRecommendation);
    const { fixture, themePackSig } = await setup({
      themePack: 'feline',
      recommendations: recs,
    });
    const el: HTMLElement = fixture.nativeElement;

    const trackContainer = el.querySelector(
      '[data-testid="discovery-shelf-track-container"]'
    ) as HTMLElement;
    const track = el.querySelector('[data-testid="discovery-shelf-track"]') as HTMLElement;
    const felineLedge = el.querySelector('[data-testid="feline-shelf-ledge"]') as HTMLElement;

    expect(trackContainer).toBeTruthy();
    expect(trackContainer.classList.contains('relative')).toBe(true);
    expect(trackContainer.classList.contains('min-w-0')).toBe(true);
    expect(trackContainer.contains(track)).toBe(true);
    expect(trackContainer.contains(felineLedge)).toBe(false);

    Object.defineProperty(track, 'scrollWidth', { configurable: true, value: 1200 });
    Object.defineProperty(track, 'clientWidth', { configurable: true, value: 600 });
    Object.defineProperty(track, 'scrollLeft', { configurable: true, writable: true, value: 200 });
    track.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();

    const leftFade = el.querySelector('[data-testid="discovery-shelf-fade-left"]') as HTMLElement;
    const rightFade = el.querySelector('[data-testid="discovery-shelf-fade-right"]') as HTMLElement;
    const leftBtn = el.querySelector('[data-testid="discovery-shelf-scroll-left"]') as HTMLElement;
    const rightBtn = el.querySelector(
      '[data-testid="discovery-shelf-scroll-right"]'
    ) as HTMLElement;

    expect(trackContainer.contains(leftFade)).toBe(true);
    expect(trackContainer.contains(rightFade)).toBe(true);
    expect(trackContainer.contains(leftBtn)).toBe(true);
    expect(trackContainer.contains(rightBtn)).toBe(true);

    expect(leftFade.classList.contains('bottom-2')).toBe(true);
    expect(rightFade.classList.contains('bottom-2')).toBe(true);
    expect(track.classList.contains('shelf-track-fade-left')).toBe(true);
    expect(track.classList.contains('shelf-track-fade-right')).toBe(true);

    themePackSig.set('editorial');
    fixture.detectChanges();
    const editorialFadeLeft = el.querySelector(
      '[data-testid="discovery-shelf-fade-left"]'
    ) as HTMLElement;
    const editorialLedge = el.querySelector('[data-testid="editorial-shelf-ledge"]') as HTMLElement;
    expect(editorialFadeLeft.classList.contains('bottom-0')).toBe(true);
    expect(editorialFadeLeft.classList.contains('bottom-2')).toBe(false);
    expect(trackContainer.contains(editorialLedge)).toBe(false);
  });

  it('exposes accessible labels and emits explorePreview on card click', async () => {
    const rec = makeRecommendation(1);
    const { fixture } = await setup({ recommendations: [rec] });
    const el: HTMLElement = fixture.nativeElement;

    const section = el.querySelector('[data-testid="discovery-shelf-widget"]');
    expect(section?.getAttribute('aria-label')).toBeTruthy();

    const previewed: string[] = [];
    fixture.componentInstance.explorePreview.subscribe((item) => previewed.push(item.id));
    const coverBtn = el.querySelector(
      '[data-testid="discovery-shelf-card"] button'
    ) as HTMLButtonElement;
    expect(coverBtn.getAttribute('aria-label')).toBeTruthy();
    coverBtn.click();
    expect(previewed).toEqual([rec.id]);
  });
});
