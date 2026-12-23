import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DockPositionService } from '@core/services/dock-position.service';
import { TopHeaderComponent, isPrimaryHeaderRoute } from './top-header';

describe('TopHeaderComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [TopHeaderComponent],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
  });

  describe('isPrimaryHeaderRoute', () => {
    it('returns true for the 5 primary workspace routes (with query/hash/trailing slash)', () => {
      expect(isPrimaryHeaderRoute('/')).toBe(true);
      expect(isPrimaryHeaderRoute('/books')).toBe(true);
      expect(isPrimaryHeaderRoute('/books/')).toBe(true);
      expect(isPrimaryHeaderRoute('/books?status=reading')).toBe(true);
      expect(isPrimaryHeaderRoute('/series')).toBe(true);
      expect(isPrimaryHeaderRoute('/explore#trending')).toBe(true);
      expect(isPrimaryHeaderRoute('/stats')).toBe(true);
    });

    it('returns false for secondary and immersive routes', () => {
      expect(isPrimaryHeaderRoute('/reader/book-1')).toBe(false);
      expect(isPrimaryHeaderRoute('/reader')).toBe(false);
      expect(isPrimaryHeaderRoute('/settings')).toBe(false);
      expect(isPrimaryHeaderRoute('/settings?tab=general')).toBe(false);
      expect(isPrimaryHeaderRoute('/about')).toBe(false);
      expect(isPrimaryHeaderRoute('/books/book-123')).toBe(false);
    });
  });

  it('deduplicates desktop brand logo based on dock position while keeping mobile logo', () => {
    const fixture = TestBed.createComponent(TopHeaderComponent);
    const dockPosition = TestBed.inject(DockPositionService);
    const host = fixture.nativeElement as HTMLElement;

    for (const pos of ['left', 'right', 'top'] as const) {
      dockPosition.setDesktopPosition(pos);
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="top-header-logo-desktop"]')).toBeNull();
      expect(host.querySelector('[data-testid="top-header-logo-mobile"]')).not.toBeNull();
    }

    dockPosition.setDesktopPosition('bottom');
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="top-header-logo-desktop"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="top-header-logo-mobile"]')).not.toBeNull();
  });

  it('emits openSearch and openAddBook from desktop and mobile triggers', () => {
    const fixture = TestBed.createComponent(TopHeaderComponent);
    const searchSpy = vi.fn();
    const addBookSpy = vi.fn();
    fixture.componentInstance.openSearch.subscribe(searchSpy);
    fixture.componentInstance.openAddBook.subscribe(addBookSpy);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('[data-testid="top-header-search-desktop"]') as HTMLButtonElement).click();
    (host.querySelector('[data-testid="top-header-search-mobile"]') as HTMLButtonElement).click();
    (host.querySelector('[data-testid="top-header-add-book-btn"]') as HTMLButtonElement).click();

    expect(searchSpy).toHaveBeenCalledTimes(2);
    expect(addBookSpy).toHaveBeenCalledTimes(1);
  });

  it('renders reading streak pill with tabular-nums, active state, and /stats link', () => {
    const fixture = TestBed.createComponent(TopHeaderComponent);
    fixture.componentRef.setInput('currentStreak', 0);
    fixture.componentRef.setInput('hasReadToday', false);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const pill = host.querySelector('[data-testid="top-header-streak-pill"]') as HTMLAnchorElement;
    expect(pill.getAttribute('href')).toBe('/stats');
    expect(pill.className).toContain('tabular-nums');
    expect(pill.textContent?.trim()).toContain('Racha');
    expect(pill.className).not.toContain('bg-accent-soft/80');

    fixture.componentRef.setInput('currentStreak', 7);
    fixture.componentRef.setInput('hasReadToday', true);
    fixture.detectChanges();

    expect(pill.textContent?.trim()).toContain('7 d');
    expect(pill.getAttribute('aria-label')).toContain('7');
    expect(pill.className).toContain('bg-accent-soft/80');
  });

  it('offsets sticky header when mobile or desktop dock is snapped to top and avoids transition-all', () => {
    const fixture = TestBed.createComponent(TopHeaderComponent);
    const dockPosition = TestBed.inject(DockPositionService);
    const host = fixture.nativeElement as HTMLElement;

    dockPosition.setMobilePosition('bottom');
    dockPosition.setDesktopPosition('left');
    fixture.detectChanges();

    const header = host.querySelector('[data-testid="top-header"]') as HTMLElement;
    expect(header.className).toContain('top-0');
    expect(header.className).toContain('md:top-0');
    expect(host.innerHTML).not.toContain('transition-all');

    dockPosition.setMobilePosition('top');
    dockPosition.setDesktopPosition('top');
    fixture.detectChanges();

    expect(header.className).toContain('top-20');
    expect(header.className).toContain('md:top-20');
  });

  it('aligns desktop search bar flush left and hides empty left wrapper when dock is at top', () => {
    const fixture = TestBed.createComponent(TopHeaderComponent);
    const dockPosition = TestBed.inject(DockPositionService);
    const host = fixture.nativeElement as HTMLElement;

    dockPosition.setDesktopPosition('top');
    fixture.detectChanges();

    const searchBtn = host.querySelector(
      '[data-testid="top-header-search-desktop"]'
    ) as HTMLElement;
    const logoWrapper = host.querySelector('[data-testid="top-header-logo-mobile"]')?.parentElement;
    expect(searchBtn.classList.contains('md:mr-auto')).toBe(true);
    expect(logoWrapper?.classList.contains('md:hidden')).toBe(true);

    for (const pos of ['left', 'right', 'bottom'] as const) {
      dockPosition.setDesktopPosition(pos);
      fixture.detectChanges();
      expect(searchBtn.classList.contains('md:mr-auto')).toBe(false);
      expect(logoWrapper?.classList.contains('md:hidden')).toBe(false);
    }
  });
});
