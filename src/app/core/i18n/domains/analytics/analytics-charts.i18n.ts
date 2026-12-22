export interface AnalyticsChartsI18n {
  velocity: {
    title: string;
    subtitle: string;
    metricsAria: string;
    pagesMetric: string;
    booksMetric: string;
    timeMetric: string;
    modeAria: string;
    barsMode: string;
    cumulativeMode: string;
    annualTargetLine: string;
    periodTotal: string;
    periodAverage: string;
    averageLineLabel: string;
    emptyPeriod: string;
    selectedBucketLabel: string;
    pagesUnit: string;
    booksUnit: string;
    minutesUnit: string;
  };
  composition: {
    sectionTitle: string;
    formatsTitle: string;
    formatsSubtitle: string;
    totalBooksLabel: string;
    statusTitle: string;
    statusSubtitle: string;
    completionRateLabel: string;
    abandonmentRateLabel: string;
    ratingsTitle: string;
    ratingsSubtitle: string;
    averageRatingLabel: string;
    medianLabel: string;
    ratedBooksCountLabel: string;
    noRatingsYet: string;
    criticGenerous: string;
    criticBalanced: string;
    criticSelective: string;
    topAuthorsTitle: string;
    topAuthorsSubtitle: string;
    noAuthorsYet: string;
    noRatedAuthors: string;
    authorBooksUnit: string;
    authorPagesUnit: string;
  };
  habits: {
    sectionTitle: string;
    weekdayTitle: string;
    weekdaySubtitle: string;
    peakDayBadge: string;
    sessionsUnit: string;
    noSessionsYet: string;
    avgDaysUnit: string;
    rhythmTitle: string;
    rhythmSubtitle: string;
    splitTitle: string;
    weekdaysLabel: string;
    weekendLabel: string;
    avgPagesSessionLabel: string;
    longestSessionLabel: string;
    totalSessionsLabel: string;
    noSessionDepth: string;
  };
  heatmap: {
    title: string;
    subtitle: string;
    activeDaysLabel: string;
    totalPagesLabel: string;
    consistencyLabel: string;
    longestStreakLabel: string;
    booksUnit: string;
    bookSingularUnit: string;
    selectDayHint: string;
    empty: string;
    less: string;
    more: string;
    tooltipPages: string;
    estimatedBadge: string;
  };
  goalProjection: {
    title: string;
    subtitle: string;
    booksGoal: string;
    pagesGoal: string;
    onTrack: string;
    behind: string;
    aheadBy: string;
    behindBy: string;
    completed: string;
    noGoalCta: string;
    configureGoals: string;
    editGoals: string;
    goalsUpdatedToast: string;
    todayPaceMarker: string;
    yearEndForecast: string;
    byDec31: string;
    readPrefix: string;
    readSuffix: string;
    targetReached: string;
    booksUnit: string;
    pagesUnit: string;
  };
  genres: {
    title: string;
    subtitle: string;
    empty: string;
    booksUnit: string;
    pagesUnit: string;
    byBooks: string;
    byPages: string;
    byRating: string;
    showAll: string;
    showLess: string;
  };
}

