import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { UiStateService } from '@core/services/ui-state.service';
import { GlobalToastComponent } from './global-toast';

describe('GlobalToastComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [GlobalToastComponent],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.inject(UiStateService).dismissToast();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('should render nothing when no toast message is active', () => {
    const fixture = TestBed.createComponent(GlobalToastComponent);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="global-toast"]')).toBeNull();
    expect(root.querySelector('[data-testid="global-toast-container"]')).toBeNull();
  });

  it('should render toast message, action button, and dismiss button with accessible attributes', () => {
    const fixture = TestBed.createComponent(GlobalToastComponent);
    const uiState = TestBed.inject(UiStateService);
    const onAction = vi.fn();

    uiState.showToast('Añadidas 25 páginas a El Hobbit', {
      actionLabel: 'Deshacer',
      onAction,
      durationMs: 0,
    });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const toast = root.querySelector('[data-testid="global-toast"]') as HTMLElement;
    const actionBtn = root.querySelector(
      '[data-testid="global-toast-action-btn"]'
    ) as HTMLButtonElement;
    const dismissBtn = root.querySelector(
      '[data-testid="global-toast-dismiss-btn"]'
    ) as HTMLButtonElement;

    expect(toast).not.toBeNull();
    expect(toast.getAttribute('role')).toBe('status');
    expect(toast.getAttribute('aria-live')).toBe('polite');
    expect(toast.getAttribute('data-toast-tone')).toBe('default');
    expect(toast.textContent).toContain('Añadidas 25 páginas a El Hobbit');
    expect(actionBtn).not.toBeNull();
    expect(actionBtn.textContent?.trim()).toBe('Deshacer');
    expect(dismissBtn).not.toBeNull();

    actionBtn.click();
    fixture.detectChanges();
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(root.querySelector('[data-testid="global-toast"]')).toBeNull();
  });

  it('should dismiss toast when clicking the close button', () => {
    const fixture = TestBed.createComponent(GlobalToastComponent);
    const uiState = TestBed.inject(UiStateService);

    uiState.showToast('Libro añadido', { durationMs: 0 });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const dismissBtn = root.querySelector(
      '[data-testid="global-toast-dismiss-btn"]'
    ) as HTMLButtonElement;
    dismissBtn.click();
    fixture.detectChanges();

    expect(root.querySelector('[data-testid="global-toast"]')).toBeNull();
  });

  it('should clear bottom dock on both mobile and desktop when dock is anchored at bottom', () => {
    const fixture = TestBed.createComponent(GlobalToastComponent);
    const uiState = TestBed.inject(UiStateService);
    uiState.showToast('Libro añadido', { durationMs: 0 });

    fixture.componentRef.setInput('desktopDockPosition', 'bottom');
    fixture.componentRef.setInput('mobileDockPosition', 'bottom');
    fixture.detectChanges();

    const container = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="global-toast-container"]'
    ) as HTMLElement;

    expect(container.className).toContain('pointer-events-none');
    expect(container.className).toContain(
      'bottom-[max(5.75rem,calc(env(safe-area-inset-bottom)+5rem))]'
    );
    expect(container.className).toContain('md:bottom-24');
    expect(container.className).toContain('md:ml-0');
    expect(container.className).toContain('md:mr-0');
  });

  it('should center toast within content area and avoid left/right sidebars', () => {
    const fixture = TestBed.createComponent(GlobalToastComponent);
    const uiState = TestBed.inject(UiStateService);
    uiState.showToast('Sesión guardada', { durationMs: 0 });

    fixture.componentRef.setInput('desktopDockPosition', 'left');
    fixture.componentRef.setInput('sidebarCollapsed', false);
    fixture.detectChanges();

    const container = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="global-toast-container"]'
    ) as HTMLElement;

    expect(container.className).toContain('md:ml-[var(--sidebar-width)]');
    expect(container.className).toContain('md:bottom-6');
    expect(container.style.getPropertyValue('--sidebar-width')).toBe('240px');

    fixture.componentRef.setInput('desktopDockPosition', 'right');
    fixture.componentRef.setInput('sidebarCollapsed', true);
    fixture.detectChanges();

    expect(container.className).toContain('md:mr-[var(--sidebar-width)]');
    expect(container.style.getPropertyValue('--sidebar-width')).toBe('68px');
  });

  it('should stack above audiobook mini-player and floating background-tasks pill without overlap', () => {
    const fixture = TestBed.createComponent(GlobalToastComponent);
    const uiState = TestBed.inject(UiStateService);
    uiState.showToast('Progreso actualizado', { durationMs: 0 });

    fixture.componentRef.setInput('desktopDockPosition', 'bottom');
    fixture.componentRef.setInput('mobileDockPosition', 'bottom');
    fixture.componentRef.setInput('hasMiniPlayer', true);
    fixture.detectChanges();

    const container = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="global-toast-container"]'
    ) as HTMLElement;

    expect(container.className).toContain(
      'bottom-[max(10.75rem,calc(env(safe-area-inset-bottom)+10rem))]'
    );
    expect(container.className).toContain('md:bottom-[10.75rem]');

    fixture.componentRef.setInput('hasFloatingTasksPill', true);
    fixture.detectChanges();
    expect(container.className).toContain(
      'bottom-[max(14rem,calc(env(safe-area-inset-bottom)+13.25rem))]'
    );

    // Top mobile dock + mini-player only
    fixture.componentRef.setInput('mobileDockPosition', 'top');
    fixture.componentRef.setInput('hasFloatingTasksPill', false);
    fixture.componentRef.setInput('desktopDockPosition', 'left');
    fixture.detectChanges();
    expect(container.className).toContain(
      'bottom-[max(6.5rem,calc(env(safe-area-inset-bottom)+5.75rem))]'
    );
    expect(container.className).toContain('md:bottom-[6.5rem]');
  });

  it('should apply compact bottom offset on immersive routes', () => {
    const fixture = TestBed.createComponent(GlobalToastComponent);
    const uiState = TestBed.inject(UiStateService);
    uiState.showToast('Marcador guardado', { durationMs: 0 });

    fixture.componentRef.setInput('isImmersiveRoute', true);
    fixture.componentRef.setInput('desktopDockPosition', 'bottom');
    fixture.componentRef.setInput('mobileDockPosition', 'bottom');
    fixture.detectChanges();

    const container = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="global-toast-container"]'
    ) as HTMLElement;

    expect(container.className).toContain(
      'bottom-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))]'
    );
    expect(container.className).toContain('md:bottom-6');
    expect(container.className).toContain('md:ml-0');
  });

  it('should apply semantic tone styling for success, info, warning, and error toasts', () => {
    const fixture = TestBed.createComponent(GlobalToastComponent);
    const uiState = TestBed.inject(UiStateService);

    uiState.showToast('Error al guardar', { tone: 'error', durationMs: 0 });
    fixture.detectChanges();

    const toast = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="global-toast"]'
    ) as HTMLElement;
    expect(toast.getAttribute('data-toast-tone')).toBe('error');
    expect(toast.className).toContain('border-rose-500/40');

    uiState.showToast('Aviso', { tone: 'warning', durationMs: 0 });
    fixture.detectChanges();
    expect(toast.getAttribute('data-toast-tone')).toBe('warning');
    expect(toast.className).toContain('border-amber-500/40');

    uiState.showToast('Completado', { tone: 'success', durationMs: 0 });
    fixture.detectChanges();
    expect(toast.getAttribute('data-toast-tone')).toBe('success');
    expect(toast.className).toContain('border-emerald-500/35');
  });
});
