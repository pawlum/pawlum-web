export interface SettingsMaintenanceI18n {
  coverEnrichment: {
    sectionTitle: string;
    sectionDescription: string;
    withIsbn: string;
    withoutIsbn: string;
    allCoversComplete: string;
    missingPagesLabel: string;
    missingYearLabel: string;
    missingPublisherLabel: string;
    startIntegralEnrichmentAction: string;
    fieldsUpdatedCountLabel: string;
    postImportBannerTitle: string;
    postImportBannerDescription: string;
    postImportBannerAction: string;
    progressRunning: string;
    progressPaused: string;
    progressCompleted: string;
    progressCancelled: string;
    pauseAction: string;
    resumeAction: string;
    cancelAction: string;
    visualAssistantTitle: string;
    visualAssistantDescription: string;
    visualAssistantStartAction: string;
    visualAssistantStepCounter: string;
    visualAssistantSelectAction: string;
    visualAssistantSkipAction: string;
    visualAssistantCloseAction: string;
    visualAssistantNoSuggestions: string;
    visualAssistantApplyError: string;
    visualAssistantNotFoundTitle: string;
    visualAssistantNotFoundDescription: string;
    strictSearchTitle: string;
    strictSearchWarning: string;
    strictSearchConfirmAction: string;
    reportTitle: string;
    reportDownloadedCount: string;
    reportSkippedCount: string;
    reportUpdatedHeading: string;
    reportSkippedHeading: string;
    openBookAction: string;
    openBookAriaLabel: string;
    updatedFieldCover: string;
    updatedFieldPages: string;
    updatedFieldYear: string;
    updatedFieldPublisher: string;
    updatedFieldIsbn: string;
    updatedFieldSeries: string;
    updatedFieldSynopsis: string;
    updatedFieldGenre: string;
    reasonMissingIsbn: string;
    reasonNoMetadata: string;
    reasonNoCover: string;
    reasonMismatch: string;
    reasonInvalidImage: string;
    reasonNetworkError: string;
    offlineBlockedBanner: string;
    offlineBlockedLink: string;
    auditTitle: string;
    auditDescription: string;
    auditFieldAction: string;
    missingCoverLabel: string;
    missingIsbnLabel: string;
    missingSynopsisLabel: string;
    missingGenreLabel: string;
    legacyNotesBannerTitle: string;
    legacyNotesBannerDescription: string;
    legacyNotesOpenAction: string;
    legacyNotesModalTitle: string;
    legacyNotesModalDescription: string;
    legacyNotesCloseAria: string;
    legacyNotesModeLabel: string;
    legacyNotesModeCopyTitle: string;
    legacyNotesModeCopyDesc: string;
    legacyNotesModeMoveTitle: string;
    legacyNotesModeMoveDesc: string;
    legacyNotesSelectAll: string;
    legacyNotesClearAll: string;
    legacyNotesSelectedCount: string;
    legacyNotesApplyAction: string;
    legacyNotesCancelAction: string;
    legacyNotesSuccessToast: string;
    autoSyncTitle: string;
    autoSyncDescription: string;
    autoSyncLabel: string;
    autoSyncOptions: {
      off: string;
      daily: string;
      weekly: string;
      monthly: string;
    };
    autoSyncLastRunLabel: string;
    autoSyncNeverRun: string;
  };
  dataHealth: {
    sectionTitle: string;
    sectionDescription: string;
    scoreLabel: string;
    healthyBadge: string;
    healthyTitle: string;
    healthyDescription: string;
    fixAllAction: string;
    fixSingleAction: string;
    resolveDuplicateAction: string;
    fixedSingleMessage: string;
    fixedAllMessage: string;
    reclaimedBytesMessage: string;
    confirmFixAllTitle: string;
    confirmFixAllMessage: string;
    confirmFixAllAction: string;
    confirmDuplicateTitle: string;
    confirmDuplicateMessage: string;
    confirmDuplicateAction: string;
    cancelAction: string;
    categories: {
      'temporal-anomaly': string;
      'progress-mismatch': string;
      'duplicate-book': string;
      'fragmented-saga': string;
      'orphan-asset': string;
    };
    severities: {
      high: string;
      medium: string;
      low: string;
    };
    issues: {
      pubYearAnomalyTitle: string;
      pubYearAnomalyDescription: string;
      startDateAnomalyTitle: string;
      startDateAnomalyDescription: string;
      endDateAnomalyTitle: string;
      endDateAnomalyDescription: string;
      invertedDatesTitle: string;
      invertedDatesDescription: string;
      logDateAnomalyTitle: string;
      logDateAnomalyDescription: string;
      completedPagesMismatchTitle: string;
      completedPagesMismatchDescription: string;
      completedPlaceholderPagesTitle: string;
      completedPlaceholderPagesDescription: string;
      pendingWithProgressTitle: string;
      pendingWithProgressDescription: string;
      duplicateBookTitle: string;
      duplicateBookDescription: string;
      fragmentedSagaNameTitle: string;
      fragmentedSagaNameDescription: string;
      missingSagaVolumeTitle: string;
      missingSagaVolumeDescription: string;
      orphanAssetsTitle: string;
      orphanAssetsDescription: string;
      orphanAssetsSuggestedAction: string;
      orphanAnnotationsTitle: string;
      orphanAnnotationsDescription: string;
      orphanAnnotationsSuggestedAction: string;
      manualFixHint: string;
    };
  };
}

