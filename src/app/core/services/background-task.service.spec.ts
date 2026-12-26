import { TestBed } from '@angular/core/testing';
import { MAX_BACKGROUND_TASK_HISTORY } from '../models/background-task.model';
import { AppPreferencesService } from './app-preferences.service';
import { BackgroundTaskService } from './background-task.service';

describe('BackgroundTaskService', () => {
  let service: BackgroundTaskService;
  let appPreferences: AppPreferencesService;

  const originalNotification = Object.getOwnPropertyDescriptor(window, 'Notification');
  const originalHidden = Object.getOwnPropertyDescriptor(document, 'hidden');

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    TestBed.configureTestingModule({});
    appPreferences = TestBed.inject(AppPreferencesService);
    service = TestBed.inject(BackgroundTaskService);
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    if (originalNotification) {
      Object.defineProperty(window, 'Notification', originalNotification);
    } else {
      delete (window as { Notification?: unknown }).Notification;
    }
    if (originalHidden) {
      Object.defineProperty(document, 'hidden', originalHidden);
    } else {
      delete (document as { hidden?: unknown }).hidden;
    }
    vi.restoreAllMocks();
  });

  it('tracks concurrent tasks, clamps progress, and computes aggregateProgress', () => {
    const t1 = service.startTask({ category: 'backup', title: 'Exporting', progress: 25 });
    const t2 = service.startTask({ category: 'import', title: 'Importing', progress: null });
    const t3 = service.startTask({ category: 'converter', title: 'Converting', progress: 150 });

    expect(service.activeCount()).toBe(3);
    expect(service.hasActiveTasks()).toBe(true);
    expect(service.hasVisibleTasks()).toBe(true);
    expect(service.tasks()[0].id).toBe(t3.id);
    expect(service.tasks()[0].progress).toBe(100);
    // Average of deterministic active tasks (25 and 100)
    expect(service.aggregateProgress()).toBe(63);

    t1.update({ progress: -10, subtitle: 'Compressing' });
    expect(service.tasks().find((t) => t.id === t1.id)?.progress).toBe(0);
    expect(service.tasks().find((t) => t.id === t1.id)?.subtitle).toBe('Compressing');
    expect(service.aggregateProgress()).toBe(50);

    t1.complete();
    t3.complete();
    // Only indeterminate task remains running
    expect(service.aggregateProgress()).toBeNull();
    expect(service.activeCount()).toBe(1);
    expect(service.tasks().find((t) => t.id === t2.id)?.status).toBe('running');
    expect(service.liveAnnouncement()).toContain('Converting');
  });

  it('aborts AbortController and calls onCancel when cancelled', () => {
    const controller = new AbortController();
    const onCancel = vi.fn();
    const handle = service.startTask({
      category: 'folder-sync',
      title: 'Syncing folder',
      abortController: controller,
      onCancel,
    });

    expect(handle.signal).toBe(controller.signal);
    expect(service.tasks()[0].cancellable).toBe(true);

    service.cancelTask(handle.id, 'Stopped by user');

    expect(controller.signal.aborted).toBe(true);
    expect(onCancel).toHaveBeenCalledTimes(1);
    const task = service.tasks().find((t) => t.id === handle.id);
    expect(task?.status).toBe('cancelled');
    expect(task?.subtitle).toBe('Stopped by user');
    expect(task?.cancellable).toBe(false);
    expect(service.liveAnnouncement()).toContain('Syncing folder');
  });

  it('keeps failed tasks pinned and supports retryTask and runAction', async () => {
    const onRetry = vi.fn();
    const actionRun = vi.fn();

    const failHandle = service.startTask({
      category: 'enrichment',
      title: 'Fetching covers',
    });
    failHandle.fail('Network timeout', { onRetry });

    const doneHandle = service.startTask({
      category: 'backup',
      title: 'Backup ZIP',
    });
    doneHandle.complete({
      actions: [{ id: 'download', label: 'Download', kind: 'primary', run: actionRun }],
    });

    await service.runAction(doneHandle.id, 'download');
    expect(actionRun).toHaveBeenCalledTimes(1);

    TestBed.flushEffects();
    vi.advanceTimersByTime(15000);

    // Completed task auto-dismissed; failed task stays pinned
    expect(service.tasks().find((t) => t.id === doneHandle.id)).toBeUndefined();
    expect(service.failedTasks()).toHaveLength(1);
    expect(service.failedTasks()[0].hasRetry).toBe(true);

    service.retryTask(failHandle.id);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(service.tasks()).toHaveLength(0);
  });

  it('auto-dismisses completed tasks according to preference and pauses while panel is open', () => {
    appPreferences.setBackgroundTaskAutoDismiss('10s');
    TestBed.flushEffects();

    const handle = service.startTask({ category: 'import', title: 'CSV import' });
    handle.complete();

    TestBed.flushEffects();
    vi.advanceTimersByTime(6000);
    expect(service.completedTasks()).toHaveLength(1);

    service.openPanel();
    TestBed.flushEffects();
    vi.advanceTimersByTime(20000);
    // Paused while panel is open
    expect(service.completedTasks()).toHaveLength(1);

    service.closePanel();
    TestBed.flushEffects();
    vi.advanceTimersByTime(9999);
    expect(service.completedTasks()).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(service.completedTasks()).toHaveLength(0);
  });

  it('respects manual auto-dismiss mode and clearFinished preserves running and failed tasks', () => {
    appPreferences.setBackgroundTaskAutoDismiss('manual');
    TestBed.flushEffects();

    const running = service.startTask({ category: 'audiobook', title: 'Uploading audio' });
    const failed = service.startTask({ category: 'ereader', title: 'Reading highlights' });
    failed.fail('Parse error');
    const done = service.startTask({ category: 'backup', title: 'Export done' });
    done.complete();
    const cancelled = service.startTask({ category: 'other', title: 'Other job' });
    cancelled.cancel();

    vi.advanceTimersByTime(60000);
    expect(service.tasks()).toHaveLength(4);

    service.clearFinished();
    expect(
      service
        .tasks()
        .map((t) => t.id)
        .sort()
    ).toEqual([failed.id, running.id].sort());
  });

  it('enforces 10-item cap, protects running tasks, and invokes onDispose on eviction and dismiss', () => {
    const runningDispose = vi.fn();
    const running = service.startTask({
      category: 'backup',
      title: 'Long running',
      onDispose: runningDispose,
    });

    const firstDoneDispose = vi.fn();
    const firstDone = service.startTask({
      category: 'other',
      title: 'Done #0',
      onDispose: firstDoneDispose,
    });
    const completeDispose = vi.fn();
    firstDone.complete({ onDispose: completeDispose });

    for (let i = 1; i <= MAX_BACKGROUND_TASK_HISTORY; i++) {
      const h = service.startTask({ category: 'other', title: `Done #${i}` });
      h.complete();
    }

    expect(service.tasks()).toHaveLength(MAX_BACKGROUND_TASK_HISTORY);
    expect(service.tasks().some((t) => t.id === running.id)).toBe(true);
    expect(runningDispose).not.toHaveBeenCalled();
    expect(service.tasks().some((t) => t.id === firstDone.id)).toBe(false);
    expect(firstDoneDispose).toHaveBeenCalledTimes(1);
    expect(completeDispose).toHaveBeenCalledTimes(1);

    service.openPanel();
    for (const task of [...service.tasks()]) {
      service.dismissTask(task.id);
    }
    expect(service.tasks()).toHaveLength(0);
    expect(service.isPanelOpen()).toBe(false);
    expect(runningDispose).toHaveBeenCalledTimes(1);
  });

  it('fires Web Notification strictly when opt-in enabled and document.hidden === true', () => {
    const created: string[] = [];
    class MockNotification {
      static permission: NotificationPermission = 'granted';
      static requestPermission = vi.fn().mockResolvedValue('granted');
      onclick: (() => void) | null = null;
      close = vi.fn();
      constructor(title: string) {
        created.push(title);
      }
    }
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      writable: true,
      value: MockNotification,
    });

    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });

    // Opt-in disabled by default -> no notification
    const t1 = service.startTask({ category: 'backup', title: 'Hidden task 1' });
    t1.complete();
    expect(created).toHaveLength(0);

    // Enable opt-in while visible -> still no notification
    appPreferences.setBackgroundSystemNotifications(true);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    const t2 = service.startTask({ category: 'backup', title: 'Visible task 2' });
    t2.complete();
    expect(created).toHaveLength(0);

    // Hidden + enabled -> fires on complete and fail
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    const t3 = service.startTask({ category: 'backup', title: 'Hidden task 3' });
    t3.complete({ subtitle: 'Ready' });
    const t4 = service.startTask({ category: 'import', title: 'Hidden task 4' });
    t4.fail('Corrupt ZIP');
    expect(created).toHaveLength(2);
  });

  it('clears timers and invokes onDispose callbacks on DestroyRef destroy', () => {
    const dispose = vi.fn();
    const handle = service.startTask({
      category: 'converter',
      title: 'Convert EPUB',
      onDispose: dispose,
    });
    handle.complete();

    TestBed.resetTestingModule();
    expect(dispose).toHaveBeenCalledTimes(1);
  });
});
