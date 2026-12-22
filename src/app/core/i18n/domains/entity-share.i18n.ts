export interface EntityShareI18n {
  entityShare: {
    triggerAction: string;
    triggerBookAria: string;
    triggerSagaAria: string;
    modalTitleBook: string;
    modalTitleSaga: string;
    modalSubtitle: string;
    closeAria: string;
    tabCard: string;
    tabSummary: string;
    tabSnapshot: string;
    tabEbook: string;
    cardPreviewAlt: string;
    cardRendering: string;
    cardRenderError: string;
    cardOfflineNote: string;
    shareAction: string;
    copyImageAction: string;
    downloadPngAction: string;
    summaryTitle: string;
    summaryHint: string;
    includeSynopsisLabel: string;
    includeQuoteLabel: string;
    selectQuoteLabel: string;
    noQuotesAvailable: string;
    noSynopsisAvailable: string;
    copySummaryAction: string;
    synopsisPrefix: string;
    quotePrefix: string;
    averageRatingPrefix: string;
    pagesUnit: string;
    volumesUnit: string;
    snapshotTitle: string;
    snapshotDescription: string;
    snapshotPrivacyBadge: string;
    snapshotPrivacyNote: string;
    shareSnapshotAction: string;
    copyJsonAction: string;
    downloadSnapshotAction: string;
    ebookTitle: string;
    ebookLegalNoticeTitle: string;
    ebookLegalNoticeBody: string;
    shareEbookAction: string;
    downloadEbookAction: string;
    ebookMissingError: string;
    ebookDownloadFallbackNotice: string;
    feedbackShared: string;
    feedbackCopied: string;
    feedbackJsonCopied: string;
    feedbackDownloaded: string;
    feedbackShareFailed: string;
    feedbackCopyFailed: string;
    feedbackDownloadFailed: string;
  };
}

export const ES_ENTITY_SHARE: EntityShareI18n = {
  entityShare: {
    triggerAction: 'Compartir',
    triggerBookAria: 'Compartir libro',
    triggerSagaAria: 'Compartir saga',
    modalTitleBook: 'Compartir libro',
    modalTitleSaga: 'Compartir saga',
    modalSubtitle: 'Elige cómo compartir esta ficha sin exponer tus notas ni registros privados.',
    closeAria: 'Cerrar ventana de compartir',
    tabCard: 'Tarjeta visual',
    tabSummary: 'Resumen',
    tabSnapshot: 'Ficha .json',
    tabEbook: 'eBook',
    cardPreviewAlt: 'Vista previa de la tarjeta para compartir',
    cardRendering: 'Generando tarjeta visual…',
    cardRenderError: 'No se pudo generar la tarjeta visual en este navegador.',
    cardOfflineNote:
      'Modo sin conexión activo: las portadas remotas se sustituyen por una portada tipográfica.',
    shareAction: 'Compartir',
    copyImageAction: 'Copiar imagen',
    downloadPngAction: 'Descargar PNG',
    summaryTitle: 'Resumen sin spoilers',
    summaryHint: 'La sinopsis y las citas están desactivadas por defecto para evitar spoilers.',
    includeSynopsisLabel: 'Incluir sinopsis',
    includeQuoteLabel: 'Incluir cita',
    selectQuoteLabel: 'Cita seleccionada',
    noQuotesAvailable: 'Este libro aún no tiene citas guardadas.',
    noSynopsisAvailable: 'No hay sinopsis disponible.',
    copySummaryAction: 'Copiar resumen',
    synopsisPrefix: 'Sinopsis',
    quotePrefix: 'Cita',
    averageRatingPrefix: 'Media',
    pagesUnit: 'págs.',
    volumesUnit: 'vols.',
    snapshotTitle: 'Instantánea portable (.json)',
    snapshotDescription:
      'Exporta solo los metadatos bibliográficos para importarlos en otro Pawlum desde Ajustes → Datos.',
    snapshotPrivacyBadge: 'Privacidad protegida',
    snapshotPrivacyNote:
      'No incluye notas privadas, sesiones de lectura, préstamos, anotaciones ni progreso del lector.',
    shareSnapshotAction: 'Compartir .json',
    copyJsonAction: 'Copiar JSON',
    downloadSnapshotAction: 'Descargar .json',
    ebookTitle: 'Compartir archivo eBook local',
    ebookLegalNoticeTitle: 'Aviso legal de uso responsable',
    ebookLegalNoticeBody:
      'Comparte únicamente archivos libres de DRM, de dominio público o cuya redistribución personal esté autorizada por su licencia.',
    shareEbookAction: 'Compartir archivo',
    downloadEbookAction: 'Exportar copia',
    ebookMissingError: 'No se encontró el archivo eBook en el almacenamiento local.',
    ebookDownloadFallbackNotice:
      'Este navegador no permite compartir este archivo; se ha descargado una copia.',
    feedbackShared: 'Compartido correctamente.',
    feedbackCopied: 'Copiado al portapapeles.',
    feedbackJsonCopied: 'JSON copiado al portapapeles.',
    feedbackDownloaded: 'Archivo descargado.',
    feedbackShareFailed: 'No se pudo abrir el menú de compartir.',
    feedbackCopyFailed: 'No se pudo copiar al portapapeles.',
    feedbackDownloadFailed: 'No se pudo descargar el archivo.',
  },
};
