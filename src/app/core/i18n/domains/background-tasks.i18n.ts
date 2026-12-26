export interface BackgroundTasksI18n {
  backgroundTasks: {
    pillAriaActive: string;
    pillAriaIdle: string;
    pillCountLabel: string;
    pillFailedLabel: string;
    pillDoneLabel: string;
    panelTitle: string;
    panelCloseAria: string;
    emptyState: string;
    clearFinished: string;
    cancelAction: string;
    retryAction: string;
    dismissAction: string;
    statusRunning: string;
    statusCompleted: string;
    statusFailed: string;
    statusCancelled: string;
    indeterminateProgress: string;
    systemNotificationCompletedTitle: string;
    systemNotificationFailedTitle: string;
    announcements: {
      started: string;
      completed: string;
      failed: string;
      cancelled: string;
    };
  };
}

export const ES_BACKGROUND_TASKS: BackgroundTasksI18n = {
  backgroundTasks: {
    pillAriaActive: 'Tareas en segundo plano: {count} en curso. Abrir panel',
    pillAriaIdle: 'Tareas en segundo plano. Abrir panel',
    pillCountLabel: '{count} en curso',
    pillFailedLabel: '{count} con error',
    pillDoneLabel: 'Listo',
    panelTitle: 'Tareas en segundo plano',
    panelCloseAria: 'Cerrar panel de tareas',
    emptyState: 'No hay tareas activas ni recientes.',
    clearFinished: 'Limpiar completadas',
    cancelAction: 'Cancelar',
    retryAction: 'Reintentar',
    dismissAction: 'Descartar',
    statusRunning: 'En curso',
    statusCompleted: 'Completada',
    statusFailed: 'Error',
    statusCancelled: 'Cancelada',
    indeterminateProgress: 'Procesando...',
    systemNotificationCompletedTitle: 'Pawlum · Tarea completada',
    systemNotificationFailedTitle: 'Pawlum · Error en tarea',
    announcements: {
      started: 'Tarea iniciada: {title}',
      completed: 'Tarea completada: {title}',
      failed: 'Error en tarea: {title}',
      cancelled: 'Tarea cancelada: {title}',
    },
  },
};
