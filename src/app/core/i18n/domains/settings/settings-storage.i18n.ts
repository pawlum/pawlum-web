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
    categoryAudiobookFiles: string;
    categoryReadingLogs: string;
    categoryAnnotations: string;
    categoryPreferences: string;
    booksCountLabel: string;
    coversCountLabel: string;
    ebookFilesCountLabel: string;
    audiobookFilesCountLabel: string;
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
    audiobookManagerTitle: string;
    audiobookManagerToggleExpand: string;
    audiobookManagerToggleCollapse: string;
    audiobookManagerEmpty: string;
    audiobookDeleteFileOnlyAction: string;
    audiobookDeleteConfirmTitle: string;
    audiobookDeleteConfirmMessage: string;
    audiobookDeleteConfirmAction: string;
    audiobookDeletedFeedback: string;
    audiobookTracksCountLabel: string;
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
    categoryAudiobookFiles: 'Audiolibros (IndexedDB)',
    categoryReadingLogs: 'Sesiones de lectura',
    categoryAnnotations: 'Anotaciones y citas',
    categoryPreferences: 'Ajustes y metas',
    booksCountLabel: 'Libros',
    coversCountLabel: 'Portadas locales',
    ebookFilesCountLabel: 'eBooks',
    audiobookFilesCountLabel: 'audiolibros',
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
    audiobookManagerTitle: 'Gestión de audiolibros locales',
    audiobookManagerToggleExpand: 'Ver archivos',
    audiobookManagerToggleCollapse: 'Ocultar archivos',
    audiobookManagerEmpty: 'No hay audiolibros almacenados localmente.',
    audiobookDeleteFileOnlyAction: 'Eliminar solo archivos de audio',
    audiobookDeleteConfirmTitle: '¿Eliminar archivos de audio locales?',
    audiobookDeleteConfirmMessage:
      'Se eliminarán los archivos de audio de IndexedDB para liberar espacio. La ficha del libro, portada, capítulos, marcadores y sesiones de lectura se conservarán intactos.',
    audiobookDeleteConfirmAction: 'Eliminar audio',
    audiobookDeletedFeedback: 'Archivos de audio eliminados. Metadatos y sesiones conservados.',
    audiobookTracksCountLabel: 'pistas',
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
