import { AnalyticsWidgetId } from '../../../models/analytics-layout.model';

export interface AnalyticsShellI18n {
  title: string;
  subtitle: string;
  periods: {
    groupAria: string;
    currentYear: string;
    last12Months: string;
    allTime: string;
    specificYearLabel: string;
    specificYearAria: string;
  };
  layout: {
    customizeButton: string;
    doneButton: string;
    resetButton: string;
    exportCardButton: string;
    sessionHistoryButton: string;
    toolbarAria: string;
    presetsLabel: string;
    presets: {
      editorial: string;
      minimalist: string;
      habitsFocus: string;
      collector: string;
      deepData: string;
      custom: string;
    };
    moveUp: string;
    moveDown: string;
    dragHandle: string;
    spanCompact: string;
    spanFull: string;
    toggleSpan: string;
    hideWidget: string;
    hiddenTrayTitle: string;
    hiddenTraySubtitle: string;
    restoreWidget: string;
    allHiddenTitle: string;
    allHiddenDescription: string;
    comingSoonBadge: string;
    comingSoonNote: string;
  };
  widgets: Record<AnalyticsWidgetId, string>;
  kpis: {
    completedBooks: string;
    completionRate: string;
    pagesRead: string;
    pagesPerDay: string;
    readingTime: string;
    pagesPerHour: string;
    streakAndConsistency: string;
    activeDays: string;
    bestStreak: string;
    currentStreak: string;
    daysUnit: string;
    hoursShort: string;
    minutesShort: string;
    averageRating: string;
    avgPagesPerBook: string;
    vsLabel: string;
  };
  emptyState: {
    title: string;
    description: string;
    ctaAddBook: string;
  };
}

export const ES_ANALYTICS_SHELL: AnalyticsShellI18n = {
  title: 'Estadísticas',
  subtitle: 'Análisis detallado de tu actividad de lectura.',
  periods: {
    groupAria: 'Selector de período de analítica',
    currentYear: 'Este año',
    last12Months: 'Últimos 12 meses',
    allTime: 'Todo el historial',
    specificYearLabel: 'Año',
    specificYearAria: 'Seleccionar año específico',
  },
  layout: {
    customizeButton: 'Personalizar',
    doneButton: 'Listo',
    resetButton: 'Restablecer',
    exportCardButton: 'Tarjeta de lectura',
    sessionHistoryButton: 'Historial de sesiones',
    toolbarAria: 'Controles de diseño del panel',
    presetsLabel: 'Plantillas',
    presets: {
      editorial: 'Editorial',
      minimalist: 'Minimalista',
      habitsFocus: 'Hábitos y ritmo',
      collector: 'Colección y sagas',
      deepData: 'Datos profundos',
      custom: 'Personalizado',
    },
    moveUp: 'Subir widget',
    moveDown: 'Bajar widget',
    dragHandle: 'Arrastrar para reordenar',
    spanCompact: 'Compacto',
    spanFull: 'Ancho completo',
    toggleSpan: 'Cambiar ancho',
    hideWidget: 'Ocultar widget',
    hiddenTrayTitle: 'Widgets ocultos',
    hiddenTraySubtitle: 'Pulsa para restaurar en tu panel',
    restoreWidget: 'Restaurar',
    allHiddenTitle: 'Todos los widgets están ocultos',
    allHiddenDescription: 'Restaura un widget o aplica una plantilla.',
    comingSoonBadge: 'Próximamente',
    comingSoonNote: 'Próximamente.',
  },
  widgets: {
    'kpi-grid': 'Resumen KPI',
    'activity-heatmap': 'Mapa de actividad',
    'reading-velocity': 'Velocidad de lectura',
    'goal-projection': 'Proyección de objetivos',
    'genre-distribution': 'Géneros y etiquetas',
    'top-authors': 'Autores más leídos',
    'library-composition': 'Composición del catálogo',
    'rating-profile': 'Perfil de valoraciones',
    'reading-habits': 'Hábitos semanales',
    'length-longevity': 'Extensión y duración',
    'publication-eras': 'Décadas de publicación',
    'saga-analytics': 'Progreso en sagas',
    'backlog-publishers': 'Pendientes y editoriales',
    'ownership-spending': 'Propiedad y gasto',
    'personal-records': 'Récords personales',
    'top-longest-books': 'Libros más largos',
    'top-rated-books': 'Mejor valorados',
  },
  kpis: {
    completedBooks: 'Libros completados',
    completionRate: 'Tasa de finalización',
    pagesRead: 'Páginas leídas',
    pagesPerDay: 'págs/día',
    readingTime: 'Tiempo de lectura',
    pagesPerHour: 'págs/h',
    streakAndConsistency: 'Racha y constancia',
    activeDays: 'días activos',
    bestStreak: 'Mejor racha',
    currentStreak: 'Racha actual',
    daysUnit: 'días',
    hoursShort: 'h',
    minutesShort: 'm',
    averageRating: 'Nota media',
    avgPagesPerBook: 'págs/libro',
    vsLabel: 'vs',
  },
  emptyState: {
    title: 'Tu panel de analítica está esperando tu primer libro',
    description: 'Añade libros y registra lecturas para ver tus estadísticas.',
    ctaAddBook: 'Añadir primer libro',
  },
};
