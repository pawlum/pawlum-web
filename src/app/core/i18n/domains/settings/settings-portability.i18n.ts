export interface SettingsPortabilityI18n {
  portability: {
    sectionTitle: string;
    sectionDescription: string;
    includePreferencesLabel: string;
    includePreferencesDescription: string;
    lastBackupLabel: string;
    lastBackupNever: string;
    restorePreferencesLabel: string;
    restorePreferencesDescription: string;
    dangerZoneShortcutTitle: string;
    dangerZoneShortcutDescription: string;
    dangerZoneShortcutAction: string;
    exportTitle: string;
    exportSubtitle: string;
    exportZipWithEbooksTitle: string;
    exportZipWithEbooksDescription: string;
    exportZipWithEbooksEmptyDescription: string;
    exportZipWithEbooksAction: string;
    exportZipWithoutEbooksTitle: string;
    exportZipWithoutEbooksDescription: string;
    exportZipWithoutEbooksAction: string;
    exportMoreOptionsShow: string;
    exportMoreOptionsHide: string;
    exportMoreOptionsHint: string;
    exportJsonTitle: string;
    exportJsonDescription: string;
    exportJsonAction: string;
    exportLightJsonTitle: string;
    exportLightJsonDescription: string;
    exportLightJsonAction: string;
    exportCsvTitle: string;
    exportCsvDescription: string;
    exportCsvAction: string;
    exportGoodreadsCsvTitle: string;
    exportGoodreadsCsvDescription: string;
    exportGoodreadsCsvAction: string;
    exportZipTitle: string;
    exportZipDescription: string;
    exportZipAction: string;
    exportSuccessJson: string;
    exportSuccessLightJson: string;
    exportSuccessCsv: string;
    exportSuccessGoodreadsCsv: string;
    exportSuccessZip: string;
    exportErrorGeneric: string;
    importTitle: string;
    importDescription: string;
    importDropzoneLabel: string;
    importDropzoneActiveLabel: string;
    importDropzoneDragHint: string;
    importFileHint: string;
    importSelectFileAction: string;
    importSelectedFileLabel: string;
    previewTitle: string;
    previewValidBooks: string;
    previewNewBooks: string;
    previewDuplicateBooks: string;
    previewInvalidBooks: string;
    previewValidLogs: string;
    previewValidSeriesMetadata: string;
    previewRehydratedCovers: string;
    previewGoalsIncluded: string;
    previewPreferencesIncluded: string;
    previewYes: string;
    previewNo: string;
    conflictModeLabel: string;
    modeMergeLabel: string;
    modeMergeDescription: string;
    modeOverwriteLabel: string;
    modeOverwriteDescription: string;
    modeOverwriteWarning: string;
    autoEnrichAfterImportLabel: string;
    autoEnrichAfterImportDescription: string;
    confirmImportAction: string;
    cancelImportAction: string;
    importSuccessMessage: string;
    confirmOverwriteTitle: string;
    confirmOverwriteMessage: string;
    confirmOverwriteAction: string;
    confirmOverwritePreviewTitle: string;
    confirmOverwritePreviewSubtitle: string;
    importErrorInvalidFile: string;
    importErrorNoValidRecords: string;
    importErrorExecution: string;
    encryptionToggleLabel: string;
    encryptionToggleDescription: string;
    encryptionPasswordLabel: string;
    encryptionPasswordPlaceholder: string;
    encryptionConfirmPasswordLabel: string;
    encryptionConfirmPasswordPlaceholder: string;
    encryptionShowPasswordLabel: string;
    encryptionHidePasswordLabel: string;
    encryptionStrengthLabel: string;
    encryptionStrengthWeak: string;
    encryptionStrengthFair: string;
    encryptionStrengthGood: string;
    encryptionStrengthStrong: string;
    passphraseHints: {
      minLength: string;
      addLength: string;
      addUppercase: string;
      addLowercase: string;
      addDigits: string;
      addSymbols: string;
      avoidRepetition: string;
    };
    zipIntegrityVerifiedLabel: string;
    zipIntegrityLegacyLabel: string;
    zipIntegrityCorruptedTitle: string;
    zipIntegrityCorruptedDescription: string;
    zipIntegrityBlockedHint: string;
    encryptionMinLengthHint: string;
    encryptionMismatchError: string;
    encryptionUnrecoverableWarning: string;
    encryptionUnavailableError: string;
    exportSuccessEncryptedJson: string;
    exportSuccessEncryptedZip: string;
    decryptCardTitle: string;
    decryptCardDescription: string;
    decryptPasswordLabel: string;
    decryptAction: string;
    decryptingAction: string;
    decryptErrorInvalidPassword: string;
    decryptErrorUnsupportedFormat: string;
    includeEbooksInZipLabel: string;
    includeEbooksInZipEmptyHint: string;
    includeAudiobooksInZipLabel: string;
    includeAudiobooksInZipDescription: string;
    includeAudiobooksInZipEmptyHint: string;
    exportEbookLibraryTitle: string;
    exportEbookLibraryDescription: string;
    exportEbookLibraryPreview: string;
    exportEbookLibraryAction: string;
    exportEbookLibraryEmptyHint: string;
    exportSuccessEbookLibrary: string;
    previewEbooksIncluded: string;
    previewAudiobooksIncluded: string;
    previewAudiobookMetadataIncluded: string;
    previewDetectedSourceLabel: string;
    presetSourceGoodreads: string;
    presetSourceStorygraph: string;
    presetSourceCalibre: string;
    presetSourceBookstackCsv: string;
    presetSourceBookShare: string;
    presetSourceSagaShare: string;
    unknownAuthorFallback: string;
    untitledBookFallback: string;
    externalMigrationTitle: string;
    externalMigrationSubtitle: string;
    externalImportGoodreadsDescription: string;
    externalImportGoodreadsAction: string;
    externalImportStorygraphDescription: string;
    externalImportStorygraphAction: string;
    externalImportCalibreDescription: string;
    externalImportCalibreAction: string;
    externalTrademarkDisclaimer: string;
  };
}

