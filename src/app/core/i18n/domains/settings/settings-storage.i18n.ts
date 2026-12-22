export interface SettingsStorageI18n {
  storage: {
    sectionTitle: string;
    sectionDescription: string;
    engineLabel: string;
    engineIndexedDb: string;
    engineLocalStorage: string;
    healthLabel: string;
    healthHealthy: string;
    healthModerate: string;
    healthNearLimit: string;
    totalUsedLabel: string;
    browserQuotaLabel: string;
    quotaUnavailable: string;
    categoryBooksMetadata: string;
    categoryCoversBase64: string;
    categoryEbookFiles: string;
    categoryReadingLogs: string;
    categoryAnnotations: string;
    categoryPreferences: string;
    booksCountLabel: string;
    coversCountLabel: string;
    ebookFilesCountLabel: string;
    logsCountLabel: string;
    annotationsCountLabel: string;
    ebookManagerTitle: string;
    ebookManagerToggleExpand: string;
    ebookManagerToggleCollapse: string;
    ebookManagerEmpty: string;
    ebookDeleteFileOnlyAction: string;
    ebookOpenBookAriaPrefix: string;
    ebookDeleteConfirmTitle: string;
    ebookDeleteConfirmMessage: string;
    ebookDeleteConfirmAction: string;
    ebookDeletedFeedback: string;
    ebookUnknownBookTitle: string;
    refreshAction: string;
    persistenceLabel: string;
    persistencePersisted: string;
    persistenceBestEffort: string;
    persistenceUnsupported: string;
    requestPersistentAction: string;
    requestPersistentGranted: string;
    requestPersistentDenied: string;
    requestPersistentUnsupported: string;
    diagnosticsLabel: string;
    diagnosticsVersionPrefix: string;
    diagnosticsStoresLabel: string;
  };
}

export const ES_SETTINGS_STORAGE: SettingsStorageI18n = {
  storage: {
    sectionTitle: 'Inspector de almacenamiento local',
    sectionDescription:
      'Consulta el espacio ocupado por tu biblioteca, portadas y sesiones en este navegador.',
    engineLabel: 'Motor activo',
    engineIndexedDb: 'IndexedDB',
    engineLocalStorage: 'LocalStorage (respaldo)',
    healthLabel: 'Estado de cuota',
    healthHealthy: 'Saludable',
    healthModerate: 'Moderado',
    healthNearLimit: 'Cerca del límite',
    totalUsedLabel: 'Uso total de Pawlum',
    browserQuotaLabel: 'Cuota del navegador',
    quotaUnavailable: 'No disponible',
    categoryBooksMetadata: 'Metadatos de libros',
    categoryCoversBase64: 'Portadas locales (Base64)',
    categoryEbookFiles: 'Archivos eBook (IndexedDB)',
    categoryReadingLogs: 'Sesiones de lectura',
    categoryAnnotations: 'Anotaciones y citas',
    categoryPreferences: 'Ajustes y metas',
    booksCountLabel: 'Libros',
    coversCountLabel: 'Portadas locales',
    ebookFilesCountLabel: 'eBooks',
    logsCountLabel: 'Sesiones',
    annotationsCountLabel: 'Anotaciones',
    ebookManagerTitle: 'Gestión de archivos eBook locales',
    ebookManagerToggleExpand: 'Ver archivos',
    ebookManagerToggleCollapse: 'Ocultar archivos',
    ebookManagerEmpty: 'No hay archivos eBook almacenados localmente.',
    ebookDeleteFileOnlyAction: 'Eliminar solo archivo eBook',
    ebookOpenBookAriaPrefix: 'Abrir en el catálogo: ',
    ebookDeleteConfirmTitle: '¿Eliminar archivo eBook local?',
    ebookDeleteConfirmMessage:
      'Se eliminará el binario de IndexedDB para liberar espacio. La ficha del libro, portada, notas y sesiones de lectura se conservarán intactas.',
    ebookDeleteConfirmAction: 'Eliminar archivo',
    ebookDeletedFeedback: 'Archivo eBook eliminado. Metadatos y sesiones conservados.',
    ebookUnknownBookTitle: 'Libro sin título',
    refreshAction: 'Actualizar',
    persistenceLabel: 'Persistencia',
    persistencePersisted: 'Protegido contra borrado',
    persistenceBestEffort: 'Mejor esfuerzo',
    persistenceUnsupported: 'No compatible',
    requestPersistentAction: 'Solicitar almacenamiento persistente',
    requestPersistentGranted:
      'Almacenamiento protegido contra el borrado automático del navegador.',
    requestPersistentDenied:
      'El navegador mantuvo el modo estándar; instalar la PWA o añadir a marcadores aumenta la aprobación.',
    requestPersistentUnsupported: 'Este navegador no permite solicitar almacenamiento persistente.',
    diagnosticsLabel: 'Diagnóstico',
    diagnosticsVersionPrefix: 'v',
    diagnosticsStoresLabel: 'almacenes',
  },
};
