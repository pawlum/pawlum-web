export interface BooksDetailI18n {
  bookDetail: {
    closeModalAria: string;
    coverAltPrefix: string;
    progress: string;
    ebookSyncLabel: string;
    ebookSyncTooltip: string;
    logReading: string;
    logReadingButton: string;
    editBook: string;
    detailsHeading: string;
    synopsisHeading: string;
    notesHeading: string;
    readMoreSynopsis: string;
    readLessSynopsis: string;
    isbn: string;
    asin: string;
    publisher: string;
    year: string;
    language: string;
    translators: string;
    literaryCategory: string;
    literaryCategories: {
      fiction: string;
      'non-fiction': string;
    };
    ownershipStatus: string;
    ownershipStatuses: {
      owned: string;
      borrowed: string;
      wishlist: string;
      unowned: string;
    };
    purchase: string;
    purchaseDatePrefix: string;
    series: string;
    openSeriesAria: string;
    genres: string;
    filterByGenreAria: string;
    chapters: string;
    characters: string;
    readingDates: string;
    startPrefix: string;
    endPrefix: string;
    sessionsTitle: string;
    showMore: string;
    showLess: string;
    noSessions: string;
    pagesReadSuffix: string;
    minutesUnit: string;
    editSessionTitle: string;
    deleteSessionTitle: string;
    editAction: string;
    deleteAction: string;
    volumePrefix: string;
    discardReasonHeading: string;
    discardedBannerText: string;
    reconsiderToPendingAction: string;
    startRereadAction: string;
    startRereadAria: string;
    readCountSuffix: string;
    rereadStartedToast: string;
    pastReadsHeading: string;
    pastReadsCountSuffix: string;
    pastReadNumberPrefix: string;
    pastReadStartLabel: string;
    pastReadFinishLabel: string;
    pastReadRatingLabel: string;
    pastReadNotesLabel: string;
    pastReadNotesPlaceholder: string;
    pastReadSaveAction: string;
    pastReadCancelAction: string;
    pastReadEditAria: string;
    pastReadDeleteAria: string;
    pastReadDeleteConfirmTitle: string;
    pastReadDeleteConfirmMessage: string;
    pastReadFinishRequiredError: string;
    shelves: string;
    filterByShelfAria: string;
    lentBannerTitle: string;
    lentSincePrefix: string;
    markAsReturned: string;
    lendBookAction: string;
    lendFormTitle: string;
    borrowerLabel: string;
    borrowerPlaceholder: string;
    lentDateLabel: string;
    loanNotesLabel: string;
    loanNotesPlaceholder: string;
    saveLoanAction: string;
    cancelLoanAction: string;
    lentToast: string;
    returnedToast: string;
  };
  annotations: {
    sectionTitle: string;
    addAction: string;
    filterAll: string;
    filterQuotes: string;
    filterNotes: string;
    filterBookmarks: string;
    typeLabel: string;
    typeQuote: string;
    typeNote: string;
    typeBookmark: string;
    contentLabel: string;
    contentPlaceholder: string;
    commentaryLabel: string;
    commentaryPlaceholder: string;
    pageNumberLabel: string;
    pageNumberPlaceholder: string;
    chapterLabel: string;
    chapterPlaceholder: string;
    saveAction: string;
    updateAction: string;
    cancelAction: string;
    emptyAll: string;
    emptyFiltered: string;
    favoriteAddAria: string;
    favoriteRemoveAria: string;
    editAria: string;
    deleteAria: string;
    deleteConfirmTitle: string;
    deleteConfirmMessage: string;
    goToReaderAction: string;
    exportQuoteCardAction: string;
    pagePrefix: string;
    errorContentRequired: string;
    errorInvalidPage: string;
  };
  readingLog: {
    badge: string;
    editTitle: string;
    createTitle: string;
    closeAria: string;
    date: string;
    dateInvalidBoundsError: string;
    pagesRead: string;
    timeMinutes: string;
    notes: string;
  };
  ebookAttach: {
    badge: string;
    createTitle: string;
    attachTitle: string;
    replaceTitle: string;
    closeModalAria: string;
    dropzoneTitle: string;
    dropzoneSubtitle: string;
    dropzoneFormats: string;
    selectFileAction: string;
    extractingLabel: string;
    errorUnsupportedFormat: string;
    errorDrmProtected: string;
    errorExtractionFailed: string;
    attachedSectionTitle: string;
    formatLabel: string;
    noFileAttached: string;
    attachAction: string;
    replaceAction: string;
    convertAction: string;
    removeAction: string;
    importFromEbookAction: string;
    stagedEbookPrefix: string;
    clearStagedAria: string;
    confirmReplaceTitle: string;
    confirmReplaceMessage: string;
    confirmRemoveTitle: string;
    confirmRemoveMessage: string;
    diffSectionTitle: string;
    diffSubtitle: string;
    currentLabel: string;
    fromEbookLabel: string;
    emptyValue: string;
    physicalPreservedBadge: string;
    selectEmptyOnly: string;
    selectAll: string;
    attachFileOnly: string;
    fieldLabels: {
      coverUrl: string;
      title: string;
      author: string;
      totalPages: string;
      isbn: string;
      publisher: string;
      publicationYear: string;
      genres: string;
      series: string;
      synopsis: string;
    };
    pageStrategyTitle: string;
    pageStrategySubtitle: string;
    strategyEstimateLabel: string;
    strategyEstimateDesc: string;
    strategyManualLabel: string;
    strategyManualDesc: string;
    strategyManualPlaceholder: string;
    strategyLookupLabel: string;
    strategyLookupDesc: string;
    strategyLookupOfflineHint: string;
    confirmCreateAction: string;
    confirmAttachAction: string;
    confirmReplaceAction: string;
    catalogBadgeAria: string;
  };
  audiobookAttach: {
    badge: string;
    attachTitle: string;
    replaceTitle: string;
    closeModalAria: string;
    dropzoneTitle: string;
    dropzoneSubtitle: string;
    dropzoneFormats: string;
    selectFilesAction: string;
    extractingLabel: string;
    errorUnsupportedFormat: string;
    errorTooManyTracks: string;
    errorExtractionFailed: string;
    attachedSectionTitle: string;
    noFileAttached: string;
    attachAction: string;
    listenAction: string;
    replaceAction: string;
    removeAction: string;
    confirmReplaceTitle: string;
    confirmReplaceMessage: string;
    confirmRemoveTitle: string;
    confirmRemoveMessage: string;
    narratorLabel: string;
    narratorPlaceholder: string;
    tracksLabel: string;
    chaptersLabel: string;
    durationLabel: string;
    sizeLabel: string;
    moveUpAria: string;
    moveDownAria: string;
    removeTrackAria: string;
    quotaTitle: string;
    quotaAvailable: string;
    quotaWarning: string;
    quotaExceeded: string;
    mergeSectionTitle: string;
    mergeNotePhysical: string;
    fieldCover: string;
    fieldTitle: string;
    fieldAuthor: string;
    fieldYear: string;
    confirmAttachAction: string;
    confirmReplaceAction: string;
    catalogBadgeAria: string;
  };
  quoteCard: {
    title: string;
    subtitle: string;
    closeLabel: string;
    styleLabel: string;
    styles: {
      'editorial-light': string;
      'editorial-dark': string;
      'cover-tint': string;
      'warm-paper': string;
    };
    aspectRatioLabel: string;
    aspectRatios: {
      '1:1': string;
      '4:5': string;
      '9:16': string;
    };
    optionsLabel: string;
    showCoverLabel: string;
    showLocationLabel: string;
    showWatermarkLabel: string;
    downloadPng: string;
    copyImage: string;
    copiedFeedback: string;
    pagePrefix: string;
  };
  ratingPrompt: {
    badge: string;
    title: string;
    subtitle: string;
    coverAltPrefix: string;
    starsGroupAria: string;
    starAriaSingular: string;
    starAriaPlural: string;
    saveAction: string;
    remindLaterAction: string;
    dontAskAgainAction: string;
    savedToast: string;
    snoozedToast: string;
    dismissedToast: string;
    dueBannerMessage: string;
    dueBannerAction: string;
    closeAria: string;
  };
}

