export interface AnalyticsInsightsI18n {
  lengthLongevity: {
    title: string;
    subtitle: string;
    empty: string;
    shortBucket: string;
    mediumBucket: string;
    longBucket: string;
    epicBucket: string;
    avgPagesPerBook: string;
    avgDaysToFinish: string;
  };
  publicationEras: {
    title: string;
    subtitle: string;
    empty: string;
    decadeLabel: string;
  };
  sagas: {
    title: string;
    subtitle: string;
    empty: string;
    activeSagas: string;
    completedSagas: string;
    completionRate: string;
  };
  backlogPublishers: {
    title: string;
    subtitle: string;
    backlogTitle: string;
    publishersTitle: string;
    pendingBooks: string;
    estimatedClearTime: string;
    daysUnitShort: string;
    monthsUnitShort: string;
    yearsUnitShort: string;
    estimatedHoursFromWpm: string;
    estimatedHoursFromPace: string;
  };
  ownershipSpending: {
    title: string;
    subtitle: string;
    ownershipTitle: string;
    spendingTitle: string;
    currencySelectorAria: string;
    periodSpend: string;
    allTimeSpend: string;
    avgPerBook: string;
    avgPerPage: string;
    booksCount: string;
    estimatedDateHint: string;
    timelineTitle: string;
    timelineEmpty: string;
    emptyTitle: string;
    emptyDescription: string;
    noSpendingHint: string;
    statuses: {
      owned: string;
      borrowed: string;
      wishlist: string;
      unowned: string;
      unspecified: string;
    };
  };
  records: {
    title: string;
    subtitle: string;
    empty: string;
    longestStreak: string;
    fastestBook: string;
    bestMonth: string;
    mostPagesDay: string;
    longestBook: string;
    shortestBook: string;
    highestRated: string;
    oldestClassic: string;
    bestYear: string;
    scopeAria: string;
    scopeCompleted: string;
    scopeAll: string;
    tiedSuffix: string;
  };
  drilldown: {
    title: string;
    subtitle: string;
    booksCount: string;
    close: string;
    openBook: string;
    openInCatalog: string;
    openSaga: string;
    pagesOnDay: string;
    pagesInPeriod: string;
    estimated: string;
    minutesShort: string;
    daySummaryPages: string;
    empty: string;
  };
  readingCard: {
    title: string;
    subtitle: string;
    downloadPng: string;
    share: string;
    copyImage: string;
    copySummary: string;
    copied: string;
    shared: string;
    shareFailed: string;
    copyFailed: string;
    themeLabel: string;
    periodLabel: string;
    booksRead: string;
    pagesRead: string;
    activeDays: string;
    topGenre: string;
    streak: string;
    closeLabel: string;
    styles: {
      'editorial-light': string;
      'editorial-dark': string;
      'warm-parchment': string;
      'accent-bold': string;
    };
  };
  topBooks: {
    longestTitle: string;
    longestSubtitle: string;
    highestRatedTitle: string;
    highestRatedSubtitle: string;
    scopeAria: string;
    scopeCompleted: string;
    scopeAll: string;
    showAll: string;
    showTopTen: string;
    viewAllModal: string;
    periodScopeLabel: string;
    pagesShort: string;
    emptyLongest: string;
    emptyRated: string;
    emptyCompletedHint: string;
  };
}