export const ES_SETTINGS_MAINTENANCE: SettingsMaintenanceI18n = {
  coverEnrichment: {
    sectionTitle: 'Enriquecimiento de portadas',
    sectionDescription:
      'Busca y descarga portadas faltantes de forma privada por ISBN exacto o mediante el asistente visual.',
    withIsbn: 'Con ISBN válido',
    withoutIsbn: 'Sin ISBN',
    allCoversComplete: 'Todos los libros de tu biblioteca ya tienen portada.',
    missingPagesLabel: 'Sin páginas',
    missingYearLabel: 'Sin año',
    missingPublisherLabel: 'Sin editorial',
    startIntegralEnrichmentAction: 'Enriquecer metadatos y portadas',
    fieldsUpdatedCountLabel: 'Campos completados',
    postImportBannerTitle: 'Libros importados sin portada',
    postImportBannerDescription:
      'Detectamos libros sin imagen de portada tras la importación. Puedes enriquecerlos automáticamente ahora.',
    postImportBannerAction: 'Buscar portadas ahora',
    progressRunning: 'Buscando portadas...',
    progressPaused: 'Búsqueda en pausa',
    progressCompleted: 'Enriquecimiento completado',
    progressCancelled: 'Búsqueda cancelada',
    pauseAction: 'Pausar',
    resumeAction: 'Reanudar',
    cancelAction: 'Cancelar',
    visualAssistantTitle: 'Asistente visual paso a paso',
    visualAssistantDescription:
      'Revisa solo los libros con varias portadas candidatas y elige la edición correcta con un clic. Los libros sin portada se resumen al final.',
    visualAssistantStartAction: 'Revisar uno a uno',
    visualAssistantStepCounter: 'Libro',
    visualAssistantSelectAction: 'Usar portada',
    visualAssistantSkipAction: 'Saltar',
    visualAssistantCloseAction: 'Cerrar asistente',
    visualAssistantNoSuggestions:
      'No se encontraron portadas candidatas para este libro. Puedes saltarlo para conservar su portada tipográfica.',
    visualAssistantApplyError:
      'No se pudo aplicar esta portada. Prueba con otra edición o súbela manualmente.',
    visualAssistantNotFoundTitle: 'Libros sin portada encontrada',
    visualAssistantNotFoundDescription:
      'No se encontraron portadas disponibles para estos libros. Conservarán su portada tipográfica hasta que añadas una manualmente.',
    strictSearchTitle: 'Búsqueda automática estricta por título y autor',
    strictSearchWarning:
      'Atención: las búsquedas sin ISBN pueden coincidir ocasionalmente con otra edición del mismo libro.',
    strictSearchConfirmAction: 'Confirmar y buscar por título y autor',
    reportTitle: 'Informe de verificación y libros omitidos',
    reportDownloadedCount: 'Portadas descargadas',
    reportSkippedCount: 'Libros omitidos',
    reportUpdatedHeading: 'Libros actualizados',
    reportSkippedHeading: 'Libros omitidos',
    openBookAction: 'Ver libro',
    openBookAriaLabel: 'Abrir detalle del libro',
    updatedFieldCover: 'Portada',
    updatedFieldPages: 'Páginas',
    updatedFieldYear: 'Año',
    updatedFieldPublisher: 'Editorial',
    updatedFieldIsbn: 'ISBN',
    updatedFieldSeries: 'Saga',
    updatedFieldSynopsis: 'Sinopsis',
    updatedFieldGenre: 'Género',
    reasonMissingIsbn: 'Sin ISBN válido',
    reasonNoMetadata: 'Sin resultados en proveedores',
    reasonNoCover: 'Sin portada disponible',
    reasonMismatch: 'Sin coincidencia estricta de título/autor',
    reasonInvalidImage: 'Imagen descartada (marcador o tamaño insuficiente)',
    reasonNetworkError: 'Error de red o tiempo agotado',
    offlineBlockedBanner:
      'El Modo Offline 100% está activo: el enriquecimiento automático de portadas y metadatos está deshabilitado.',
    offlineBlockedLink: 'Configurar en Privacidad',
    auditTitle: 'Auditoría de campos faltantes',
    auditDescription:
      'Pulsa cualquier campo para enriquecer solo los libros que lo necesitan o ejecuta un barrido completo.',
    auditFieldAction: 'Enriquecer {count} libros sin {field}',
    missingCoverLabel: 'Sin portada',
    missingIsbnLabel: 'Sin ISBN',
    missingSynopsisLabel: 'Sin sinopsis',
    missingGenreLabel: 'Sin género',
    legacyNotesBannerTitle: 'Notas antiguas detectadas sin sinopsis',
    legacyNotesBannerDescription:
      '{count} libros tienen texto en Notas pero su Sinopsis está vacía. Puedes copiarlo o moverlo en un solo paso.',
    legacyNotesOpenAction: 'Revisar y migrar ({count})',
    legacyNotesModalTitle: 'Migrar notas antiguas a sinopsis',
    legacyNotesModalDescription:
      'Selecciona los libros que quieres actualizar y elige si prefieres conservar o limpiar el campo Notas.',
    legacyNotesCloseAria: 'Cerrar asistente de migración',
    legacyNotesModeLabel: 'Modo de migración',
    legacyNotesModeCopyTitle: 'Copiar a sinopsis (conservar notas)',
    legacyNotesModeCopyDesc:
      'Opción más segura: rellena la sinopsis y mantiene intactas tus notas.',
    legacyNotesModeMoveTitle: 'Mover a sinopsis (limpiar notas)',
    legacyNotesModeMoveDesc: 'Traslada el texto a sinopsis y vacía el campo de notas.',
    legacyNotesSelectAll: 'Seleccionar todos',
    legacyNotesClearAll: 'Deseleccionar todos',
    legacyNotesSelectedCount: '{selected} de {total} seleccionados',
    legacyNotesApplyAction: 'Aplicar a {count} libros',
    legacyNotesCancelAction: 'Cancelar',
    legacyNotesSuccessToast: 'Sinopsis actualizada en {count} libros.',
    autoSyncTitle: 'Sincronización automática en segundo plano',
    autoSyncDescription:
      'Completa metadatos y portadas faltantes de forma discreta durante ratos inactivos del navegador (máximo 10 libros por ciclo). Nunca se ejecuta en Modo Offline.',
    autoSyncLabel: 'Frecuencia de sincronización automática',
    autoSyncOptions: {
      off: 'Desactivada (manual)',
      daily: 'Diaria',
      weekly: 'Semanal',
      monthly: 'Mensual',
    },
    autoSyncLastRunLabel: 'Última ejecución automática:',
    autoSyncNeverRun: 'Aún no se ha ejecutado',
  },
  dataHealth: {
    sectionTitle: 'Auditor de salud de datos',
    sectionDescription:
      'Detecta automáticamente años anómalos (como 2925), fechas invertidas, páginas inconsistentes, duplicados y sagas fragmentadas.',
    scoreLabel: 'Salud de la biblioteca',
    healthyBadge: '100% Saludable',
    healthyTitle: 'Tu biblioteca está limpia y consistente',
    healthyDescription:
      'No se detectaron anomalías temporales, errores de progreso, libros duplicados ni sagas fragmentadas.',
    fixAllAction: 'Corregir todas automáticamente ({count})',
    fixSingleAction: 'Corregir',
    resolveDuplicateAction: 'Conservar mejor registro',
    fixedSingleMessage: 'Incidencia corregida correctamente.',
    fixedAllMessage: 'Se corrigieron {count} incidencias automáticamente.',
    reclaimedBytesMessage: 'Limpieza completada: {size} liberados.',
    confirmFixAllTitle: '¿Aplicar {count} correcciones automáticas?',
    confirmFixAllMessage:
      'Se corregirán las anomalías temporales, inconsistencias de progreso y nombres de sagas detectados sin eliminar ningún libro.',
    confirmFixAllAction: 'Aplicar correcciones',
    confirmDuplicateTitle: '¿Eliminar libro duplicado?',
    confirmDuplicateMessage:
      'Se conservará el registro más completo («{keeper}») y se eliminarán {count} duplicados redundantes.',
    confirmDuplicateAction: 'Conservar y limpiar duplicados',
    cancelAction: 'Cancelar',
    categories: {
      'temporal-anomaly': 'Anomalías temporales',
      'progress-mismatch': 'Progreso y páginas',
      'duplicate-book': 'Libros duplicados',
      'fragmented-saga': 'Sagas fragmentadas',
      'orphan-asset': 'Activos huérfanos',
    },
    severities: {
      high: 'Alta',
      medium: 'Media',
      low: 'Baja',
    },
    issues: {
      pubYearAnomalyTitle: 'Año de publicación anómalo: {title}',
      pubYearAnomalyDescription: 'El año de publicación ({year}) está fuera del rango válido.',
      startDateAnomalyTitle: 'Fecha de inicio anómala: {title}',
      startDateAnomalyDescription: 'La fecha de inicio ({date}) contiene un año fuera de rango.',
      endDateAnomalyTitle: 'Fecha de fin anómala: {title}',
      endDateAnomalyDescription:
        'La fecha de finalización ({date}) contiene un año fuera de rango.',
      invertedDatesTitle: 'Fechas de lectura invertidas: {title}',
      invertedDatesDescription:
        'La fecha de finalización ({endDate}) es anterior a la de inicio ({startDate}).',
      logDateAnomalyTitle: 'Sesión de lectura con año anómalo: {title}',
      logDateAnomalyDescription:
        'Una sesión registrada el {date} tiene un año fuera del rango permitido.',
      completedPagesMismatchTitle: 'Libro completado con páginas pendientes: {title}',
      completedPagesMismatchDescription:
        'Marcado como completado con {currentPage} de {totalPages} páginas.',
      completedPlaceholderPagesTitle: 'Libro completado sin total de páginas real: {title}',
      completedPlaceholderPagesDescription:
        'Tiene {totalPages} página(s) registradas. Edita el libro para indicar su extensión real.',
      pendingWithProgressTitle: 'Libro pendiente con progreso iniciado: {title}',
      pendingWithProgressDescription:
        'Está en estado pendiente pero registra {currentPage} páginas leídas.',
      duplicateBookTitle: 'Posible libro duplicado: {title}',
      duplicateBookDescription:
        'Se encontraron {count} registros coincidentes ({reason}). Se conservará el más completo.',
      fragmentedSagaNameTitle: 'Nombre de saga inconsistente: {saga}',
      fragmentedSagaNameDescription:
        '{count} libros usan variantes distintas de escritura para esta saga.',
      missingSagaVolumeTitle: 'Volúmenes sin número en saga: {saga}',
      missingSagaVolumeDescription:
        '{count} libro(s) de esta saga no tienen número de volumen asignado.',
      orphanAssetsTitle: '{count} activos binarios o de caché huérfanos',
      orphanAssetsDescription:
        'eBooks: {ebooks} · Metadatos eBook: {metadata} · Audiolibros: {audiobooks} · Portadas: {covers} · Caché de tintes: {tints} ({size} recuperables).',
      orphanAssetsSuggestedAction: 'Liberar {size}',
      orphanAnnotationsTitle: '{count} anotaciones o citas huérfanas',
      orphanAnnotationsDescription:
        'Existen {count} anotaciones/citas/marcadores vinculados a libros eliminados ({size} recuperables).',
      orphanAnnotationsSuggestedAction: 'Limpiar {count}',
      manualFixHint: 'Requiere revisión manual',
    },
  },
};
