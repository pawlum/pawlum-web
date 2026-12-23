export interface SettingsEreaderImportI18n {
  ereaderImport: {
    cardTitle: string;
    cardDescription: string;
    cardAction: string;
    cardBadge: string;
    modalTitle: string;
    modalSubtitle: string;
    privacyTitle: string;
    privacyDescription: string;
    dropzoneLabel: string;
    dropzoneActiveLabel: string;
    dropzoneHint: string;
    selectFilesAction: string;
    supportedFormatsLabel: string;
    parsingTitle: string;
    parsingDescription: string;
    parsingSqliteHint: string;
    summaryDetectedBooks: string;
    summaryNewAnnotations: string;
    summaryDuplicateAnnotations: string;
    summaryMatchedBooks: string;
    nonRegressiveLabel: string;
    nonRegressiveDescription: string;
    colBook: string;
    colProgress: string;
    colAnnotations: string;
    colAction: string;
    matchBadgeIsbn: string;
    matchBadgeTitleAuthor: string;
    unmatchedBadge: string;
    actionLinkPrefix: string;
    actionCreateNew: string;
    actionSkip: string;
    annotationsNewLabel: string;
    annotationsDupLabel: string;
    progressUnknown: string;
    noBooksDetected: string;
    warningLabel: string;
    commitAction: string;
    committingAction: string;
    cancelAction: string;
    backAction: string;
    doneTitle: string;
    doneSubtitle: string;
    doneBooksCreated: string;
    doneBooksUpdated: string;
    doneAnnotationsImported: string;
    doneDuplicatesSkipped: string;
    doneAction: string;
    importAnotherAction: string;
    errorUnsupportedFile: string;
    errorMalformedInput: string;
    errorFileTooLarge: string;
    errorInvalidSqlite: string;
    errorNestingLimit: string;
    errorUnsupportedSchema: string;
    errorGeneric: string;
    errorCommitFailed: string;
    errorNoFilesSelected: string;
    importCompletedBanner: string;
  };
}

export const ES_SETTINGS_EREADER_IMPORT: SettingsEreaderImportI18n = {
  ereaderImport: {
    cardTitle: 'Lector electrónico local (KOReader / Kobo)',
    cardDescription:
      'Importa progreso, subrayados y notas desde archivos .lua, .json, KoboReader.sqlite o .txt / .md sin salir de tu dispositivo.',
    cardAction: 'Importar desde eReader',
    cardBadge: '100% local',
    modalTitle: 'Importar desde KOReader / Kobo',
    modalSubtitle:
      'Detecta progreso y subrayados, previsualiza coincidencias y evita duplicados antes de guardar.',
    privacyTitle: '100% local en tu navegador',
    privacyDescription:
      'Tus archivos nunca salen de tu dispositivo ni se envían a ningún servidor. Funciona incluso en modo offline.',
    dropzoneLabel: 'Selecciona o arrastra tus archivos de KOReader o Kobo',
    dropzoneActiveLabel: 'Suelta los archivos aquí para analizarlos',
    dropzoneHint: 'Puedes elegir uno o varios archivos a la vez.',
    selectFilesAction: 'Elegir archivos',
    supportedFormatsLabel: 'Formatos compatibles',
    parsingTitle: 'Analizando archivos localmente...',
    parsingDescription: 'Leyendo "{file}" en tu navegador.',
    parsingSqliteHint: 'Procesando KoboReader.sqlite en segundo plano (Web Worker)...',
    summaryDetectedBooks: 'Libros detectados',
    summaryNewAnnotations: 'Anotaciones nuevas',
    summaryDuplicateAnnotations: 'Duplicadas omitidas',
    summaryMatchedBooks: 'Coincidencias',
    nonRegressiveLabel: 'Solo actualizar el progreso si es mayor al actual',
    nonRegressiveDescription:
      'Evita que un archivo antiguo del eReader sobrescriba un progreso más reciente en tu biblioteca.',
    colBook: 'Libro',
    colProgress: 'Progreso',
    colAnnotations: 'Anotaciones',
    colAction: 'Acción',
    matchBadgeIsbn: 'ISBN',
    matchBadgeTitleAuthor: 'Título/Autor',
    unmatchedBadge: 'Nuevo',
    actionLinkPrefix: 'Vincular a "{title}"',
    actionCreateNew: 'Crear libro nuevo',
    actionSkip: 'Omitir',
    annotationsNewLabel: '{count} nuevas',
    annotationsDupLabel: '{count} dup.',
    progressUnknown: 'Sin progreso',
    noBooksDetected: 'No se detectaron libros en los archivos seleccionados.',
    warningLabel: 'Aviso',
    commitAction: 'Importar selección',
    committingAction: 'Importando...',
    cancelAction: 'Cancelar',
    backAction: 'Cambiar archivos',
    doneTitle: 'Importación completada',
    doneSubtitle: 'Los cambios se han guardado en tu biblioteca local.',
    doneBooksCreated: 'Libros creados',
    doneBooksUpdated: 'Libros actualizados',
    doneAnnotationsImported: 'Anotaciones importadas',
    doneDuplicatesSkipped: 'Duplicadas omitidas',
    doneAction: 'Listo',
    importAnotherAction: 'Importar más archivos',
    errorUnsupportedFile:
      'Formato no compatible. Usa archivos .lua, .json, .sqlite, .txt o .md de KOReader o Kobo.',
    errorMalformedInput: 'No se pudo leer el archivo porque su contenido está dañado o incompleto.',
    errorFileTooLarge: 'El archivo supera el tamaño máximo permitido para procesarse en local.',
    errorInvalidSqlite: 'El archivo seleccionado no es una base de datos KoboReader.sqlite válida.',
    errorNestingLimit: 'El archivo .lua supera la profundidad máxima permitida.',
    errorUnsupportedSchema:
      'La estructura del archivo no coincide con un formato KOReader o Kobo compatible.',
    errorGeneric: 'Ocurrió un error al analizar el archivo local.',
    errorCommitFailed: 'No se pudieron guardar los cambios en IndexedDB.',
    errorNoFilesSelected: 'Selecciona al menos un archivo para continuar.',
    importCompletedBanner:
      'Importación eReader completada: {created} creados, {updated} actualizados, {annotations} anotaciones.',
  },
};
