import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { I18nService } from '../i18n/i18n.service';
import {
  BACKGROUND_TASK_AUTO_DISMISS_MS,
  BackgroundTaskHandle,
  BackgroundTaskItem,
  BackgroundTaskPatch,
  CompleteBackgroundTaskOptions,
  FailBackgroundTaskOptions,
  MAX_BACKGROUND_TASK_HISTORY,
  StartBackgroundTaskOptions,
  clampBackgroundTaskProgress,
} from '../models/background-task.model';
import { sendBackgroundSystemNotification } from '../utils/background-notifications.utils';
import { AppPreferencesService } from './app-preferences.service';

interface TaskInternalRecord {
  abortController?: AbortController;
  onCancel?: () => void;
  onRetry?: () => void | Promise<void>;
  disposeCallbacks: (() => void)[];
  autoDismissTimer: ReturnType<typeof setTimeout> | null;
}

let nextTaskId = 0;

function formatAnnouncement(template: string, title: string): string {
  return template.replace('{title}', title);
}

@Injectable({
  providedIn: 'root',
})
export class BackgroundTaskService {
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _tasks = signal<readonly BackgroundTaskItem[]>([]);
  private readonly internals = new Map<string, TaskInternalRecord>();

  readonly tasks = this._tasks.asReadonly();
  readonly activeTasks = computed(() => this._tasks().filter((t) => t.status === 'running'));
  readonly failedTasks = computed(() => this._tasks().filter((t) => t.status === 'failed'));
  readonly completedTasks = computed(() =>
    this._tasks().filter((t) => t.status === 'completed' || t.status === 'cancelled')
  );

  readonly activeCount = computed(() => this.activeTasks().length);
  readonly hasActiveTasks = computed(() => this.activeCount() > 0);
  readonly hasVisibleTasks = computed(() => this._tasks().length > 0);

  readonly aggregateProgress = computed<number | null>(() => {
    const deterministic = this.activeTasks().filter(
      (task): task is BackgroundTaskItem & { progress: number } => task.progress !== null
    );
    if (deterministic.length === 0) {
      return null;
    }
    const sum = deterministic.reduce((acc, task) => acc + task.progress, 0);
    return Math.round(sum / deterministic.length);
  });

  readonly isPanelOpen = signal(false);
  readonly liveAnnouncement = signal('');

  constructor() {
    effect(() => {
      const mode = this.appPreferences.backgroundTaskAutoDismiss();
      const panelOpen = this.isPanelOpen();
      untracked(() => {
        this.rescheduleAllAutoDismiss(mode, panelOpen);
      });
    });

    this.destroyRef.onDestroy(() => {
      for (const record of this.internals.values()) {
        this.clearRecordTimer(record);
        this.runDisposeCallbacks(record);
      }
      this.internals.clear();
    });
  }

  openPanel(): void {
    this.isPanelOpen.set(true);
  }

  closePanel(): void {
    this.isPanelOpen.set(false);
  }

  togglePanel(): void {
    this.isPanelOpen.update((open) => !open);
  }

  startTask(options: StartBackgroundTaskOptions): BackgroundTaskHandle {
    const id = `bg-task-${++nextTaskId}-${Date.now()}`;
    const abortController = options.abortController;
    const cancellable = Boolean(abortController || options.onCancel);
    const item: BackgroundTaskItem = {
      id,
      category: options.category,
      title: options.title,
      subtitle: options.subtitle,
      status: 'running',
      progress: clampBackgroundTaskProgress(options.progress),
      cancellable,
      startedAt: Date.now(),
      hasRetry: Boolean(options.onRetry),
    };

    const record: TaskInternalRecord = {
      abortController,
      onCancel: options.onCancel,
      onRetry: options.onRetry,
      disposeCallbacks: options.onDispose ? [options.onDispose] : [],
      autoDismissTimer: null,
    };
    this.internals.set(id, record);

    this.updateTasksWithEviction([item, ...this._tasks()]);
    this.announce('started', item.title);

    return {
      id,
      signal: abortController?.signal,
      update: (patch) => this.updateTask(id, patch),
      complete: (completeOptions) => this.completeTask(id, completeOptions),
      fail: (errorMessage, failOptions) => this.failTask(id, errorMessage, failOptions),
      cancel: (subtitle) => this.cancelTask(id, subtitle),
    };
  }

