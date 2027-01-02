import { TestBed } from '@angular/core/testing';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { ThemeService } from '@core/services/theme.service';
import { UiStateService } from '@core/services/ui-state.service';
import { BackgroundTasksPanelComponent } from './background-tasks-panel';

describe('BackgroundTasksPanelComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.classList.remove('overflow-hidden', 'overscroll-none');
    document.body.classList.remove('overflow-hidden', 'overscroll-none');
    await TestBed.configureTestingModule({
      imports: [BackgroundTasksPanelComponent],
    }).compileComponents();
  });

  afterEach(() => {
    const service = TestBed.inject(BackgroundTaskService);
    for (const task of service.tasks()) {
      service.dismissTask(task.id);
    }
    service.closePanel();
    document.documentElement.classList.remove('overflow-hidden', 'overscroll-none');
    document.body.classList.remove('overflow-hidden', 'overscroll-none');
    localStorage.clear();
  });

  it('renders active, failed, and completed tasks and handles cancel/retry/action/clear', async () => {
    const service = TestBed.inject(BackgroundTaskService);
    const theme = TestBed.inject(ThemeService);
    theme.setThemePack('feline');

    const controller = new AbortController();
    const retrySpy = vi.fn();
    const actionSpy = vi.fn();

    const running = service.startTask({
      category: 'backup',
      title: 'Exportando copia cifrada',
      subtitle: 'Empaquetando libros',
      progress: 60,
      abortController: controller,
    });

    const failed = service.startTask({
      category: 'folder-sync',
      title: 'Sincronizar carpeta',
      onRetry: retrySpy,
    });
    failed.fail('Permiso denegado');

    const done = service.startTask({
      category: 'converter',
      title: 'Conversión EPUB',
    });
    done.complete({
      actions: [{ id: 'download', label: 'Descargar', run: actionSpy }],
    });

    service.openPanel();
    const fixture = TestBed.createComponent(BackgroundTasksPanelComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const panel = host.querySelector('[data-testid="background-tasks-panel"]') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.getAttribute('role')).toBe('dialog');
    expect(panel.getAttribute('aria-modal')).toBe('false');
    expect(host.innerHTML).not.toContain('transition-all');
    expect(panel.querySelector('.feline-yarn-thread')).not.toBeNull();

    // Progress bar aria-valuenow
    const progressBar = panel.querySelector('[role="progressbar"]') as HTMLElement;
    expect(progressBar.getAttribute('aria-valuenow')).toBe('60');

    // Cancel running task
    const cancelBtn = panel.querySelector(
      '[data-testid="bg-task-cancel-btn"]'
    ) as HTMLButtonElement;
    cancelBtn.click();
    expect(controller.signal.aborted).toBe(true);
    fixture.detectChanges();
    expect(running.id).toBeTruthy();

    // Retry failed task
    const retryBtn = panel.querySelector('[data-testid="bg-task-retry-btn"]') as HTMLButtonElement;
    retryBtn.click();
    expect(retrySpy).toHaveBeenCalledTimes(1);
    fixture.detectChanges();

    // Trigger custom completed action
    const actionBtn = panel.querySelector(
      '[data-testid="bg-task-action-btn"]'
    ) as HTMLButtonElement;
    actionBtn.click();
    expect(actionSpy).toHaveBeenCalledTimes(1);

    // Clear finished removes completed + cancelled tasks and auto-closes panel
    const clearBtn = panel.querySelector('[data-testid="bg-task-clear-btn"]') as HTMLButtonElement;
    clearBtn.click();
    fixture.detectChanges();
    expect(service.tasks().length).toBe(0);
    expect(service.isPanelOpen()).toBe(false);
  });

  it('closes on Escape key and backdrop click', () => {
    const service = TestBed.inject(BackgroundTaskService);
    service.startTask({ category: 'other', title: 'Task A', progress: null });
    service.openPanel();

    const fixture = TestBed.createComponent(BackgroundTasksPanelComponent);
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(service.isPanelOpen()).toBe(false);

    service.openPanel();
    const backdrop = fixture.nativeElement.querySelector(
      '[data-testid="background-tasks-backdrop"]'
    ) as HTMLElement;
    backdrop.click();
    expect(service.isPanelOpen()).toBe(false);
  });

  it('anchors desktop popover to header or floating corner and locks scroll on mobile only', () => {
    const originalMatchMedia = window.matchMedia;
    const uiState = TestBed.inject(UiStateService);
    const acquireSpy = vi.spyOn(uiState, 'acquireScrollLock');
    const releaseSpy = vi.spyOn(uiState, 'releaseScrollLock');

    try {
      window.matchMedia = vi.fn().mockReturnValue({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as typeof window.matchMedia;

      const fixture = TestBed.createComponent(BackgroundTasksPanelComponent);
      fixture.componentRef.setInput('anchoredToHeader', true);
      fixture.detectChanges();

      const panel = fixture.nativeElement.querySelector(
        '[data-testid="background-tasks-panel"]'
      ) as HTMLElement;
      expect(panel.className).toContain('md:top-[4.25rem]');
      expect(acquireSpy).toHaveBeenCalledTimes(1);

      fixture.componentRef.setInput('anchoredToHeader', false);
      fixture.componentRef.setInput('desktopDockPosition', 'right');
      fixture.detectChanges();
      expect(panel.className).toContain('md:left-5');
      expect(panel.className).toContain('md:bottom-[4.5rem]');

      fixture.destroy();
      expect(releaseSpy).toHaveBeenCalledTimes(1);
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('does not acquire scroll lock on desktop viewports and renders empty state when idle', () => {
    const originalMatchMedia = window.matchMedia;
    const uiState = TestBed.inject(UiStateService);
    const acquireSpy = vi.spyOn(uiState, 'acquireScrollLock');

    try {
      window.matchMedia = vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as typeof window.matchMedia;

      const fixture = TestBed.createComponent(BackgroundTasksPanelComponent);
      fixture.detectChanges();

      expect(acquireSpy).not.toHaveBeenCalled();
      expect(
        fixture.nativeElement.querySelector('[data-testid="bg-tasks-empty-state"]')
      ).not.toBeNull();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('clearFinished keeps running and failed tasks while removing completed and cancelled tasks', () => {
    const service = TestBed.inject(BackgroundTaskService);
    const running = service.startTask({ category: 'backup', title: 'Running', progress: null });
    const failed = service.startTask({ category: 'import', title: 'Failed' });
    failed.fail('Boom');
    const done = service.startTask({ category: 'converter', title: 'Done' });
    done.complete();
    const cancelled = service.startTask({ category: 'other', title: 'Cancelled' });
    cancelled.cancel();

    service.openPanel();
    const fixture = TestBed.createComponent(BackgroundTasksPanelComponent);
    fixture.detectChanges();

    const clearBtn = fixture.nativeElement.querySelector(
      '[data-testid="bg-task-clear-btn"]'
    ) as HTMLButtonElement;
    clearBtn.click();
    fixture.detectChanges();

    const remainingIds = service
      .tasks()
      .map((t) => t.id)
      .sort();
    expect(remainingIds).toEqual([failed.id, running.id].sort());
    expect(service.isPanelOpen()).toBe(true);

    // Dismiss button removes individual finished task
    const dismissBtn = fixture.nativeElement.querySelector(
      '[data-testid="bg-task-dismiss-btn"]'
    ) as HTMLButtonElement;
    dismissBtn.click();
    fixture.detectChanges();
    expect(service.tasks().map((t) => t.id)).toEqual([running.id]);
  });

  it('renders reduced-motion-safe non-feline progress bar and indeterminate bar', () => {
    const service = TestBed.inject(BackgroundTaskService);
    const theme = TestBed.inject(ThemeService);
    theme.setThemePack('editorial');

    service.startTask({ category: 'backup', title: 'Determinate', progress: 40 });
    service.startTask({ category: 'import', title: 'Indeterminate', progress: null });
    service.openPanel();

    const fixture = TestBed.createComponent(BackgroundTasksPanelComponent);
    fixture.detectChanges();

    const panel = fixture.nativeElement.querySelector(
      '[data-testid="background-tasks-panel"]'
    ) as HTMLElement;
    expect(panel.querySelector('.feline-yarn-thread')).toBeNull();
    expect(panel.querySelector('.bg-tasks-indeterminate')).not.toBeNull();
    expect(panel.innerHTML).toContain('motion-reduce:transition-none');
    expect(panel.innerHTML).toContain('motion-reduce:animate-none');
  });
});