export const ES_ANALYTICS_INSIGHTS: AnalyticsInsightsI18n = {
  lengthLongevity: {
    title: 'Extensión y duración',
    subtitle: 'Páginas y tiempo hasta completar.',
    empty: 'Añade libros con páginas.',
    shortBucket: 'Cortos (<200)',
    mediumBucket: 'Medios (200-400)',
    longBucket: 'Largos (400-650)',
    epicBucket: 'Épicos (650+)',
    avgPagesPerBook: 'Media de páginas',
    avgDaysToFinish: 'Media de días',
  },
  publicationEras: {
    title: 'Décadas de publicación',
    subtitle: 'Décadas de publicación.',
    empty: 'Añade el año de publicación.',
    decadeLabel: 'Década',
  },
  sagas: {
    title: 'Analítica de sagas',
    subtitle: 'Progreso de tus series.',
    empty: 'Agrupa libros en sagas.',
    activeSagas: 'Sagas activas',
    completedSagas: 'Sagas completadas',
    completionRate: 'Progreso medio',
  },
  backlogPublishers: {
    title: 'Pendientes y editoriales',
    subtitle: 'Cola de lectura y editoriales.',
    backlogTitle: 'Cola de lectura',
    publishersTitle: 'Editoriales destacadas',
    pendingBooks: 'libros pendientes',
    estimatedClearTime: 'tiempo estimado',
    daysUnitShort: 'd',
    monthsUnitShort: 'm',
    yearsUnitShort: 'a',
    estimatedHoursFromWpm: '~{hours} h de lectura (según tus {wpm} PPM)',
    estimatedHoursFromPace: '~{hours} h de lectura (según tu ritmo registrado)',
  },
  ownershipSpending: {
    title: 'Propiedad y gasto',
    subtitle: 'Distribución de posesión y gasto por divisa.',
    ownershipTitle: 'Estado de propiedad',
    spendingTitle: 'Inversión en libros',
    currencySelectorAria: 'Seleccionar divisa',
    periodSpend: 'En este período',
    allTimeSpend: 'Histórico total',
    avgPerBook: 'Coste medio / libro',
    avgPerPage: 'Coste medio / página',
    booksCount: '{count} libros',
    estimatedDateHint: '{count} con fecha estimada',
    timelineTitle: 'Evolución del gasto',
    timelineEmpty: 'Sin compras registradas en este período.',
    emptyTitle: 'Aún no hay datos de propiedad ni gasto',
    emptyDescription:
      'Registra el estado de propiedad o el precio en la pestaña Avanzado de cada libro para ver tu resumen.',
    noSpendingHint:
      'Añade precios de compra en la pestaña Avanzado de tus libros para calcular tu gasto.',
    statuses: {
      owned: 'En propiedad',
      borrowed: 'Prestado',
      wishlist: 'Lista de deseos',
      unowned: 'No adquirido',
      unspecified: 'Sin especificar',
    },
  },
  records: {
    title: 'Récords personales',
    subtitle: 'Tus mejores marcas históricas.',
    empty: 'Completa libros para desbloquear récords.',
    longestStreak: 'Mayor racha',
    fastestBook: 'Lectura más rápida',
    bestMonth: 'Mejor mes',
    mostPagesDay: 'Día récord',
    longestBook: 'Libro más largo',
    shortestBook: 'Lectura más breve',
    highestRated: 'Obra mejor valorada',
    oldestClassic: 'Clásico más antiguo',
    bestYear: 'Año más prolífico',
    scopeAria: 'Alcance de los récords',
    scopeCompleted: 'Completados',
    scopeAll: 'Toda la biblioteca',
    tiedSuffix: 'empatados',
  },
  drilldown: {
    title: 'Detalle del segmento',
    subtitle: 'Libros incluidos en esta selección.',
    booksCount: 'libros',
    close: 'Cerrar',
    openBook: 'Ver detalle',
    openInCatalog: 'Ver catálogo',
    openSaga: 'Ver saga',
    pagesOnDay: 'págs. ese día',
    pagesInPeriod: 'págs. en período',
    estimated: 'Estimado',
    minutesShort: 'min',
    daySummaryPages: 'Total del día',
    empty: 'Sin coincidencias.',
  },
  readingCard: {
    title: 'Tarjeta de lectura',
    subtitle: 'Genera una tarjeta visual lista para compartir.',
    downloadPng: 'Descargar PNG',
    share: 'Compartir',
    copyImage: 'Copiar imagen',
    copySummary: 'Copiar resumen',
    copied: 'Copiado',
    shared: 'Compartido',
    shareFailed: 'No se pudo compartir',
    copyFailed: 'No se pudo copiar',
    themeLabel: 'Estilo',
    periodLabel: 'Período',
    booksRead: 'Libros leídos',
    pagesRead: 'Páginas leídas',
    activeDays: 'Días con lectura',
    topGenre: 'Género principal',
    streak: 'Mejor racha',
    closeLabel: 'Cerrar vista previa',
    styles: {
      'editorial-light': 'Editorial Claro',
      'editorial-dark': 'Obsidiana',
      'warm-parchment': 'Pergamino',
      'accent-bold': 'Acento Intenso',
    },
  },
  topBooks: {
    longestTitle: 'Libros con más páginas',
    longestSubtitle: 'Ranking por extensión total en páginas',
    highestRatedTitle: 'Libros mejor valorados',
    highestRatedSubtitle: 'Ranking por puntuación personal',
    scopeAria: 'Filtrar por estado',
    scopeCompleted: 'Solo completados',
    scopeAll: 'Todos',
    showAll: 'Ver todos',
    showTopTen: 'Ver top 10',
    viewAllModal: 'Abrir lista completa',
    periodScopeLabel: 'Período:',
    pagesShort: 'págs.',
    emptyLongest: 'No hay libros con páginas registradas en este período.',
    emptyRated: 'No hay libros valorados en este período.',
    emptyCompletedHint: 'No hay libros completados que coincidan; prueba con «Todos».',
  },
};