export const ES_BOOKS_DETAIL: BooksDetailI18n = {
  bookDetail: {
    closeModalAria: 'Cerrar modal',
    coverAltPrefix: 'Portada de',
    progress: 'Progreso',
    ebookSyncLabel: 'Sincronización eBook',
    ebookSyncTooltip:
      'Progreso del eBook proyectado proporcionalmente sobre las páginas físicas del libro',
    logReading: 'Registrar lectura',
    logReadingButton: '+ Registrar lectura',
    editBook: 'Editar libro',
    detailsHeading: 'Detalles del libro',
    synopsisHeading: 'Sinopsis',
    notesHeading: 'Notas personales',
    readMoreSynopsis: 'Leer más',
    readLessSynopsis: 'Leer menos',
    isbn: 'ISBN',
    asin: 'ASIN',
    publisher: 'Editorial',
    year: 'Año',
    language: 'Idioma',
    translators: 'Traductores',
    literaryCategory: 'Categoría',
    literaryCategories: {
      fiction: 'Ficción',
      'non-fiction': 'No ficción',
    },
    ownershipStatus: 'Propiedad',
    ownershipStatuses: {
      owned: 'Propio',
      borrowed: 'Prestado a mí',
      wishlist: 'Lista de deseos',
      unowned: 'No lo tengo',
    },
    purchase: 'Compra',
    purchaseDatePrefix: 'Comprado el',
    series: 'Saga / serie',
    openSeriesAria: 'Abrir saga',
    genres: 'Géneros y etiquetas',
    filterByGenreAria: 'Filtrar biblioteca por género',
    chapters: 'Capítulos',
    characters: 'Caracteres',
    readingDates: 'Fechas de lectura',
    startPrefix: 'Inicio:',
    endPrefix: 'Fin:',
    sessionsTitle: 'Sesiones de lectura',
    showMore: 'Ver más',
    showLess: 'Ver menos',
    noSessions: 'Sin sesiones registradas para este libro.',
    pagesReadSuffix: 'páginas leídas',
    minutesUnit: 'min',
    editSessionTitle: 'Editar sesión',
    deleteSessionTitle: 'Borrar sesión',
    editAction: 'Editar',
    deleteAction: 'Borrar',
    volumePrefix: 'Vol.',
    discardReasonHeading: 'Motivo de descarte',
    discardedBannerText: 'Este libro está descartado y oculto de tu biblioteca activa.',
    reconsiderToPendingAction: 'Reconsiderar y mover a Por leer',
    startRereadAction: 'Iniciar relectura',
    startRereadAria: 'Iniciar relectura archivando la lectura actual',
    readCountSuffix: 'lecturas',
    rereadStartedToast: 'Relectura iniciada. Lectura anterior guardada en el historial.',
    pastReadsHeading: 'Historial de lecturas',
    pastReadsCountSuffix: 'anteriores',
    pastReadNumberPrefix: 'Lectura #',
    pastReadStartLabel: 'Inicio',
    pastReadFinishLabel: 'Fin',
    pastReadRatingLabel: 'Valoración',
    pastReadNotesLabel: 'Notas de esta lectura',
    pastReadNotesPlaceholder: 'Impresiones o contexto de esta lectura...',
    pastReadSaveAction: 'Guardar cambios',
    pastReadCancelAction: 'Cancelar',
    pastReadEditAria: 'Editar lectura pasada',
    pastReadDeleteAria: 'Eliminar lectura pasada',
    pastReadDeleteConfirmTitle: '¿Eliminar lectura del historial?',
    pastReadDeleteConfirmMessage: 'Se eliminará esta lectura pasada de las estadísticas anuales.',
    pastReadFinishRequiredError: 'La fecha de finalización es obligatoria.',
    shelves: 'Estanterías',
    filterByShelfAria: 'Filtrar por estantería',
    lentBannerTitle: 'Prestado a',
    lentSincePrefix: 'desde',
    markAsReturned: 'Marcar como devuelto',
    lendBookAction: 'Prestar libro',
    lendFormTitle: 'Registrar préstamo físico',
    borrowerLabel: 'Prestado a',
    borrowerPlaceholder: 'Nombre de la persona...',
    lentDateLabel: 'Fecha de préstamo',
    loanNotesLabel: 'Notas (opcional)',
    loanNotesPlaceholder: 'Ej. Edición de tapa dura...',
    saveLoanAction: 'Guardar préstamo',
    cancelLoanAction: 'Cancelar',
    lentToast: 'Préstamo registrado.',
    returnedToast: 'Libro marcado como devuelto.',
  },
  annotations: {
    sectionTitle: 'Anotaciones y citas',
    addAction: '+ Añadir anotación',
    filterAll: 'Todas',
    filterQuotes: 'Citas',
    filterNotes: 'Notas',
    filterBookmarks: 'Marcadores',
    typeLabel: 'Tipo',
    typeQuote: 'Cita',
    typeNote: 'Nota',
    typeBookmark: 'Marcador',
    contentLabel: 'Contenido',
    contentPlaceholder: 'Escribe una cita textual, nota personal o referencia...',
    commentaryLabel: 'Comentario personal',
    commentaryPlaceholder: 'Reflexión o contexto opcional...',
    pageNumberLabel: 'Página',
    pageNumberPlaceholder: 'Ej. 142',
    chapterLabel: 'Capítulo',
    chapterPlaceholder: 'Ej. Cap. 7',
    saveAction: 'Guardar anotación',
    updateAction: 'Actualizar anotación',
    cancelAction: 'Cancelar',
    emptyAll: 'Aún no hay citas, notas ni marcadores para este libro.',
    emptyFiltered: 'No hay anotaciones en esta categoría.',
    favoriteAddAria: 'Marcar como favorita',
    favoriteRemoveAria: 'Quitar de favoritas',
    editAria: 'Editar anotación',
    deleteAria: 'Eliminar anotación',
    deleteConfirmTitle: '¿Eliminar anotación?',
    deleteConfirmMessage: 'Esta acción eliminará permanentemente la anotación seleccionada.',
    goToReaderAction: 'Ir al lector',
    exportQuoteCardAction: 'Tarjeta',
    pagePrefix: 'p.',
    errorContentRequired: 'El contenido no puede estar vacío.',
    errorInvalidPage: 'Introduce un número de página válido.',
  },
  readingLog: {
    badge: 'Sesión de lectura',
    editTitle: 'Editar sesión',
    createTitle: 'Registrar lectura',
    closeAria: 'Cerrar editor',
    date: 'Fecha',
    dateInvalidBoundsError: 'La fecha debe estar entre 1900 y {max}.',
    pagesRead: 'Páginas leídas',
    timeMinutes: 'Tiempo (min)',
    notes: 'Notas',
  },
  ebookAttach: {
    badge: 'Archivo eBook',
    createTitle: 'Importar libro desde eBook',
    attachTitle: 'Adjuntar eBook al libro',
    replaceTitle: 'Reemplazar archivo eBook',
    closeModalAria: 'Cerrar modal de eBook',
    dropzoneTitle: 'Arrastra tu archivo eBook aquí',
    dropzoneSubtitle: 'o pulsa para elegir un archivo desde tu dispositivo',
    dropzoneFormats:
      'Formatos compatibles: EPUB, MOBI, AZW3, KF8, AZW, FB2, CBZ, PDF, TXT, MD y HTML',
    selectFileAction: 'Seleccionar archivo',
    extractingLabel: 'Analizando metadatos del eBook...',
    errorUnsupportedFormat:
      'Formato no compatible. Usa un archivo EPUB, MOBI, AZW3, KF8, AZW, FB2, CBZ, PDF, TXT, MD o HTML.',
    errorDrmProtected:
      'Este archivo tiene protección DRM o contraseña y no puede leerse ni importarse en Pawlum.',
    errorExtractionFailed:
      'No se pudieron extraer los metadatos de este archivo. Comprueba que no esté dañado.',
    attachedSectionTitle: 'Archivo eBook vinculado',
    formatLabel: 'Formato',
    noFileAttached: 'No hay ningún archivo eBook vinculado a este libro.',
    attachAction: 'Adjuntar eBook',
    replaceAction: 'Reemplazar eBook',
    convertAction: 'Convertir formato',
    removeAction: 'Quitar archivo eBook',
    importFromEbookAction: 'Importar desde archivo eBook',
    stagedEbookPrefix: 'eBook listo para vincular:',
    clearStagedAria: 'Quitar eBook preparado',
    confirmReplaceTitle: '¿Reemplazar archivo eBook?',
    confirmReplaceMessage:
      'El archivo eBook anterior se sustituirá por el nuevo archivo que selecciones.',
    confirmRemoveTitle: '¿Quitar archivo eBook?',
    confirmRemoveMessage:
      'Se eliminará el archivo binario del eBook, pero la ficha del libro, su portada, tu progreso y las sesiones de lectura se conservarán intactos.',
    diffSectionTitle: 'Comparativa de metadatos',
    diffSubtitle: 'Marca los campos que quieras aplicar desde el archivo eBook:',
    currentLabel: 'Actual',
    fromEbookLabel: 'Desde eBook',
    emptyValue: 'Vacío',
    physicalPreservedBadge: 'Páginas físicas conservadas',
    selectEmptyOnly: 'Solo campos vacíos',
    selectAll: 'Seleccionar todo',
    attachFileOnly: 'Solo adjuntar archivo (sin metadatos)',
    fieldLabels: {
      coverUrl: 'Portada',
      title: 'Título',
      author: 'Autor',
      totalPages: 'Páginas totales',
      isbn: 'ISBN',
      publisher: 'Editorial',
      publicationYear: 'Año',
      genres: 'Géneros',
      series: 'Saga / Serie',
      synopsis: 'Sinopsis',
    },
    pageStrategyTitle: 'Estrategia de páginas totales',
    pageStrategySubtitle: 'Elige cómo definir el número de páginas de este nuevo libro:',
    strategyEstimateLabel: 'Usar estimación del eBook',
    strategyEstimateDesc: 'Aplica la estimación calculada desde el archivo ({pages} págs.).',
    strategyManualLabel: 'Introducir páginas de edición física',
    strategyManualDesc: 'Escribe manualmente las páginas de tu edición en papel.',
    strategyManualPlaceholder: 'Ej. 384',
    strategyLookupLabel: 'Buscar edición física online',
    strategyLookupDesc:
      'Consulta las fuentes online con el ISBN o título extraído manteniendo el eBook adjunto.',
    strategyLookupOfflineHint: 'No disponible en modo sin conexión.',
    confirmCreateAction: 'Usar eBook en el formulario',
    confirmAttachAction: 'Adjuntar eBook',
    confirmReplaceAction: 'Reemplazar eBook',
    catalogBadgeAria: 'Tiene archivo eBook adjunto:',
  },
  audiobookAttach: {
    badge: 'Audiolibro',
    attachTitle: 'Adjuntar audiolibro',
    replaceTitle: 'Reemplazar audiolibro',
    closeModalAria: 'Cerrar modal de audiolibro',
    dropzoneTitle: 'Arrastra tus archivos de audio',
    dropzoneSubtitle: 'Uno o varios archivos (capítulos)',
    dropzoneFormats: 'MP3, M4B, M4A, OGG, OPUS, WAV, FLAC',
    selectFilesAction: 'Seleccionar archivos',
    extractingLabel: 'Analizando audio y capítulos...',
    errorUnsupportedFormat: 'Formato no compatible.',
    errorTooManyTracks: 'Demasiadas pistas seleccionadas.',
    errorExtractionFailed: 'No se pudo leer el archivo de audio.',
    attachedSectionTitle: 'Audiolibro vinculado',
    noFileAttached: 'Sin audiolibro vinculado.',
    attachAction: 'Adjuntar audio',
    listenAction: 'Escuchar',
    replaceAction: 'Reemplazar',
    removeAction: 'Quitar audio',
    confirmReplaceTitle: '¿Reemplazar audiolibro?',
    confirmReplaceMessage: 'Se sustituirá el audio guardado.',
    confirmRemoveTitle: '¿Quitar audiolibro?',
    confirmRemoveMessage: 'Se borrarán los archivos de audio; la ficha y progreso se conservan.',
    narratorLabel: 'Narrador',
    narratorPlaceholder: 'Nombre del narrador...',
    tracksLabel: 'Pistas',
    chaptersLabel: 'Capítulos',
    durationLabel: 'Duración',
    sizeLabel: 'Tamaño',
    moveUpAria: 'Subir pista',
    moveDownAria: 'Bajar pista',
    removeTrackAria: 'Quitar pista',
    quotaTitle: 'Almacenamiento local',
    quotaAvailable: 'Disponible:',
    quotaWarning: 'Espacio local ajustado tras guardar este audio.',
    quotaExceeded: 'Espacio insuficiente en el navegador para este audio.',
    mergeSectionTitle: 'Metadatos detectados',
    mergeNotePhysical: 'Las páginas físicas del libro no se modifican.',
    fieldCover: 'Portada',
    fieldTitle: 'Título',
    fieldAuthor: 'Autor',
    fieldYear: 'Año',
    confirmAttachAction: 'Adjuntar audio',
    confirmReplaceAction: 'Reemplazar audio',
    catalogBadgeAria: 'Tiene audiolibro adjunto',
  },
  quoteCard: {
    title: 'Exportar tarjeta de cita',
    subtitle: 'Genera una imagen PNG local lista para compartir, sin conexión ni envíos externos.',
    closeLabel: 'Cerrar vista previa',
    styleLabel: 'Estilo editorial',
    styles: {
      'editorial-light': 'Editorial claro',
      'editorial-dark': 'Editorial oscuro',
      'cover-tint': 'Tono de portada',
      'warm-paper': 'Papel cálido',
    },
    aspectRatioLabel: 'Formato',
    aspectRatios: {
      '1:1': '1:1 Cuadrado',
      '4:5': '4:5 Post',
      '9:16': '9:16 Historia',
    },
    optionsLabel: 'Opciones de tarjeta',
    showCoverLabel: 'Incluir portada',
    showLocationLabel: 'Mostrar ubicación',
    showWatermarkLabel: 'Marca Pawlum',
    downloadPng: 'Descargar PNG',
    copyImage: 'Copiar imagen',
    copiedFeedback: 'Imagen copiada',
    pagePrefix: 'p.',
  },
  ratingPrompt: {
    badge: 'Libro terminado',
    title: '¿Qué te pareció?',
    subtitle: 'Guarda una valoración rápida para mejorar tus estadísticas y recomendaciones.',
    coverAltPrefix: 'Portada de',
    starsGroupAria: 'Seleccionar valoración de 1 a 5 estrellas',
    starAriaSingular: '1 estrella',
    starAriaPlural: '{count} estrellas',
    saveAction: 'Guardar valoración',
    remindLaterAction: 'Recordarme más tarde',
    dontAskAgainAction: 'No volver a preguntar',
    savedToast: 'Valoración guardada.',
    snoozedToast: 'Te lo recordaremos más tarde.',
    dismissedToast: 'No volveremos a pedir valoración para este libro.',
    dueBannerMessage: '¿Listo para valorar «{title}»?',
    dueBannerAction: 'Valorar ahora',
    closeAria: 'Cerrar modal de valoración',
  },
};
