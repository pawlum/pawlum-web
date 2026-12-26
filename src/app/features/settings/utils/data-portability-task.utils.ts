import { BackgroundTaskCategory } from '@core/models/background-task.model';
import { BackgroundTaskService } from '@core/services/background-task.service';

export interface PortabilityTaskOptions {
  suppressBackgroundTask?: boolean;
}

export interface RunPortabilityTaskOptions<T> {
  backgroundTasks: BackgroundTaskService;
  category: BackgroundTaskCategory;
  title: string;
  doneTitle: string;
  fallbackError: string;
  subtitle?: string;
  suppress?: boolean;
  onRetry?: () => void | Promise<void>;
  formatSummary: (result: T) => string;
  work: () => Promise<T>;
}

export async function runPortabilityTask<T>(options: RunPortabilityTaskOptions<T>): Promise<T> {
  if (options.suppress) {
    return options.work();
  }

  const handle = options.backgroundTasks.startTask({
    category: options.category,
    title: options.title,
    subtitle: options.subtitle,
    progress: null,
    onRetry: options.onRetry,
  });

  try {
    const result = await options.work();
    handle.update({ title: options.doneTitle });
    handle.complete({ subtitle: options.formatSummary(result) });
    return result;
  } catch (error: unknown) {
    const message = error instanceof Error && error.message ? error.message : options.fallbackError;
    handle.fail(message, options.onRetry ? { onRetry: options.onRetry } : undefined);
    throw error;
  }
}
