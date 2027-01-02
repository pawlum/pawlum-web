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
    pipelines: {
      backupZipTitle: string;
      backupZipDoneTitle: string;
      backupEbooksZipTitle: string;
      backupEbooksZipDoneTitle: string;
      backupEncryptedTitle: string;
      backupEncryptedDoneTitle: string;
      backupDecryptTitle: string;
      backupDecryptDoneTitle: string;
      backupJsonTitle: string;
      backupJsonDoneTitle: string;
      importAnalyzeZipTitle: string;
      importAnalyzeZipDoneTitle: string;
      importExecuteTitle: string;
      importExecuteDoneTitle: string;
      importSummaryTemplate: string;
      backupFailedFallback: string;
      folderSyncTitle: string;
      folderSyncDoneTitle: string;
      folderSyncRestoreTitle: string;
      folderSyncRestoreDoneTitle: string;
      folderSyncFailedFallback: string;
      folderSyncSummaryTemplate: string;
      enrichmentIsbnTitle: string;
      enrichmentStrictTitle: string;
      enrichmentIntegralTitle: string;
      enrichmentAutoTitle: string;
      enrichmentDoneTitle: string;
      enrichmentCancelledSubtitle: string;
      enrichmentSummaryTemplate: string;
      enrichmentAutoSummaryTemplate: string;
      enrichmentFailedFallback: string;
      ereaderParseTitle: string;
      ereaderParseSqliteSubtitle: string;
      ereaderParseDoneTitle: string;
      ereaderCommitTitle: string;
      ereaderCommitDoneTitle: string;
      ereaderSummaryTemplate: string;
      ereaderFailedFallback: string;
      audiobookExtractTitle: string;
      audiobookExtractDoneTitle: string;
      audiobookSaveTitle: string;
      audiobookSaveDoneTitle: string;
      audiobookTrackSubtitleTemplate: string;
      audiobookSaveSummaryTemplate: string;
      audiobookFailedFallback: string;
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
    pipelines: {
      backupZipTitle: 'Exportando copia .ZIP',
      backupZipDoneTitle: 'Copia .ZIP completada',
      backupEbooksZipTitle: 'Exportando biblioteca de eBooks',
      backupEbooksZipDoneTitle: 'Biblioteca de eBooks exportada',
      backupEncryptedTitle: 'Exportando copia cifrada',
      backupEncryptedDoneTitle: 'Copia cifrada completada',
      backupDecryptTitle: 'Descifrando copia de seguridad',
      backupDecryptDoneTitle: 'Copia descifrada',
      backupJsonTitle: 'Exportando copia JSON',
      backupJsonDoneTitle: 'Copia JSON completada',
      importAnalyzeZipTitle: 'Analizando copia .ZIP',
      importAnalyzeZipDoneTitle: 'Copia .ZIP analizada',
      importExecuteTitle: 'Importando biblioteca',
      importExecuteDoneTitle: 'Importación completada',
      importSummaryTemplate: '{books} libros, {logs} sesiones, {annotations} notas',
      backupFailedFallback: 'Error al procesar la copia.',
      folderSyncTitle: 'Sincronización con carpeta local',
      folderSyncDoneTitle: 'Carpeta local sincronizada',
      folderSyncRestoreTitle: 'Leyendo copia desde carpeta local',
      folderSyncRestoreDoneTitle: 'Copia local lista para restaurar',
      folderSyncFailedFallback: 'Error al sincronizar la carpeta local.',
      folderSyncSummaryTemplate: '{file} → {folder}',
      enrichmentIsbnTitle: 'Enriqueciendo por ISBN',
      enrichmentStrictTitle: 'Buscando portadas exactas',
      enrichmentIntegralTitle: 'Enriquecimiento integral',
      enrichmentAutoTitle: 'Actualización automática de metadatos',
      enrichmentDoneTitle: 'Enriquecimiento completado',
      enrichmentCancelledSubtitle: 'Detenido en {processed}/{total}',
      enrichmentSummaryTemplate: '{updated} actualizados · {processed}/{total}',
      enrichmentAutoSummaryTemplate: '{updated} libros actualizados',
      enrichmentFailedFallback: 'Error al enriquecer metadatos.',
      ereaderParseTitle: 'Leyendo archivos del eReader',
      ereaderParseSqliteSubtitle: 'Procesando SQLite: {file}',
      ereaderParseDoneTitle: 'Archivos del eReader analizados',
      ereaderCommitTitle: 'Importando desde eReader',
      ereaderCommitDoneTitle: 'Importación de eReader completada',
      ereaderSummaryTemplate: '{books} libros, {annotations} anotaciones',
      ereaderFailedFallback: 'Error al importar desde eReader.',
      audiobookExtractTitle: 'Extrayendo metadatos de audiolibro',
      audiobookExtractDoneTitle: 'Audiolibro analizado',
      audiobookSaveTitle: 'Guardando audiolibro',
      audiobookSaveDoneTitle: 'Audiolibro guardado',
      audiobookTrackSubtitleTemplate: 'Pista {current}/{total} · {file}',
      audiobookSaveSummaryTemplate: '{tracks} pistas · {size}',
      audiobookFailedFallback: 'Error al procesar el audiolibro.',
    },
  },
};
