import {
  BackgroundTaskItem,
  StartBackgroundTaskOptions,
  clampBackgroundTaskProgress,
  MAX_BACKGROUND_TASK_HISTORY,
} from '../models/background-task.model';

export function findEvictionIndex(list: readonly BackgroundTaskItem[]): number {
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

export function createBackgroundTask(
  id: string,
  options: StartBackgroundTaskOptions
): BackgroundTaskItem {
  const cancellable = Boolean(options.abortController || options.onCancel);
  return {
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
}

export function evictExcessTasks(nextList: BackgroundTaskItem[]): BackgroundTaskItem[] {
  const evicted: BackgroundTaskItem[] = [];
  while (nextList.length > MAX_BACKGROUND_TASK_HISTORY) {
    const evictIndex = findEvictionIndex(nextList);
    if (evictIndex < 0) {
      break;
    }
    const [removed] = nextList.splice(evictIndex, 1);
    if (removed) {
      evicted.push(removed);
    }
  }
  return evicted;
}
