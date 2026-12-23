import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AppPreferencesService } from '../../services/app-preferences.service';
import { DockPositionService } from '../../services/dock-position.service';
import { ThemeService } from '../../services/theme.service';
import { UiStateService } from '../../services/ui-state.service';
import { SidebarComponent } from './sidebar';

@Component({ selector: 'app-dummy-route', standalone: true, template: '' })
class DummyRouteComponent {}

describe('SidebarComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([
          { path: '', component: DummyRouteComponent },
          { path: 'books', component: DummyRouteComponent },
          { path: 'series', component: DummyRouteComponent },
          { path: 'stats', component: DummyRouteComponent },
          { path: 'explore', component: DummyRouteComponent },
          { path: 'settings', component: DummyRouteComponent },
          { path: 'about', component: DummyRouteComponent },
        ]),
      ],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should use hidden md:flex on host so tablet viewports remain supported (regression)', async () => {
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const hostEl = fixture.nativeElement as HTMLElement;
    expect(hostEl.classList.contains('hidden')).toBe(true);
    expect(hostEl.classList.contains('md:flex')).toBe(true);
    expect(hostEl.classList.contains('lg:flex')).toBe(false);
  });

  it('should toggle collapse state and update aside width in left and right vertical modes', async () => {
    const fixture = TestBed.createComponent(SidebarComponent);
    const uiState = TestBed.inject(UiStateService);
    const dockPosition = TestBed.inject(DockPositionService);
    fixture.detectChanges();

    const aside = (fixture.nativeElement as HTMLElement).querySelector('aside');
    expect(aside?.style.width).toBe('240px');
    expect(aside?.classList.contains('left-0')).toBe(true);

    const collapseBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'button[aria-label="Contraer barra lateral"]'
    ) as HTMLButtonElement | null;
    expect(collapseBtn).not.toBeNull();

    collapseBtn?.click();
    fixture.detectChanges();

    expect(uiState.isSidebarCollapsed()).toBe(true);
    expect(aside?.style.width).toBe('68px');

    dockPosition.setDesktopPosition('right');
    fixture.detectChanges();
    const rightAside = (fixture.nativeElement as HTMLElement).querySelector('aside');
    expect(rightAside?.classList.contains('right-0')).toBe(true);
    expect(rightAside?.style.width).toBe('68px');
  });

  it('should match root "/" strictly and trigger create modal & theme toggle', async () => {
    const router = TestBed.inject(Router);
    const uiState = TestBed.inject(UiStateService);
    const themeService = TestBed.inject(ThemeService);
    const appPreferences = TestBed.inject(AppPreferencesService);
    appPreferences.setPreference('showTopHeader', false);

    const fixture = TestBed.createComponent(SidebarComponent);
    await router.navigateByUrl('/books');
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const homeLink = root.querySelector('a[href="/"]');
    const booksLink = root.querySelector('a[href="/books"]');
    const seriesLink = root.querySelector('a[href="/series"]');
    const exploreLink = root.querySelector('a[href="/explore"]');
    expect(homeLink?.classList.contains('font-semibold')).toBe(false);
    expect(booksLink?.classList.contains('font-semibold')).toBe(true);
    expect(seriesLink).not.toBeNull();
    expect(exploreLink).not.toBeNull();

    const createBtn = root.querySelector(
      'button[aria-label="Crear nuevo libro"]'
    ) as HTMLButtonElement | null;
    createBtn?.click();
    expect(uiState.isCreateModalOpen()).toBe(true);

    const initialDark = themeService.isDark();
    const themeBtn = root.querySelector(
      'button[aria-label="Cambiar a tema oscuro"]'
    ) as HTMLButtonElement;
    themeBtn.click();
    expect(themeService.isDark()).toBe(!initialDark);
  });

  it('should open quick-dock popover, switch to top/bottom horizontal mode, and close on Escape', async () => {
    const dockPosition = TestBed.inject(DockPositionService);
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const quickDockBtn = root.querySelector(
      'button[aria-label="Cambiar posición del dock"]'
    ) as HTMLButtonElement;
    expect(quickDockBtn).not.toBeNull();

    quickDockBtn.click();
    fixture.detectChanges();

    const menu = root.querySelector('[role="menu"]');
    expect(menu).not.toBeNull();

    const topBtn = root.querySelector(
      'button[role="menuitemradio"]:nth-child(3)'
    ) as HTMLButtonElement;
    topBtn.click();
    fixture.detectChanges();

    expect(dockPosition.desktopPosition()).toBe('top');
    expect(root.querySelector('[role="menu"]')).toBeNull();

    const aside = root.querySelector('aside');
    expect(aside?.classList.contains('top-3')).toBe(true);
    expect(aside?.style.width).toBe('');

    // Reopen and close with Escape
    const horizontalQuickDockBtn = root.querySelector(
      'button[aria-label="Cambiar posición del dock"]'
    ) as HTMLButtonElement;
    horizontalQuickDockBtn.click();
    fixture.detectChanges();
    expect(root.querySelector('[role="menu"]')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(root.querySelector('[role="menu"]')).toBeNull();
  });

  it('should auto-close dock popover when clicking another dock link, dock action, or outside', async () => {
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const quickDockBtn = root.querySelector(
      'button[aria-label="Cambiar posición del dock"]'
    ) as HTMLButtonElement;

    // 1. Clicking outside closes the popover
    quickDockBtn.click();
    fixture.detectChanges();
    expect(root.querySelector('[role="menu"]')).not.toBeNull();

    document.body.click();
    fixture.detectChanges();
    expect(root.querySelector('[role="menu"]')).toBeNull();

    // 2. Clicking a dock action (theme toggle) closes the popover
    quickDockBtn.click();
    fixture.detectChanges();
    expect(root.querySelector('[role="menu"]')).not.toBeNull();

    const themeBtn = root.querySelector(
      'button[aria-label="Cambiar a tema oscuro"]'
    ) as HTMLButtonElement;
    themeBtn.click();
    fixture.detectChanges();
    expect(root.querySelector('[role="menu"]')).toBeNull();

    // 3. Clicking another dock navigation link closes the popover
    quickDockBtn.click();
    fixture.detectChanges();
    expect(root.querySelector('[role="menu"]')).not.toBeNull();

    const booksLink = root.querySelector('a[href="/books"]') as HTMLAnchorElement;
    booksLink.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector('[role="menu"]')).toBeNull();
  });

  it('keeps theme toggle within bounds with >=44px touch target across all 4 dock positions on tablet viewports (regression)', async () => {
    const dockPosition = TestBed.inject(DockPositionService);
    const fixture = TestBed.createComponent(SidebarComponent);
    const root = fixture.nativeElement as HTMLElement;

    // Vertical modes: left & right
    for (const pos of ['left', 'right'] as const) {
      dockPosition.setDesktopPosition(pos);
      fixture.detectChanges();

      const nav = root.querySelector('aside nav');
      expect(nav?.classList.contains('min-h-0')).toBe(true);
      expect(nav?.classList.contains('overflow-y-auto')).toBe(true);

      const themeBtn = root.querySelector('[data-testid="sidebar-theme-toggle"]');
      expect(themeBtn).not.toBeNull();
      expect(themeBtn?.classList.contains('min-h-[44px]')).toBe(true);
    }

    // Horizontal modes: top & bottom
    for (const pos of ['top', 'bottom'] as const) {
      dockPosition.setDesktopPosition(pos);
      fixture.detectChanges();

      const aside = root.querySelector('aside');
      expect(aside?.classList.contains('max-w-[calc(100vw-2rem)]')).toBe(true);

      const nav = aside?.querySelector('nav');
      expect(nav?.classList.contains('min-w-0')).toBe(true);

      // Text labels must stay hidden on tablet widths (md..lg) and only show at xl+
      const xlLabels = aside?.querySelectorAll('span.xl\\:inline');
      expect(xlLabels?.length).toBeGreaterThan(0);
      xlLabels?.forEach((label) => {
        expect(label.classList.contains('hidden')).toBe(true);
        expect(label.classList.contains('lg:inline')).toBe(false);
      });

      const themeBtn = aside?.querySelector('[data-testid="sidebar-theme-toggle"]');
      expect(themeBtn).not.toBeNull();
      expect(themeBtn?.classList.contains('h-11')).toBe(true);
      expect(themeBtn?.classList.contains('w-11')).toBe(true);

      const brandLink = aside?.querySelector('a[href="/"]');
      expect(brandLink?.getAttribute('title')).toBe('Pawlum');
      expect(aside?.querySelector('button[aria-label="GitHub"]')).toBeNull();
    }
  });

  it('uses theme-pack dock shell classes and adapts the Cat-Reading-Book logo across themes', () => {
    const dockPosition = TestBed.inject(DockPositionService);
    const themeService = TestBed.inject(ThemeService);
    const fixture = TestBed.createComponent(SidebarComponent);
    const root = fixture.nativeElement as HTMLElement;

    themeService.reset();
    dockPosition.setDesktopPosition('left');
    fixture.detectChanges();

    const verticalAside = root.querySelector('aside');
    expect(verticalAside?.classList.contains('dock-shell-vertical')).toBe(true);
    expect(verticalAside?.classList.contains('bg-surface-dock')).toBe(true);
    expect(root.querySelector('app-brand-logo svg')?.getAttribute('data-brand-variant')).toBe(
      'color'
    );

    themeService.setThemePack('minimal');
    dockPosition.setDesktopPosition('bottom');
    fixture.detectChanges();

    const horizontalAside = root.querySelector('aside');
    expect(horizontalAside?.classList.contains('dock-shell-horizontal')).toBe(true);
    expect(horizontalAside?.classList.contains('bg-surface-dock')).toBe(true);
    expect(root.querySelector('app-brand-logo svg')?.getAttribute('data-brand-variant')).toBe(
      'color'
    );
  });

  it('deduplicates desktop + Add Book CTA when TopHeader is active on primary routes', async () => {
    const router = TestBed.inject(Router);
    const dockPosition = TestBed.inject(DockPositionService);
    const appPreferences = TestBed.inject(AppPreferencesService);
    appPreferences.setPreference('showTopHeader', true);

    const fixture = TestBed.createComponent(SidebarComponent);
    const root = fixture.nativeElement as HTMLElement;
    const getAddBtn = () =>
      root.querySelector('button[aria-label="Crear nuevo libro"]') as HTMLButtonElement | null;

    await router.navigateByUrl('/');
    dockPosition.setDesktopPosition('left');
    fixture.detectChanges();
    expect(getAddBtn()).toBeNull();

    dockPosition.setDesktopPosition('top');
    fixture.detectChanges();
    expect(getAddBtn()).toBeNull();

    await router.navigateByUrl('/settings');
    dockPosition.setDesktopPosition('left');
    fixture.detectChanges();
    expect(getAddBtn()).not.toBeNull();

    await router.navigateByUrl('/about');
    dockPosition.setDesktopPosition('bottom');
    fixture.detectChanges();
    expect(getAddBtn()).not.toBeNull();

    await router.navigateByUrl('/');
    appPreferences.setPreference('showTopHeader', false);
    dockPosition.setDesktopPosition('left');
    fixture.detectChanges();
    expect(getAddBtn()).not.toBeNull();
  });
});