  cancelTask(id: string, subtitle?: string): void {
    const current = this._tasks().find((t) => t.id === id);
    if (!current || current.status !== 'running') {
      return;
    }

    const record = this.internals.get(id);
    const finishedAt = Date.now();
    this._tasks.update((list) =>
      list.map((task) =>
        task.id === id
          ? {
              ...task,
              status: 'cancelled',
              cancellable: false,
              finishedAt,
              subtitle: subtitle ?? task.subtitle,
            }
          : task
      )
    );

    if (record) {
      if (record.abortController && !record.abortController.signal.aborted) {
        record.abortController.abort();
      }
      if (record.onCancel) {
        try {
          record.onCancel();
        } catch (error) {
          console.warn('[BackgroundTaskService] onCancel callback failed:', error);
        }
      }
      this.scheduleAutoDismissForTask(id, record);
    }

    this.announce('cancelled', current.title);
  }

  retryTask(id: string): void {
    const current = this._tasks().find((t) => t.id === id);
    if (!current || current.status !== 'failed') {
      return;
    }
    const retryFn = this.internals.get(id)?.onRetry;
    this.dismissTask(id);
    if (retryFn) {
      void Promise.resolve(retryFn()).catch((error) => {
        console.warn('[BackgroundTaskService] onRetry callback failed:', error);
      });
    }
  }

  async runAction(taskId: string, actionId: string): Promise<void> {
    const task = this._tasks().find((t) => t.id === taskId);
    const action = task?.actions?.find((item) => item.id === actionId);
    if (!action) {
      return;
    }
    await action.run();
  }

  dismissTask(id: string): void {
    const record = this.internals.get(id);
    if (record) {
      this.clearRecordTimer(record);
      this.runDisposeCallbacks(record);
      this.internals.delete(id);
    }

    this._tasks.update((list) => list.filter((task) => task.id !== id));
    if (this._tasks().length === 0) {
      this.isPanelOpen.set(false);
    }
  }

  clearFinished(): void {
    const toRemove = this._tasks().filter(
      (task) => task.status === 'completed' || task.status === 'cancelled'
    );
    if (toRemove.length === 0) {
      return;
    }
    const removeIds = new Set(toRemove.map((task) => task.id));
    for (const id of removeIds) {
      const record = this.internals.get(id);
      if (record) {
        this.clearRecordTimer(record);
        this.runDisposeCallbacks(record);
        this.internals.delete(id);
      }
    }
    this._tasks.update((list) => list.filter((task) => !removeIds.has(task.id)));
    if (this._tasks().length === 0) {
      this.isPanelOpen.set(false);
    }
  }

  private updateTask(id: string, patch: BackgroundTaskPatch): void {
    this._tasks.update((list) =>
      list.map((task) => {
        if (task.id !== id || task.status !== 'running') {
          return task;
        }
        return {
          ...task,
          title: patch.title ?? task.title,
          subtitle: patch.subtitle !== undefined ? patch.subtitle : task.subtitle,
          progress:
            patch.progress !== undefined
              ? clampBackgroundTaskProgress(patch.progress)
              : task.progress,
        };
      })
    );
  }

  private completeTask(id: string, options?: CompleteBackgroundTaskOptions): void {
    const current = this._tasks().find((t) => t.id === id);
    if (!current || current.status !== 'running') {
      return;
    }

    const record = this.internals.get(id);
    if (record && options?.onDispose) {
      record.disposeCallbacks.push(options.onDispose);
    }

    const finishedAt = Date.now();
    const nextSubtitle = options?.subtitle !== undefined ? options.subtitle : current.subtitle;
    this._tasks.update((list) =>
      list.map((task) =>
        task.id === id
          ? {
              ...task,
              status: 'completed',
              progress: 100,
              cancellable: false,
              finishedAt,
              subtitle: nextSubtitle,
              actions: options?.actions ?? task.actions,
            }
          : task
      )
    );

    if (record) {
      this.scheduleAutoDismissForTask(id, record);
    }

    this.announce('completed', current.title);
    this.notifyIfBackground(
      this.i18n.t().backgroundTasks.systemNotificationCompletedTitle,
      nextSubtitle ? `${current.title} — ${nextSubtitle}` : current.title,
      id
    );
  }

