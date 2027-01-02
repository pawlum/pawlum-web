import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { ThemeService } from '../../../../core/services/theme.service';
import { Book } from '@domain/books/models/book.model';
import { SagaAggregation } from '@domain/series/models/series.model';
import { SagaBentoCardComponent } from './saga-bento-card';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: overrides.id ?? 'book-1',
    title: overrides.title ?? 'El imperio final',
    author: overrides.author ?? 'Brandon Sanderson',
    status: overrides.status ?? 'reading',
    totalPages: overrides.totalPages ?? 600,
    currentPage: overrides.currentPage ?? 300,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

function makeSaga(overrides: Partial<SagaAggregation> = {}): SagaAggregation {
  const b1 = makeBook({
    id: 'b1',
    title: 'Libro 1',
    status: 'completed',
    totalPages: 500,
    currentPage: 500,
    series: { id: 'saga-1', name: 'Nacidos de la bruma', volumeNumber: 1 },
  });
  const b2 = makeBook({
    id: 'b2',
    title: 'Libro 2',
    status: 'reading',
    totalPages: 600,
    currentPage: 300,
    series: { id: 'saga-1', name: 'Nacidos de la bruma', volumeNumber: 2 },
  });

  return {
    id: 'saga-1',
    normalizedKey: 'nacidos de la bruma',
    name: 'Nacidos de la bruma',
    authors: ['Brandon Sanderson'],
    books: [b1, b2],
    timelineSlots: [
      { volumeNumber: 1, kind: 'owned', book: b1 },
      { volumeNumber: 2, kind: 'owned', book: b2 },
    ],
    ownedCount: 2,
    totalTargetVolumes: 2,
    completedCount: 1,
    readingCount: 1,
    pendingCount: 0,
    abandonedCount: 0,
    discardedCount: 0,
    isDropped: false,
    missingVolumes: [],
    totalPages: 1100,
    readPages: 800,
    progressPercent: 73,
    totalReadingMinutes: 125,
    nextBookToRead: b2,
    statusCategory: 'reading',
    bentoScale: 'compact',
    lastActivityAt: '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

describe('SagaBentoCardComponent', () => {
  let fixture: ComponentFixture<SagaBentoCardComponent>;
  let component: SagaBentoCardComponent;
  let themeService: ThemeService;
  let appPreferences: AppPreferencesService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SagaBentoCardComponent],
    }).compileComponents();

    themeService = TestBed.inject(ThemeService);
    appPreferences = TestBed.inject(AppPreferencesService);
    themeService.setThemePack('feline');
    appPreferences.setPreference('adaptiveCoverTint', true);

    fixture = TestBed.createComponent(SagaBentoCardComponent);
    component = fixture.componentInstance;
  });

  it('should use uniform host classes regardless of legacy bentoScale', () => {
    for (const scale of ['compact', 'medium', 'showcase'] as const) {
      fixture.componentRef.setInput('saga', makeSaga({ bentoScale: scale }));
      fixture.detectChanges();

      expect(fixture.nativeElement.className).toContain('saga-card-contain');
      expect(fixture.nativeElement.className).toContain('min-w-0');
      expect(fixture.nativeElement.className).not.toContain('md:col-span-6');
      expect(fixture.nativeElement.className).not.toContain('md:col-span-12');
      expect(fixture.nativeElement.className).not.toContain('col-span-full');
    }
  });

  it('should render showcase mode with isolated fanned covers, +N overflow pill, shelf ledge, and segmented progress', () => {
    const books = Array.from({ length: 6 }, (_, i) =>
      makeBook({
        id: `b${i + 1}`,
        title: `Tomo ${i + 1}`,
        status: i < 2 ? 'completed' : 'pending',
        series: { id: 'saga-big', name: 'Archivo de las tormentas', volumeNumber: i + 1 },
      })
    );
    const saga = makeSaga({
      name: 'Archivo de las tormentas',
      books,
      ownedCount: 6,
      timelineSlots: books.map((book, i) => ({ volumeNumber: i + 1, kind: 'owned', book })),
      averageRating: 9.2,
      totalReadingMinutes: 135,
      readPages: 800,
      totalPages: 2400,
      missingVolumes: [7],
      metadata: {
        id: 'm1',
        normalizedKey: 'archivo de las tormentas',
        name: 'Archivo de las tormentas',
        publicationStatus: 'ongoing',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    });

    fixture.componentRef.setInput('viewMode', 'showcase');
    fixture.componentRef.setInput('saga', saga);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const stage = el.querySelector('[data-testid="saga-showcase-stage"]') as HTMLElement;
    expect(stage).toBeTruthy();
    expect(stage.className).toContain('isolate');

    const fanCovers = stage.querySelectorAll('.saga-fan-cover');
    expect(fanCovers.length).toBe(4);

    const moreBadge = el.querySelector('[data-testid="saga-more-covers-badge"]') as HTMLElement;
    expect(moreBadge).toBeTruthy();
    expect(moreBadge.textContent?.trim()).toBe('+2 más');

    const ledge = el.querySelector('[data-testid="saga-shelf-ledge"]') as HTMLElement;
    expect(ledge.getAttribute('data-shelf-style')).toBe('feline');
    expect(ledge.className).toContain('saga-shelf-ledge-feline');

    expect(el.querySelector('app-saga-segmented-progress')).toBeTruthy();
    expect(el.querySelector('[data-testid="saga-yarn-ball-indicator"]')).toBeTruthy();

    const text = el.textContent ?? '';
    expect(text).toContain('800/2400');
    expect(text).toContain('9.2/10');
    expect(text).toContain('2h 15m');
    expect(text).toContain('En publicación');
    expect(text).toContain('1 faltante');
  });

  it('should render clean architectural ledge and CheckCircle2 in non-feline themes', () => {
    themeService.setThemePack('editorial');
    fixture.componentRef.setInput('viewMode', 'showcase');
    fixture.componentRef.setInput('saga', makeSaga({ nextBookToRead: null, progressPercent: 100 }));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const ledge = el.querySelector('[data-testid="saga-shelf-ledge"]') as HTMLElement;
    expect(ledge.getAttribute('data-shelf-style')).toBe('clean');
    expect(ledge.className).toContain('saga-shelf-ledge-clean');
    expect(el.querySelector('[data-testid="saga-card-feline-paw"]')).toBeNull();
    expect(el.querySelector('[data-testid="saga-yarn-ball-indicator"]')).toBeNull();
    expect(el.textContent).toContain('Saga al día');
  });

  it('should render feline paw completion seal when completed in feline theme', () => {
    themeService.setThemePack('feline');
    fixture.componentRef.setInput('viewMode', 'showcase');
    fixture.componentRef.setInput('saga', makeSaga({ nextBookToRead: null, progressPercent: 100 }));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="saga-card-feline-paw"]')).toBeTruthy();
    expect(el.textContent).toContain('Saga al día');
  });

  it('should disable --book-tint when adaptiveCoverTint preference is false', () => {
    appPreferences.setPreference('adaptiveCoverTint', false);
    fixture.componentRef.setInput('viewMode', 'showcase');
    fixture.componentRef.setInput('saga', makeSaga());
    fixture.detectChanges();

    const article = fixture.nativeElement.querySelector('article') as HTMLElement;
    const stage = fixture.nativeElement.querySelector(
      '[data-testid="saga-showcase-stage"]'
    ) as HTMLElement;
    expect(article.getAttribute('data-book-tint-active')).toBeNull();
    expect(stage.getAttribute('data-book-tint-active')).toBeNull();
  });

  it('should render compact mode with isolated 2-cover stack, sm segmented progress, and quick CTA', () => {
    const b1 = makeBook({ id: 'b1', title: 'Libro 1', status: 'completed' });
    const b2 = makeBook({ id: 'b2', title: 'Libro 2', status: 'reading' });
    const b3 = makeBook({ id: 'b3', title: 'Libro 3', status: 'pending' });
    const saga = makeSaga({
      books: [b1, b2, b3],
      ownedCount: 3,
      timelineSlots: [
        { volumeNumber: 1, kind: 'owned', book: b1 },
        { volumeNumber: 2, kind: 'owned', book: b2 },
        { volumeNumber: 3, kind: 'owned', book: b3 },
      ],
      nextBookToRead: b2,
    });

    fixture.componentRef.setInput('viewMode', 'compact');
    fixture.componentRef.setInput('saga', saga);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="saga-showcase-stage"]')).toBeNull();

    const compactCovers = el.querySelector('[data-testid="saga-compact-covers"]') as HTMLElement;
    expect(compactCovers).toBeTruthy();
    expect(compactCovers.className).toContain('isolate');
    expect(compactCovers.querySelectorAll('button').length).toBe(2);

    const progressHost = el.querySelector('app-saga-segmented-progress') as HTMLElement;
    expect(progressHost).toBeTruthy();
    expect(el.querySelector('[data-testid="saga-segmented-progress"]')?.className).toContain('h-4');
  });

  it('should emit openBook without bubbling to openSaga when clicking a cover in showcase or compact mode', () => {
    for (const mode of ['showcase', 'compact'] as const) {
      const saga = makeSaga();
      fixture.componentRef.setInput('viewMode', mode);
      fixture.componentRef.setInput('saga', saga);
      fixture.detectChanges();

      const openSagaSpy = vi.fn();
      const openBookSpy = vi.fn();
      const sub1 = component.openSaga.subscribe(openSagaSpy);
      const sub2 = component.openBook.subscribe(openBookSpy);

      const bookBtn = fixture.nativeElement.querySelector(
        'button[aria-label="Libro 1"]'
      ) as HTMLButtonElement;
      expect(bookBtn).toBeTruthy();
      bookBtn.click();

      expect(openBookSpy).toHaveBeenCalledWith('b1');
      expect(openSagaSpy).not.toHaveBeenCalled();

      sub1.unsubscribe();
      sub2.unsubscribe();
    }
  });

  it('should emit continueBook without bubbling to openSaga when clicking smart CTA', () => {
    const saga = makeSaga();
    fixture.componentRef.setInput('viewMode', 'showcase');
    fixture.componentRef.setInput('saga', saga);
    fixture.detectChanges();

    const openSagaSpy = vi.fn();
    const continueSpy = vi.fn();
    component.openSaga.subscribe(openSagaSpy);
    component.continueBook.subscribe(continueSpy);

    const ctaBtn = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>
    ).find((btn) => btn.textContent?.includes('Continuar saga'));
    expect(ctaBtn).toBeTruthy();
    ctaBtn!.click();

    expect(continueSpy).toHaveBeenCalledWith(saga.nextBookToRead);
    expect(openSagaSpy).not.toHaveBeenCalled();
  });

  it('should emit openSaga when clicking the card container', () => {
    const saga = makeSaga();
    fixture.componentRef.setInput('saga', saga);
    fixture.detectChanges();

    const openSagaSpy = vi.fn();
    component.openSaga.subscribe(openSagaSpy);

    const article = fixture.nativeElement.querySelector('article') as HTMLElement;
    article.click();
    expect(openSagaSpy).toHaveBeenCalledWith(saga);
  });

  it('should render discontinued pill and footer status when saga is dropped', () => {
    fixture.componentRef.setInput('viewMode', 'showcase');
    fixture.componentRef.setInput(
      'saga',
      makeSaga({ isDropped: true, nextBookToRead: null, missingVolumes: [3] })
    );
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="saga-card-discontinued-badge"]')).toBeTruthy();
    expect(el.textContent).not.toContain('1 faltante');
  });
});
