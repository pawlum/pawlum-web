export interface BooksFormI18n {
  bookForm: {
    libraryBadge: string;
    createTitle: string;
    editTitle: string;
    createSubmit: string;
    saveChanges: string;
    closeModalAria: string;
    basicInfoSection: string;
    progressFormatSection: string;
    seriesSection: string;
    datesCoverSection: string;
    synopsisSection: string;
    notesSection: string;
    genresLabel: string;
    genresPlaceholder: string;
    genresHint: string;
    genresAddButton: string;
    genresRemoveAria: string;
    genresSuggestionsAria: string;
    genresMaxLimitReached: string;
    titleLabel: string;
    titlePlaceholder: string;
    authorLabel: string;
    authorPlaceholder: string;
    isbnLabel: string;
    isbnPlaceholder: string;
    yearLabel: string;
    yearPlaceholder: string;
    publisherLabel: string;
    publisherPlaceholder: string;
    formatLabel: string;
    formatTitle: string;
    statusLabel: string;
    createStatusTitle: string;
    editStatusTitle: string;
    ratingLabel: string;
    ratingPlaceholder: string;
    totalPagesLabel: string;
    totalPagesError: string;
    currentPageExceedsTotalError: string;
    readPagesLabel: string;
    totalChaptersLabel: string;
    readChaptersLabel: string;
    totalCharactersLabel: string;
    belongsToSeriesLabel: string;
    seriesNameLabel: string;
    seriesNamePlaceholder: string;
    seriesVolumeLabel: string;
    seriesVolumePlaceholder: string;
    startDateLabel: string;
    endDateLabel: string;
    yearMaxError: string;
    dateMaxError: string;
    antiqueYearConfirmTitle: string;
    antiqueYearConfirmMessage: string;
    antiqueYearConfirmAction: string;
    antiqueYearCancelAction: string;
    synopsisPlaceholder: string;
    notesPlaceholder: string;
    discardReasonLabel: string;
    discardReasonPlaceholder: string;
    discardReasonPresets: {
      discontinuedSaga: string;
      noLongerInterested: string;
      notForMe: string;
    };
    discardedDuplicateTitle: string;
    discardedDuplicateReasonPrefix: string;
    discardedDuplicateReconsiderAction: string;
    shelvesLabel: string;
    shelvesPlaceholder: string;
    shelvesHint: string;
    lendingSectionTitle: string;
    lendingActiveLabel: string;
    loanBorrowerLabel: string;
    loanBorrowerPlaceholder: string;
    loanDateLabel: string;
    loanNotesLabel: string;
    loanNotesPlaceholder: string;
    tabs: {
      about: string;
      publishing: string;
      advanced: string;
      ariaLabel: string;
      errorDotAria: string;
    };
    publishingSection: string;
    languageLabel: string;
    languagePlaceholder: string;
    translatorsLabel: string;
    translatorsPlaceholder: string;
    translatorsHint: string;
    asinLabel: string;
    asinPlaceholder: string;
    classificationSection: string;
    literaryCategoryLabel: string;
    literaryCategories: {
      unspecified: string;
      fiction: string;
      'non-fiction': string;
    };
    ownershipSection: string;
    ownershipStatusLabel: string;
    ownershipStatuses: {
      unspecified: string;
      owned: string;
      borrowed: string;
      wishlist: string;
      unowned: string;
    };
    purchaseSection: string;
    purchasePriceLabel: string;
    purchasePricePlaceholder: string;
    purchasePriceError: string;
    purchaseCurrencyLabel: string;
    purchaseCurrencyError: string;
    purchaseDateLabel: string;
    formats: {
      physical: string;
      ebook: string;
      audiobook: string;
    };
    cover: {
      label: string;
      webUrlTab: string;
      webUrlTabTitle: string;
      uploadFileTab: string;
      uploadFileTabTitle: string;
      urlLabel: string;
      urlPlaceholder: string;
      dropzoneTitle: string;
      dropzoneFormats: string;
      chooseFile: string;
      selectedFileTitle: string;
      preview: string;
      remove: string;
      removeAria: string;
      previewAlt: string;
      uploadError: string;
    };
    lookup: {
      panelTitle: string;
      panelSubtitle: string;
      expandAria: string;
      collapseAria: string;
      scanTab: string;
      searchTab: string;
      scannerModalTitle: string;
      closeScannerAria: string;
      searchPlaceholder: string;
      searchButton: string;
      searchEmptyHint: string;
      isbnLookupButton: string;
      isbnLookupAria: string;
      startCamera: string;
      loadingCamera: string;
      cameraConsentHint: string;
      stopCamera: string;
      toggleTorchOn: string;
      toggleTorchOff: string;
      switchCamera: string;
      switchToFrontCamera: string;
      switchToRearCamera: string;
      rearCamera: string;
      frontCamera: string;
      genericCameraPrefix: string;
      uploadPhoto: string;
      scanningHint: string;
      externalLookupNotice: string;
      permissionError: string;
      cameraUnavailableError: string;
      invalidBarcodeError: string;
      noBarcodeInImageError: string;
      searchingMetadata: string;
      searchingMoreSources: string;
      optimizingCover: string;
      resultsTitle: string;
      noResults: string;
      networkError: string;
      pagesUnit: string;
      useEditionButton: string;
      sources: {
        openlibrary: string;
        googlebooks: string;
        wikidata: string;
        applebooks: string;
        archive: string;
        crossref: string;
        merged: string;
      };
      duplicateWarningTitle: string;
      duplicateWarningByIsbn: string;
      duplicateWarningByTitle: string;
      applyFillEmpty: string;
      applyOverwritePublic: string;
      appliedFeedback: string;
      editProtectionHint: string;
      offlineModeTitle: string;
      offlineModeDescription: string;
      offlineModeSettingsLink: string;
      offlineModeBlockedError: string;
    };
  };
}

