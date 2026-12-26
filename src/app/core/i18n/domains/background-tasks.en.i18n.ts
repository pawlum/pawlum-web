import type { BackgroundTasksI18n } from './background-tasks.i18n';

export const EN_BACKGROUND_TASKS: BackgroundTasksI18n = {
  backgroundTasks: {
    pillAriaActive: 'Background tasks: {count} running. Open panel',
    pillAriaIdle: 'Background tasks. Open panel',
    pillCountLabel: '{count} running',
    pillFailedLabel: '{count} failed',
    pillDoneLabel: 'Done',
    panelTitle: 'Background tasks',
    panelCloseAria: 'Close tasks panel',
    emptyState: 'No active or recent tasks.',
    clearFinished: 'Clear finished',
    cancelAction: 'Cancel',
    retryAction: 'Retry',
    dismissAction: 'Dismiss',
    statusRunning: 'Running',
    statusCompleted: 'Completed',
    statusFailed: 'Failed',
    statusCancelled: 'Cancelled',
    indeterminateProgress: 'Processing...',
    systemNotificationCompletedTitle: 'Pawlum · Task completed',
    systemNotificationFailedTitle: 'Pawlum · Task failed',
    announcements: {
      started: 'Task started: {title}',
      completed: 'Task completed: {title}',
      failed: 'Task failed: {title}',
      cancelled: 'Task cancelled: {title}',
    },
  },
};
