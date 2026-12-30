import { Component } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';
import { AppPreferencesService } from './core/services/app-preferences.service';
import { BackgroundTaskService } from './core/services/background-task.service';
import { ConfirmDialogService } from './core/services/confirm-dialog.service';
import { DockPositionService } from './core/services/dock-position.service';
import { BooksService } from '@domain/books/services/books.service';

@Component({ standalone: true, template: '' })
class DummyReaderRouteComponent {}

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: '', component: DummyReaderRouteComponent },
          { path: 'books', component: DummyReaderRouteComponent },
          { path: 'settings', component: DummyReaderRouteComponent },
          { path: 'about', component: DummyReaderRouteComponent },
          { path: 'reader/:id', component: DummyReaderRouteComponent },
          { path: 'listen/:id', component: DummyReaderRouteComponent },
        ]),
      ],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
    }).compileComponents();
  });

  afterEach(() => {
    document.body.classList.remove('overflow-hidden');
    localStorage.clear();
  });

  it('should create the root application shell', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the desktop dock, main outlet, and unified mobile dock without legacy header', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-sidebar')).not.toBeNull();
    expect(root.querySelector('app-header')).toBeNull();
    expect(root.querySelector('app-top-header')).not.toBeNull();
    expect(root.querySelector('main router-outlet')).not.toBeNull();
    expect(root.querySelector('app-bottom-nav')).not.toBeNull();
    expect(root.querySelectorAll('app-book-create-modal').length).toBe(0);
  });

  it('should show top header only on primary routes and suppress it when showTopHeader is false', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const appPreferences = TestBed.inject(AppPreferencesService);
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-top-header')).not.toBeNull();

    await router.navigateByUrl('/books');
    fixture.detectChanges();
    expect(root.querySelector('app-top-header')).not.toBeNull();

    await router.navigateByUrl('/settings');
    fixture.detectChanges();
    expect(root.querySelector('app-top-header')).toBeNull();

    await router.navigateByUrl('/about');
    fixture.detectChanges();
    expect(root.querySelector('app-top-header')).toBeNull();

    await router.navigateByUrl('/reader/demo-id');
    fixture.detectChanges();
    expect(root.querySelector('app-top-header')).toBeNull();

    await router.navigateByUrl('/');
    fixture.detectChanges();
    expect(root.querySelector('app-top-header')).not.toBeNull();

    appPreferences.updatePreferences({ showTopHeader: false });
    fixture.detectChanges();
    expect(root.querySelector('app-top-header')).toBeNull();
  });

  it('should update main offsets and snap preview overlay based on DockPositionService', async () => {
    const fixture = TestBed.createComponent(App);
    const dockPosition = TestBed.inject(DockPositionService);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const main = root.querySelector('main') as HTMLElement;

    expect(main.className).toContain('md:ml-[var(--sidebar-width)]');
    expect(main.className).toContain('pb-24');

    dockPosition.setDesktopPosition('right');
    dockPosition.setMobilePosition('top');
    fixture.detectChanges();

    expect(main.className).toContain('md:mr-[var(--sidebar-width)]');
    expect(main.className).toContain('pt-24');

    dockPosition.setDesktopPosition('top');
    fixture.detectChanges();
    expect(main.className).toContain('md:pt-24');

    dockPosition.setDesktopPosition('bottom');
    fixture.detectChanges();
    expect(main.className).toContain('md:pb-24');

    dockPosition.startDrag('right');
    fixture.detectChanges();
    const preview = root.querySelector('[aria-hidden="true"].border-dashed');
    expect(preview).not.toBeNull();

    dockPosition.endDrag();
    fixture.detectChanges();
    expect(root.querySelector('[aria-hidden="true"].border-dashed')).toBeNull();
  });

  it('should mount a single global create-book modal when opened', async () => {
    const fixture = TestBed.createComponent(App);
    const booksService = TestBed.inject(BooksService);
    fixture.detectChanges();
    await fixture.whenStable();

    booksService.openCreateModal();
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('app-book-create-modal').length).toBe(1);

    booksService.closeCreateModal();
    fixture.detectChanges();
    expect(root.querySelectorAll('app-book-create-modal').length).toBe(0);
  });

  it('should mount the global confirm dialog and open when ConfirmDialogService.confirm is called', async () => {
    const fixture = TestBed.createComponent(App);
    const confirmDialogService = TestBed.inject(ConfirmDialogService);
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-confirm-dialog')).toBeNull();
    expect(root.querySelector('[role="alertdialog"]')).toBeNull();

    const confirmPromise = confirmDialogService.confirm({
      title: 'Confirmar acción',
      message: '¿Deseas continuar?',
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('app-confirm-dialog')).not.toBeNull();
    expect(root.querySelector('[role="alertdialog"]')).not.toBeNull();
    confirmDialogService.cancel();
    fixture.detectChanges();

    await expect(confirmPromise).resolves.toBe(false);
    expect(root.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('should toggle fallback .page-enter class on route activation only when View Transitions API is unavailable', async () => {
    const originalStartViewTransition = document.startViewTransition;
    const originalRaf = window.requestAnimationFrame;

    try {
      // Simulate non-VTA browser (e.g. older Safari / Firefox)
      Object.defineProperty(document, 'startViewTransition', {
        configurable: true,
        writable: true,
        value: undefined,
      });
      window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
        cb(0);
        return 1;
      }) as typeof window.requestAnimationFrame;

      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();

      const main = (fixture.nativeElement as HTMLElement).querySelector('main') as HTMLElement;
      expect(main.classList.contains('page-enter')).toBe(false);

      (fixture.componentInstance as unknown as { onRouteActivate: () => void }).onRouteActivate();
      fixture.detectChanges();
      expect(main.classList.contains('page-enter')).toBe(true);

      // Simulate VTA-capable browser: fallback class should stay inactive
      Object.defineProperty(document, 'startViewTransition', {
        configurable: true,
        writable: true,
        value: () => ({ finished: Promise.resolve() }),
      });

      const fixtureVta = TestBed.createComponent(App);
      fixtureVta.detectChanges();
      const mainVta = (fixtureVta.nativeElement as HTMLElement).querySelector(
        'main'
      ) as HTMLElement;
      (
        fixtureVta.componentInstance as unknown as { onRouteActivate: () => void }
      ).onRouteActivate();
      fixtureVta.detectChanges();
      expect(mainVta.classList.contains('page-enter')).toBe(false);
    } finally {
      Object.defineProperty(document, 'startViewTransition', {
        configurable: true,
        writable: true,
        value: originalStartViewTransition,
      });
      window.requestAnimationFrame = originalRaf;
    }
  });

  it('should hide desktop sidebar, mobile bottom nav, and shell offsets on /reader/:id routes', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    fixture.detectChanges();

    await router.navigate(['/reader', 'book-1']);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const main = root.querySelector('main') as HTMLElement;
    expect(root.querySelector('app-sidebar')).toBeNull();
    expect(root.querySelector('app-bottom-nav')).toBeNull();
    expect(main.className).not.toContain('md:ml-[var(--sidebar-width)]');
    expect(main.className).not.toContain('pb-24');
  });

  it('should hide desktop sidebar, mobile bottom nav, and shell offsets on /listen/:id routes', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    fixture.detectChanges();

    await router.navigate(['/listen', 'book-1']);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const main = root.querySelector('main') as HTMLElement;
    expect(root.querySelector('app-sidebar')).toBeNull();
    expect(root.querySelector('app-bottom-nav')).toBeNull();
    expect(root.querySelector('app-top-header')).toBeNull();
    expect(main.className).not.toContain('md:ml-[var(--sidebar-width)]');
    expect(main.className).not.toContain('pb-24');
  });

  it('should render a WCAG skip-to-main-content link targeting #main-content', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const skipLink = root.querySelector('[data-testid="skip-to-main-link"]') as HTMLAnchorElement;
    const main = root.querySelector('main#main-content') as HTMLElement;

    expect(skipLink).not.toBeNull();
    expect(skipLink.getAttribute('href')).toBe('#main-content');
    expect(skipLink.className).toContain('sr-only');
    expect(skipLink.className).toContain('focus:not-sr-only');
    expect(main).not.toBeNull();
    expect(main.getAttribute('tabindex')).toBe('-1');
  });

  it('should render polite aria-live region, floating pill on headerless routes, and deferred panel', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const backgroundTasks = TestBed.inject(BackgroundTaskService);
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const liveRegion = root.querySelector(
      '[data-testid="background-tasks-live-region"]'
    ) as HTMLElement;
    expect(liveRegion).not.toBeNull();
    expect(liveRegion.getAttribute('aria-live')).toBe('polite');
    expect(root.querySelector('[data-testid="background-tasks-pill-header"]')).toBeNull();
    expect(root.querySelector('[data-testid="background-tasks-pill-floating"]')).toBeNull();
    expect(root.querySelector('[data-testid="background-tasks-panel"]')).toBeNull();

    // Start a task on primary route -> shows header pill, not floating pill
    const handle = backgroundTasks.startTask({
      category: 'backup',
      title: 'Exportación',
      progress: 50,
    });
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="background-tasks-pill-header"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="background-tasks-pill-floating"]')).toBeNull();
    expect(liveRegion.textContent).toContain('Exportación');

    // Navigate to headerless route (/settings) -> shows floating pill and shifts familiar overlay flag
    await router.navigateByUrl('/settings');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="background-tasks-pill-header"]')).toBeNull();
    expect(root.querySelector('[data-testid="background-tasks-pill-floating"]')).not.toBeNull();
    expect(
      (
        fixture.componentInstance as unknown as { hasFamiliarOverlayAbove: () => boolean }
      ).hasFamiliarOverlayAbove()
    ).toBe(true);

    // Open deferred panel
    backgroundTasks.openPanel();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="background-tasks-panel"]')).not.toBeNull();

    backgroundTasks.dismissTask(handle.id);
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="background-tasks-pill-floating"]')).toBeNull();
    expect(root.querySelector('[data-testid="background-tasks-panel"]')).toBeNull();
  });
});