export const ES_BOOKS_FORM: BooksFormI18n = {
  bookForm: {
    libraryBadge: 'Biblioteca',
    createTitle: 'Añadir nuevo libro',
    editTitle: 'Editar datos del libro',
    createSubmit: 'Añadir libro',
    saveChanges: 'Guardar cambios',
    closeModalAria: 'Cerrar modal',
    basicInfoSection: 'Información básica',
    progressFormatSection: 'Progreso y formato',
    seriesSection: 'Saga / serie',
    datesCoverSection: 'Fechas y portada',
    synopsisSection: 'Sinopsis',
    notesSection: 'Notas',
    genresLabel: 'Géneros y etiquetas',
    genresPlaceholder: 'Ej. Fantasía, Ciencia ficción... (Enter o coma)',
    genresHint: 'Pulsa Enter o coma para añadir. Máximo {max} etiquetas.',
    genresAddButton: 'Añadir',
    genresRemoveAria: 'Quitar etiqueta',
    genresSuggestionsAria: 'Sugerencias de géneros y etiquetas',
    genresMaxLimitReached: 'Has alcanzado el límite de {max} etiquetas.',
    titleLabel: 'Título',
    titlePlaceholder: 'Ej. El problema de los tres cuerpos',
    authorLabel: 'Autor',
    authorPlaceholder: 'Ej. Cixin Liu',
    isbnLabel: 'ISBN',
    isbnPlaceholder: '978-84-...',
    yearLabel: 'Año',
    yearPlaceholder: '2025',
    publisherLabel: 'Editorial',
    publisherPlaceholder: 'Nombre de la editorial',
    formatLabel: 'Formato',
    formatTitle: 'Formatos del libro (puedes seleccionar varios)',
    statusLabel: 'Estado',
    createStatusTitle: 'Estado inicial del libro',
    editStatusTitle: 'Estado del libro',
    ratingLabel: 'Valoración',
    ratingPlaceholder: '0 - 10',
    totalPagesLabel: 'Páginas totales',
    totalPagesError: 'El total de páginas debe ser al menos 1',
    currentPageExceedsTotalError: 'Las páginas leídas no pueden superar el total de páginas',
    readPagesLabel: 'Páginas leídas',
    totalChaptersLabel: 'Capítulos totales',
    readChaptersLabel: 'Capítulos leídos',
    totalCharactersLabel: 'Total de caracteres',
    belongsToSeriesLabel: 'Pertenece a una saga',
    seriesNameLabel: 'Nombre de serie',
    seriesNamePlaceholder: 'Ej. Trilogía de la Fundación',
    seriesVolumeLabel: 'Número de volumen',
    seriesVolumePlaceholder: '1',
    startDateLabel: 'Fecha inicio',
    endDateLabel: 'Fecha fin',
    yearMaxError: 'El año no puede superar {max}.',
    dateMaxError: 'La fecha no puede superar {max}.',
    antiqueYearConfirmTitle: 'Confirmar año histórico',
    antiqueYearConfirmMessage:
      'Has introducido manualmente un año anterior a 1900 ({years}). ¿Es intencional para una obra clásica o se trata de un error tipográfico?',
    antiqueYearConfirmAction: 'Sí, guardar así',
    antiqueYearCancelAction: 'Corregir año',
    synopsisPlaceholder: 'Resumen editorial o descripción de la obra...',
    notesPlaceholder: 'Expectativas, reseña breve o notas personales...',
    discardReasonLabel: 'Motivo de descarte (opcional)',
    discardReasonPlaceholder: 'Ej.: Saga no continuada, no es mi estilo...',
    discardReasonPresets: {
      discontinuedSaga: 'Saga no continuada',
      noLongerInterested: 'Ya no me interesa',
      notForMe: 'No es para mí',
    },
    discardedDuplicateTitle: 'Este libro ya está en tus Descartados',
    discardedDuplicateReasonPrefix: 'Motivo:',
    discardedDuplicateReconsiderAction: 'Reconsiderar y abrir',
    shelvesLabel: 'Estanterías personalizadas',
    shelvesPlaceholder: 'Ej. Favoritos, Firmados, Regalos...',
    shelvesHint: 'Añade hasta {max} estanterías propias (separadas por coma o Enter).',
    lendingSectionTitle: 'Préstamo físico',
    lendingActiveLabel: 'Este libro está prestado actualmente',
    loanBorrowerLabel: 'Prestado a',
    loanBorrowerPlaceholder: 'Nombre de la persona...',
    loanDateLabel: 'Fecha de préstamo',
    loanNotesLabel: 'Notas del préstamo (opcional)',
    loanNotesPlaceholder: 'Ej. Devolver después de vacaciones...',
    tabs: {
      about: 'Acerca',
      publishing: 'Edición',
      advanced: 'Avanzado',
      ariaLabel: 'Secciones de datos del libro',
      errorDotAria: 'Contiene errores de validación',
    },
    publishingSection: 'Datos de edición',
    languageLabel: 'Idioma',
    languagePlaceholder: 'Ej. Español, Inglés, es, en...',
    translatorsLabel: 'Traductores',
    translatorsPlaceholder: 'Nombre del traductor... (Enter o coma)',
    translatorsHint: 'Pulsa Enter o coma para añadir. Máximo {max} traductores.',
    asinLabel: 'ASIN',
    asinPlaceholder: 'Ej. B08N5WRWNW',
    classificationSection: 'Clasificación',
    literaryCategoryLabel: 'Categoría literaria',
    literaryCategories: {
      unspecified: 'Sin especificar',
      fiction: 'Ficción',
      'non-fiction': 'No ficción',
    },
    ownershipSection: 'Propiedad y compra',
    ownershipStatusLabel: 'Estado de propiedad',
    ownershipStatuses: {
      unspecified: 'Sin especificar',
      owned: 'Propio',
      borrowed: 'Prestado a mí',
      wishlist: 'Lista de deseos',
      unowned: 'No lo tengo',
    },
    purchaseSection: 'Datos de compra',
    purchasePriceLabel: 'Precio de compra',
    purchasePricePlaceholder: '0.00',
    purchasePriceError: 'El precio no puede ser negativo.',
    purchaseCurrencyLabel: 'Moneda',
    purchaseCurrencyError: 'Introduce un código ISO de 3 letras (ej. EUR, USD).',
    purchaseDateLabel: 'Fecha de compra',
    formats: {
      physical: 'Físico',
      ebook: 'Ebook',
      audiobook: 'Audiolibro',
    },
    cover: {
      label: 'Portada',
      webUrlTab: 'URL web',
      webUrlTabTitle: 'Usar URL de portada',
      uploadFileTab: 'Subir archivo',
      uploadFileTabTitle: 'Subir archivo de portada',
      urlLabel: 'URL de portada',
      urlPlaceholder: 'https://...',
      dropzoneTitle: 'Arrastra una imagen aquí',
      dropzoneFormats: 'PNG, JPG, WebP o AVIF',
      chooseFile: 'Elegir archivo',
      selectedFileTitle: 'Archivo seleccionado',
      preview: 'Previsualización',
      remove: 'Eliminar',
      removeAria: 'Eliminar portada',
      previewAlt: 'Previsualización de la portada',
      uploadError: 'No se pudo procesar la imagen. Usa PNG, JPG, WebP o AVIF (máx. 10 MB).',
    },
    lookup: {
      panelTitle: 'Autocompletar con ISBN o búsqueda',
      panelSubtitle: 'Escanea el código de barras o busca por título/autor',
      expandAria: 'Expandir panel de búsqueda y escáner ISBN',
      collapseAria: 'Contraer panel de búsqueda y escáner ISBN',
      scanTab: 'Escanear código',
      searchTab: 'Buscar libro',
      scannerModalTitle: 'Escanear código ISBN',
      closeScannerAria: 'Cerrar escáner ISBN',
      searchPlaceholder: 'Título, autor o ISBN...',
      searchButton: 'Buscar',
      searchEmptyHint: 'Introduce un título, autor o ISBN para buscar ediciones públicas.',
      isbnLookupButton: 'Buscar',
      isbnLookupAria: 'Buscar metadatos para este ISBN',
      startCamera: 'Iniciar cámara',
      loadingCamera: 'Iniciando cámara...',
      cameraConsentHint:
        'La cámara se procesa únicamente en tu navegador para leer códigos ISBN. No se graban ni envían imágenes.',
      stopCamera: 'Detener cámara',
      toggleTorchOn: 'Encender linterna',
      toggleTorchOff: 'Apagar linterna',
      switchCamera: 'Cambiar cámara',
      switchToFrontCamera: 'Cambiar a cámara frontal',
      switchToRearCamera: 'Cambiar a cámara trasera',
      rearCamera: 'Cámara trasera',
      frontCamera: 'Cámara frontal',
      genericCameraPrefix: 'Cámara',
      uploadPhoto: 'Subir foto del código',
      scanningHint: 'Apunta la cámara al código de barras ISBN (978/979) del libro.',
      externalLookupNotice:
        'Las búsquedas consultan Open Library y Google Books directamente desde tu navegador y optimizan las portadas localmente.',
      permissionError: 'Permiso de cámara denegado. Puedes subir una foto del código de barras.',
      cameraUnavailableError: 'No se detectó ninguna cámara disponible en este dispositivo.',
      invalidBarcodeError: 'El código leído no corresponde a un ISBN válido.',
      noBarcodeInImageError: 'No se encontró ningún código de barras ISBN en la imagen.',
      searchingMetadata: 'Buscando metadatos...',
      searchingMoreSources: 'Buscando en más fuentes…',
      optimizingCover: 'Optimizando portada localmente...',
      resultsTitle: 'Ediciones encontradas',
      noResults: 'No se encontraron ediciones para esa búsqueda.',
      networkError: 'No se pudo conectar con los catálogos públicos. Revisa tu conexión.',
      pagesUnit: 'págs.',
      useEditionButton: 'Usar edición',
      sources: {
        openlibrary: 'Open Library',
        googlebooks: 'Google Books',
        wikidata: 'Wikidata',
        applebooks: 'Apple Books',
        archive: 'Internet Archive',
        crossref: 'Crossref',
        merged: 'Combinado',
      },
      duplicateWarningTitle: 'Posible libro duplicado en tu biblioteca',
      duplicateWarningByIsbn: 'Coincide por ISBN con:',
      duplicateWarningByTitle: 'Coincide por título y autor con:',
      applyFillEmpty: 'Rellenar campos vacíos',
      applyOverwritePublic: 'Sobrescribir datos públicos',
      appliedFeedback: 'Datos aplicados al formulario',
      editProtectionHint:
        'Tu progreso, valoración, fechas, notas y saga personales nunca se sobrescriben.',
      offlineModeTitle: 'Modo Offline 100% activo',
      offlineModeDescription:
        'Las búsquedas en catálogos externos están bloqueadas. El escáner ISBN y las portadas locales siguen funcionando.',
      offlineModeSettingsLink: 'Configurar en Privacidad',
      offlineModeBlockedError: 'Modo Offline 100% activo: se han bloqueado las consultas externas.',
    },
  },
};
