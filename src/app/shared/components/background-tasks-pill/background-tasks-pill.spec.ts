import { TestBed } from '@angular/core/testing';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { BackgroundTasksPillComponent } from './background-tasks-pill';

describe('BackgroundTasksPillComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [BackgroundTasksPillComponent],
    }).compileComponents();
  });

  afterEach(() => {
    const service = TestBed.inject(BackgroundTaskService);
    service.clearFinished();
    for (const task of service.tasks()) {
      service.dismissTask(task.id);
    }
    service.closePanel();
    localStorage.clear();
  });

  it('stays hidden when there are no visible tasks', () => {
    const fixture = TestBed.createComponent(BackgroundTasksPillComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('button')).toBeNull();
  });

  it('renders running state with progress percentage and toggles panel on click', () => {
    const service = TestBed.inject(BackgroundTaskService);
    const fixture = TestBed.createComponent(BackgroundTasksPillComponent);

    const handle = service.startTask({
      category: 'backup',
      title: 'Exportando copia',
      progress: 45,
    });
    fixture.detectChanges();

    const btn = fixture.nativeElement.querySelector(
      '[data-testid="background-tasks-pill-header"]'
    ) as HTMLButtonElement;
    expect(btn).not.toBeNull();
    expect(btn.getAttribute('data-task-state')).toBe('running');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.className).toContain('min-h-11');
    expect(btn.className).toContain('min-w-11');
    expect(btn.textContent).toContain('1 · 45%');
    expect(btn.innerHTML).toContain('motion-reduce:animate-none');
    expect(btn.innerHTML).not.toContain('transition-all');

    btn.click();
    fixture.detectChanges();
    expect(service.isPanelOpen()).toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('true');

    handle.complete();
    fixture.detectChanges();
    expect(btn.getAttribute('data-task-state')).toBe('completed');
    expect(btn.textContent).toContain('Listo');
  });

  it('renders indeterminate running state without percentage and toggles floating variant', () => {
    const service = TestBed.inject(BackgroundTaskService);
    const fixture = TestBed.createComponent(BackgroundTasksPillComponent);

    service.startTask({ category: 'converter', title: 'Convirtiendo', progress: null });
    fixture.componentRef.setInput('variant', 'floating');
    fixture.detectChanges();

    const btn = fixture.nativeElement.querySelector(
      '[data-testid="background-tasks-pill-floating"]'
    ) as HTMLButtonElement;
    expect(btn).not.toBeNull();
    expect(btn.getAttribute('data-task-state')).toBe('running');
    expect(btn.textContent).not.toContain('%');

    btn.click();
    fixture.detectChanges();
    expect(service.isPanelOpen()).toBe(true);
    btn.click();
    fixture.detectChanges();
    expect(service.isPanelOpen()).toBe(false);
  });

  it('prioritizes failed state when no task is running', () => {
    const service = TestBed.inject(BackgroundTaskService);
    const fixture = TestBed.createComponent(BackgroundTasksPillComponent);

    const done = service.startTask({ category: 'import', title: 'Import OK' });
    done.complete();
    const failed = service.startTask({ category: 'folder-sync', title: 'Sync Error' });
    failed.fail('Permission denied');
    fixture.detectChanges();

    const btn = fixture.nativeElement.querySelector(
      '[data-testid="background-tasks-pill-header"]'
    ) as HTMLButtonElement;
    expect(btn.getAttribute('data-task-state')).toBe('failed');
    expect(btn.textContent).toContain('1 con error');
  });

  it('positions floating pill safely around docks, mini-player, and immersive routes', () => {
    const service = TestBed.inject(BackgroundTaskService);
    const fixture = TestBed.createComponent(BackgroundTasksPillComponent);
    service.startTask({ category: 'converter', title: 'Converting EPUB', progress: null });

    fixture.componentRef.setInput('variant', 'floating');
    fixture.componentRef.setInput('desktopDockPosition', 'left');
    fixture.componentRef.setInput('mobileDockPosition', 'bottom');
    fixture.componentRef.setInput('hasMiniPlayer', false);
    fixture.detectChanges();

    const btn = fixture.nativeElement.querySelector(
      '[data-testid="background-tasks-pill-floating"]'
    ) as HTMLButtonElement;
    expect(btn).not.toBeNull();
    expect(btn.className).toContain('fixed');
    expect(btn.className).toContain('md:right-5');
    expect(btn.className).toContain(
      'bottom-[max(5.25rem,calc(env(safe-area-inset-bottom)+4.5rem))]'
    );

    fixture.componentRef.setInput('hasMiniPlayer', true);
    fixture.componentRef.setInput('desktopDockPosition', 'right');
    fixture.detectChanges();
    expect(btn.className).toContain(
      'bottom-[max(10.25rem,calc(env(safe-area-inset-bottom)+9.5rem))]'
    );
    expect(btn.className).toContain('md:left-5');

    fixture.componentRef.setInput('isImmersiveRoute', true);
    fixture.detectChanges();
    expect(btn.className).toContain('bottom-[max(1rem,env(safe-area-inset-bottom))]');
    expect(btn.className).toContain('md:right-5');
  });
});
