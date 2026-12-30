export interface SettingsMetadataCacheI18n {
  title: string;
  description: string;
  countsLabel: string;
  booksLabel: string;
  sagasLabel: string;
  clearAction: string;
  clearConfirmTitle: string;
  clearConfirmMessage: string;
  clearConfirmAction: string;
  clearSuccess: string;
}

export const ES_SETTINGS_METADATA_CACHE: SettingsMetadataCacheI18n = {
  title: 'Caché de metadatos (libros y sagas)',
  description:
    'Guarda búsquedas recientes en IndexedDB (7 días libros, 14 días sagas, máx. 150 entradas LRU) para consultas instantáneas y uso offline.',
  countsLabel: 'Entradas en caché:',
  booksLabel: 'libros',
  sagasLabel: 'sagas',
  clearAction: 'Limpiar caché',
  clearConfirmTitle: '¿Limpiar caché de metadatos?',
  clearConfirmMessage:
    'Se eliminarán todas las respuestas de búsqueda guardadas en IndexedDB. Tus libros y sagas no se verán afectados.',
  clearConfirmAction: 'Sí, limpiar caché',
  clearSuccess: 'Caché de metadatos limpiada correctamente.',
};