  private failTask(id: string, errorMessage: string, options?: FailBackgroundTaskOptions): void {
    const current = this._tasks().find((t) => t.id === id);
    if (!current || current.status !== 'running') {
      return;
    }

    const record = this.internals.get(id);
    if (record) {
      this.clearRecordTimer(record);
      if (options?.onRetry) {
        record.onRetry = options.onRetry;
      }
    }

    const finishedAt = Date.now();
    const hasRetry = Boolean(record?.onRetry ?? options?.onRetry);
    const nextSubtitle = options?.subtitle !== undefined ? options.subtitle : current.subtitle;

    this._tasks.update((list) =>
      list.map((task) =>
        task.id === id
          ? {
              ...task,
              status: 'failed',
              cancellable: false,
              finishedAt,
              errorMessage,
              subtitle: nextSubtitle,
              hasRetry,
            }
          : task
      )
    );

    this.announce('failed', current.title);
    this.notifyIfBackground(
      this.i18n.t().backgroundTasks.systemNotificationFailedTitle,
      `${current.title}: ${errorMessage}`,
      id
    );
  }

  private updateTasksWithEviction(nextList: BackgroundTaskItem[]): void {
    const evicted: BackgroundTaskItem[] = [];
    while (nextList.length > MAX_BACKGROUND_TASK_HISTORY) {
      const evictIndex = this.findEvictionIndex(nextList);
      if (evictIndex < 0) {
        break;
      }
      const [removed] = nextList.splice(evictIndex, 1);
      if (removed) {
        evicted.push(removed);
      }
    }

    for (const removed of evicted) {
      const record = this.internals.get(removed.id);
      if (record) {
        this.clearRecordTimer(record);
        this.runDisposeCallbacks(record);
        this.internals.delete(removed.id);
      }
    }

    this._tasks.set(nextList);
  }

  private findEvictionIndex(list: readonly BackgroundTaskItem[]): number {
    for (let i = list.length - 1; i >= 0; i--) {
      const status = list[i].status;
      if (status === 'completed' || status === 'cancelled') {
        return i;
      }
    }
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].status === 'failed') {
        return i;
      }
    }
    return -1;
  }

  private rescheduleAllAutoDismiss(mode: '5s' | '10s' | 'manual', panelOpen: boolean): void {
    for (const record of this.internals.values()) {
      this.clearRecordTimer(record);
    }
    if (panelOpen || mode === 'manual') {
      return;
    }
    const delayMs = BACKGROUND_TASK_AUTO_DISMISS_MS[mode];
    for (const task of this._tasks()) {
      if (task.status === 'completed' || task.status === 'cancelled') {
        const record = this.internals.get(task.id);
        if (record) {
          record.autoDismissTimer = setTimeout(() => {
            this.dismissTask(task.id);
          }, delayMs);
        }
      }
    }
  }

  private scheduleAutoDismissForTask(id: string, record: TaskInternalRecord): void {
    this.clearRecordTimer(record);
    const mode = this.appPreferences.backgroundTaskAutoDismiss();
    if (this.isPanelOpen() || mode === 'manual') {
      return;
    }
    const delayMs = BACKGROUND_TASK_AUTO_DISMISS_MS[mode];
    record.autoDismissTimer = setTimeout(() => {
      this.dismissTask(id);
    }, delayMs);
  }

  private clearRecordTimer(record: TaskInternalRecord): void {
    if (record.autoDismissTimer !== null) {
      clearTimeout(record.autoDismissTimer);
      record.autoDismissTimer = null;
    }
  }

  private runDisposeCallbacks(record: TaskInternalRecord): void {
    const callbacks = record.disposeCallbacks.splice(0);
    for (const cb of callbacks) {
      try {
        cb();
      } catch (error) {
        console.warn('[BackgroundTaskService] onDispose callback failed:', error);
      }
    }
  }

  private announce(kind: 'started' | 'completed' | 'failed' | 'cancelled', title: string): void {
    const announcements = this.i18n.t().backgroundTasks.announcements;
    this.liveAnnouncement.set(formatAnnouncement(announcements[kind], title));
  }

  private notifyIfBackground(title: string, body: string, tag: string): void {
    if (!this.appPreferences.backgroundSystemNotifications()) {
      return;
    }
    sendBackgroundSystemNotification(title, body, tag);
  }
}