export const ES_SETTINGS_PORTABILITY: SettingsPortabilityI18n = {
  portability: {
    sectionTitle: 'Portabilidad y copias de seguridad',
    sectionDescription:
      'Exporta o restaura tu biblioteca completa en JSON o la tabla de libros en CSV.',
    includePreferencesLabel: 'Incluir preferencias de la app en copias',
    includePreferencesDescription:
      'Guarda tema, acento, dock, vista, privacidad y escáner dentro de las copias JSON y ZIP.',
    lastBackupLabel: 'Última copia',
    lastBackupNever: 'Sin copias registradas',
    restorePreferencesLabel: 'Restaurar preferencias guardadas',
    restorePreferencesDescription:
      'Aplica el idioma, tema, diseño y ajustes de privacidad incluidos en este respaldo.',
    dangerZoneShortcutTitle:
      '¿Necesitas borrar sesiones, restablecer ajustes o vaciar tu biblioteca?',
    dangerZoneShortcutDescription:
      'Accede directamente a la Zona de peligro en Avanzado y sistema.',
    dangerZoneShortcutAction: 'Ir a Zona de peligro',
    exportTitle: 'Exportar datos',
    exportSubtitle: 'Copias completas en .ZIP con o sin tus eBooks adjuntos.',
    exportZipWithEbooksTitle: 'ZIP completo con eBooks',
    exportZipWithEbooksDescription: 'Biblioteca, portadas, sesiones y tus {count} eBooks ({size}).',
    exportZipWithEbooksEmptyDescription:
      'Adjunta un eBook a cualquier libro para incluir archivos EPUB/PDF.',
    exportZipWithEbooksAction: 'Exportar ZIP con eBooks',
    exportZipWithoutEbooksTitle: 'ZIP portátil sin eBooks',
    exportZipWithoutEbooksDescription:
      'Respaldo rápido con libros, portadas, sesiones, sagas, metas y ajustes.',
    exportZipWithoutEbooksAction: 'Exportar ZIP sin eBooks',
    exportMoreOptionsShow: 'Más formatos de exportación',
    exportMoreOptionsHide: 'Ocultar otros formatos',
    exportMoreOptionsHint: 'JSON, CSV, eBooks',
    exportJsonTitle: 'Copia completa (.json)',
    exportJsonDescription:
      'Incluye libros, portadas en Base64, sesiones de lectura, metas anuales y preferencias.',
    exportJsonAction: 'Descargar JSON completo',
    exportLightJsonTitle: 'JSON ligero (solo texto)',
    exportLightJsonDescription:
      'Respaldo compacto sin imágenes Base64, ideal para IA, edición rápida o control de versiones.',
    exportLightJsonAction: 'Descargar JSON ligero',
    exportCsvTitle: 'Catálogo completo (.csv)',
    exportCsvDescription:
      'Formato compatible con Excel y Google Sheets con editorial, año y género en UTF-8.',
    exportCsvAction: 'Descargar CSV',
    exportGoodreadsCsvTitle: 'Exportar para Goodreads (.csv)',
    exportGoodreadsCsvDescription:
      'Genera una tabla compatible con la importación oficial de Goodreads (estanterías, valoración 1-5 e ISBN).',
    exportGoodreadsCsvAction: 'Exportar CSV Goodreads',
    exportZipTitle: 'Paquete portátil (.zip)',
    exportZipDescription:
      'Archivo 100% offline con backup.json, catalog.csv y carpeta /covers con portadas separadas.',
    exportZipAction: 'Descargar ZIP portátil',
    exportSuccessJson: 'Copia de seguridad JSON descargada correctamente.',
    exportSuccessLightJson: 'Copia JSON ligera descargada correctamente.',
    exportSuccessCsv: 'Catálogo CSV exportado correctamente.',
    exportSuccessGoodreadsCsv: 'Catálogo compatible con Goodreads exportado correctamente.',
    exportSuccessZip: 'Paquete portátil .ZIP exportado correctamente.',
    exportErrorGeneric: 'No se pudo generar la copia de seguridad.',
    importTitle: 'Importar datos',
    importDescription:
      'Selecciona un archivo .json, .csv o .zip para previsualizar y validar los registros antes de aplicar cambios.',
    importDropzoneLabel: 'Selecciona o arrastra un respaldo (.zip, .json, .csv)',
    importDropzoneActiveLabel: 'Suelta el archivo aquí para analizarlo',
    importDropzoneDragHint: 'Arrastra y suelta aquí tu archivo o pulsa para seleccionarlo.',
    importFileHint: 'Tus datos actuales no se modificarán hasta confirmar la importación.',
    importSelectFileAction: 'Elegir archivo',
    importSelectedFileLabel: 'Archivo seleccionado',
    previewTitle: 'Resumen de validación',
    previewValidBooks: 'Libros válidos',
    previewNewBooks: 'Nuevos',
    previewDuplicateBooks: 'Existentes / actualizables',
    previewInvalidBooks: 'Libros descartados',
    previewValidLogs: 'Sesiones válidas',
    previewValidSeriesMetadata: 'Sagas personalizadas',
    previewRehydratedCovers: 'Portadas incluidas',
    previewGoalsIncluded: 'Metas anuales incluidas',
    previewPreferencesIncluded: 'Preferencias incluidas',
    previewYes: 'Sí',
    previewNo: 'No',
    conflictModeLabel: 'Modo de importación',
    modeMergeLabel: 'Combinar (recomendado)',
    modeMergeDescription:
      'Actualiza los registros coincidentes e incorpora los nuevos conservando el resto de tu biblioteca.',
    modeOverwriteLabel: 'Reemplazar todo',
    modeOverwriteDescription:
      'Sustituye por completo tu biblioteca y sesiones actuales por el contenido del archivo.',
    modeOverwriteWarning:
      'Atención: esta acción sobrescribirá todos tus libros y sesiones actuales.',
    autoEnrichAfterImportLabel: 'Enriquecer metadatos y portadas automáticamente tras importar',
    autoEnrichAfterImportDescription:
      'Completa páginas, año, editorial, ISBN y portadas faltantes consultando los 5 catálogos públicos.',
    confirmImportAction: 'Confirmar importación',
    cancelImportAction: 'Cancelar',
    importSuccessMessage: 'Importación completada correctamente.',
    confirmOverwriteTitle: 'Sobrescribir biblioteca actual',
    confirmOverwriteMessage:
      'El modo sobrescribir reemplazará toda tu biblioteca local actual con la copia de seguridad. Esta acción no se puede deshacer.',
    confirmOverwriteAction: 'Sobrescribir biblioteca',
    confirmOverwritePreviewTitle: 'Biblioteca local actual',
    confirmOverwritePreviewSubtitle: '{books} libros · {logs} sesiones',
    importErrorInvalidFile: 'El archivo seleccionado no tiene un formato JSON o CSV válido.',
    importErrorNoValidRecords: 'No se encontraron registros válidos para importar.',
    importErrorExecution: 'No se pudo completar la importación. Se restauró el estado previo.',
    encryptionToggleLabel: 'Proteger copia con contraseña (AES-256)',
    encryptionToggleDescription:
      'Cifra las exportaciones .JSON y .ZIP localmente con PBKDF2 + AES-GCM-256 antes de descargarlas.',
    encryptionPasswordLabel: 'Contraseña de cifrado',
    encryptionPasswordPlaceholder: 'Mínimo 8 caracteres',
    encryptionConfirmPasswordLabel: 'Confirmar contraseña',
    encryptionConfirmPasswordPlaceholder: 'Repite la contraseña',
    encryptionShowPasswordLabel: 'Mostrar contraseña',
    encryptionHidePasswordLabel: 'Ocultar contraseña',
    encryptionStrengthLabel: 'Seguridad',
    encryptionStrengthWeak: 'Débil',
    encryptionStrengthFair: 'Media',
    encryptionStrengthGood: 'Buena',
    encryptionStrengthStrong: 'Fuerte',
    passphraseHints: {
      minLength: 'Al menos 8 caracteres',
      addLength: 'Usa 12+ caracteres para mayor seguridad',
      addUppercase: 'Añade mayúsculas',
      addLowercase: 'Añade minúsculas',
      addDigits: 'Añade números',
      addSymbols: 'Añade símbolos',
      avoidRepetition: 'Evita caracteres repetidos',
    },
    zipIntegrityVerifiedLabel: 'Integridad SHA-256 verificada',
    zipIntegrityLegacyLabel: 'Archivo .ZIP clásico (sin manifiesto SHA-256)',
    zipIntegrityCorruptedTitle: 'Archivo .ZIP alterado o dañado',
    zipIntegrityCorruptedDescription:
      'La verificación SHA-256 falló en los siguientes archivos: {paths}',
    zipIntegrityBlockedHint:
      'La importación se ha bloqueado para evitar sobrescribir tu biblioteca con datos dañados.',
    encryptionMinLengthHint: 'Introduce al menos 8 caracteres para cifrar la copia.',
    encryptionMismatchError: 'Las contraseñas no coinciden.',
    encryptionUnrecoverableWarning:
      '100% Local-First: Pawlum no guarda esta contraseña. Si la olvidas, la copia no podrá recuperarse.',
    encryptionUnavailableError: 'Web Crypto API no está disponible en este navegador o contexto.',
    exportSuccessEncryptedJson: 'Copia JSON cifrada (.enc.json) exportada correctamente.',
    exportSuccessEncryptedZip: 'Paquete .ZIP cifrado (.enc.json) exportado correctamente.',
    decryptCardTitle: 'Esta copia de seguridad está cifrada',
    decryptCardDescription:
      'Introduce tu contraseña para descifrar "{file}" localmente antes de previsualizar los registros.',
    decryptPasswordLabel: 'Contraseña de la copia',
    decryptAction: 'Desbloquear y previsualizar',
    decryptingAction: 'Descifrando...',
    decryptErrorInvalidPassword:
      'Contraseña incorrecta o archivo cifrado alterado. Inténtalo de nuevo.',
    decryptErrorUnsupportedFormat:
      'El archivo cifrado tiene un formato no compatible o parámetros inválidos.',
    includeEbooksInZipLabel: 'Incluir archivos eBook adjuntos ({count} archivos · {size})',
    includeEbooksInZipEmptyHint: 'No hay archivos eBook adjuntos todavía.',
    includeAudiobooksInZipLabel: 'Incluir archivos de audio en backups .ZIP ({count} · {size})',
    includeAudiobooksInZipDescription:
      'Desactivado por defecto para evitar archivos de varios GB. Los capítulos, posición y marcadores se incluyen siempre.',
    includeAudiobooksInZipEmptyHint: 'No hay audiolibros adjuntos todavía.',
    exportEbookLibraryTitle: 'Biblioteca de eBooks (.zip por Autor y Saga)',
    exportEbookLibraryDescription:
      'Exporta únicamente tus archivos eBook adjuntos organizados desde la raíz en carpetas limpias.',
    exportEbookLibraryPreview: 'Autor/Saga/01 - Título.epub · Autor/Título.epub',
    exportEbookLibraryAction: 'Exportar biblioteca eBooks (.ZIP)',
    exportEbookLibraryEmptyHint:
      'Adjunta al menos un archivo eBook para habilitar esta exportación.',
    exportSuccessEbookLibrary: 'Biblioteca de eBooks exportada correctamente en formato .ZIP.',
    previewEbooksIncluded: 'eBooks incluidos',
    previewAudiobooksIncluded: 'Pistas de audio incluidas',
    previewAudiobookMetadataIncluded: 'Metadatos de audiolibro',
    previewDetectedSourceLabel: 'Origen detectado',
    presetSourceGoodreads: 'Goodreads CSV',
    presetSourceStorygraph: 'The StoryGraph CSV',
    presetSourceCalibre: 'Calibre CSV',
    presetSourceBookstackCsv: 'BookStack CSV',
    presetSourceBookShare: 'Ficha de libro Pawlum (.json)',
    presetSourceSagaShare: 'Ficha de saga Pawlum (.json)',
    unknownAuthorFallback: 'Sin autor',
    untitledBookFallback: 'Sin título',
    externalMigrationTitle: 'Plataformas externas y migración',
    externalMigrationSubtitle:
      'Migra tu biblioteca desde otras plataformas o exporta tu catálogo en CSV universal.',
    externalImportGoodreadsDescription:
      'Importa valoraciones, estanterías, fechas e ISBNs o exporta tu catálogo en CSV universal compatible con Goodreads.',
    externalImportGoodreadsAction: 'Importar CSV de Goodreads',
    externalImportStorygraphDescription:
      'Importa estados, medias estrellas, etiquetas, estados de ánimo e ISBNs.',
    externalImportStorygraphAction: 'Importar CSV de StoryGraph',
    externalImportCalibreDescription:
      'Importa sagas con índice, editoriales, etiquetas, valoraciones e ISBNs.',
    externalImportCalibreAction: 'Importar CSV de Calibre',
    externalTrademarkDisclaimer:
      'Goodreads, The StoryGraph y Calibre son marcas registradas de sus respectivos propietarios. Pawlum es un proyecto independiente de código abierto sin afiliación ni respaldo oficial.',
  },
};