export const ES_ANALYTICS_CHARTS: AnalyticsChartsI18n = {
  velocity: {
    title: 'Velocidad y tendencia temporal',
    subtitle: 'Evolución de tu lectura en el período seleccionado.',
    metricsAria: 'Métrica del gráfico de tendencia',
    pagesMetric: 'Páginas',
    booksMetric: 'Libros',
    timeMetric: 'Tiempo',
    modeAria: 'Modo de visualización',
    barsMode: 'Barras',
    cumulativeMode: 'Acumulado',
    annualTargetLine: 'Meta anual',
    periodTotal: 'Total del período',
    periodAverage: 'Media',
    averageLineLabel: 'Media',
    emptyPeriod: 'Sin actividad registrada para esta métrica en el período.',
    selectedBucketLabel: 'Detalle seleccionado',
    pagesUnit: 'págs',
    booksUnit: 'libros',
    minutesUnit: 'min',
  },
  composition: {
    sectionTitle: 'Composición de la biblioteca',
    formatsTitle: 'Distribución por formato',
    formatsSubtitle: 'Proporción y páginas leídas según el soporte.',
    totalBooksLabel: 'libros',
    statusTitle: 'Estado del catálogo',
    statusSubtitle: 'Balance entre lecturas completadas, en curso y pendientes.',
    completionRateLabel: 'Finalización',
    abandonmentRateLabel: 'Abandono',
    ratingsTitle: 'Valoraciones',
    ratingsSubtitle: 'Distribución de puntuaciones sobre 10.',
    averageRatingLabel: 'Nota media',
    medianLabel: 'Mediana',
    ratedBooksCountLabel: 'libros valorados',
    noRatingsYet: 'Aún no hay libros valorados en este período.',
    criticGenerous: 'Generoso',
    criticBalanced: 'Equilibrado',
    criticSelective: 'Exigente',
    topAuthorsTitle: 'Autores más leídos',
    topAuthorsSubtitle: 'Clasificación por libros y páginas leídas.',
    noAuthorsYet: 'Sin autores registrados en este período.',
    noRatedAuthors: 'Sin autores valorados.',
    authorBooksUnit: 'libros',
    authorPagesUnit: 'págs',
  },
  habits: {
    sectionTitle: 'Hábitos e hitos de lectura',
    weekdayTitle: 'Ritmo por día de la semana',
    weekdaySubtitle: 'Actividad acumulada según tus sesiones registradas.',
    peakDayBadge: 'Día estrella',
    sessionsUnit: 'sesiones',
    noSessionsYet:
      'Registra sesiones de lectura con fecha para descubrir tu ritmo semanal por días.',
    avgDaysUnit: 'días',
    rhythmTitle: 'Profundidad de sesión',
    rhythmSubtitle: 'Entre semana y media por sesión.',
    splitTitle: 'Entre semana vs. Fin de semana',
    weekdaysLabel: 'Entre semana',
    weekendLabel: 'Fin de semana',
    avgPagesSessionLabel: 'Media / sesión',
    longestSessionLabel: 'Sesión récord',
    totalSessionsLabel: 'Sesiones',
    noSessionDepth: 'Sin sesiones registradas.',
  },
  heatmap: {
    title: 'Mapa de actividad diaria',
    subtitle: 'Constancia de lectura día a día en los últimos meses.',
    activeDaysLabel: 'días con lectura',
    totalPagesLabel: 'páginas registradas',
    consistencyLabel: 'Constancia',
    longestStreakLabel: 'Mejor racha',
    booksUnit: 'libros',
    bookSingularUnit: 'libro',
    selectDayHint: 'Selecciona un día.',
    empty: 'Registra sesiones para iluminar tu calendario de lectura.',
    less: 'Menos',
    more: 'Más',
    tooltipPages: 'págs',
    estimatedBadge: 'Estimado',
  },
  goalProjection: {
    title: 'Proyección de objetivos',
    subtitle: 'Ritmo estimado frente a tu meta anual.',
    booksGoal: 'Meta de libros',
    pagesGoal: 'Meta de páginas',
    onTrack: 'En ritmo',
    behind: 'Por debajo',
    aheadBy: 'Adelantado por',
    behindBy: 'Por detrás por',
    completed: 'Completado',
    noGoalCta: 'Configura tus metas anuales para ver tu proyección.',
    configureGoals: 'Configurar metas',
    editGoals: 'Editar metas',
    goalsUpdatedToast: 'Metas anuales actualizadas.',
    todayPaceMarker: 'Ritmo esperado hoy',
    yearEndForecast: 'A tu ritmo actual',
    byDec31: 'para el 31 dic',
    readPrefix: 'Lee',
    readSuffix: 'págs/día para alcanzar tu meta anual',
    targetReached: '¡Meta anual alcanzada!',
    booksUnit: 'libros',
    pagesUnit: 'págs',
  },
  genres: {
    title: 'Distribución por género',
    subtitle: 'Temáticas por libros y páginas.',
    empty: 'Asigna géneros a tus libros.',
    booksUnit: 'libros',
    pagesUnit: 'págs',
    byBooks: 'Libros',
    byPages: 'Páginas',
    byRating: 'Nota',
    showAll: 'Ver todos',
    showLess: 'Ver menos',
  },
};
