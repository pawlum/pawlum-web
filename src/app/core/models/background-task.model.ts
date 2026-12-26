import { BackgroundTaskAutoDismiss } from './app-preferences.model';

export type BackgroundTaskCategory =
  | 'backup'
  | 'import'
  | 'folder-sync'
  | 'enrichment'
  | 'converter'
  | 'audiobook'
  | 'ereader'
  | 'other';

export type BackgroundTaskStatus = 'running' | 'completed' | 'failed' | 'cancelled';

export interface BackgroundTaskAction {
  id: string;
  label: string;
  kind?: 'primary' | 'secondary';
  run: () => void | Promise<void>;
}

export interface BackgroundTaskItem {
  id: string;
  category: BackgroundTaskCategory;
  title: string;
  subtitle?: string;
  status: BackgroundTaskStatus;
  /** Clamped integer 0-100, or null for indeterminate progress. */
  progress: number | null;
  cancellable: boolean;
  startedAt: number;
  finishedAt?: number;
  errorMessage?: string;
  actions?: readonly BackgroundTaskAction[];
  hasRetry: boolean;
}

export interface BackgroundTaskPatch {
  title?: string;
  subtitle?: string;
  progress?: number | null;
}

export interface CompleteBackgroundTaskOptions {
  subtitle?: string;
  actions?: readonly BackgroundTaskAction[];
  onDispose?: () => void;
}

export interface FailBackgroundTaskOptions {
  subtitle?: string;
  onRetry?: () => void | Promise<void>;
}

export interface StartBackgroundTaskOptions {
  category: BackgroundTaskCategory;
  title: string;
  subtitle?: string;
  progress?: number | null;
  abortController?: AbortController;
  onCancel?: () => void;
  onRetry?: () => void | Promise<void>;
  onDispose?: () => void;
}

export interface BackgroundTaskHandle {
  readonly id: string;
  readonly signal?: AbortSignal;
  update(patch: BackgroundTaskPatch): void;
  complete(options?: CompleteBackgroundTaskOptions): void;
  fail(errorMessage: string, options?: FailBackgroundTaskOptions): void;
  cancel(subtitle?: string): void;
}

export const MAX_BACKGROUND_TASK_HISTORY = 10;

export const BACKGROUND_TASK_AUTO_DISMISS_MS: Record<
  Exclude<BackgroundTaskAutoDismiss, 'manual'>,
  number
> = {
  '5s': 5000,
  '10s': 10000,
};

export function clampBackgroundTaskProgress(progress: number | null | undefined): number | null {
  if (progress === null || progress === undefined || !Number.isFinite(progress)) {
    return null;
  }
  return Math.min(100, Math.max(0, Math.round(progress)));
}
