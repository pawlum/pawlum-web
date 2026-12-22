export interface DashboardI18n {
  dashboard: {
    title: string;
    subtitle: string;
    metricsAria: string;
    books: string;
    reading: string;
    completed: string;
    pages: string;
    speed: string;
    pagesPerHourUnit: string;
    statusDistribution: string;
    viewFullAnalytics: string;
    currentlyReading: string;
    otherActiveReads: string;
    progress: string;
    currentPageLabel: string;
    updatePageAction: string;
    pageInputAria: string;
    openFullLogAction: string;
    openFullLogAria: string;
    viewBookDetailAction: string;
    viewBookDetailAriaPrefix: string;
    welcomeTitle: string;
    welcomeSubtitle: string;
    addFirstBook: string;
    noActiveReadsTitle: string;
    noActiveReadsSubtitle: string;
    startReadingAction: string;
    allCompletedTitle: string;
    allCompletedSubtitle: string;
    addNewBook: string;
    pageInputMustBeGreater: string;
    confirmCompletionTitle: string;
    confirmCompletionMessage: string;
    confirmCompletionAction: string;
    streakTitle: string;
    streakDaysLabel: string;
    streakTodayDone: string;
    streakTodayPending: string;
    streakKeepAliveNudge: string;
    streakNextStageLabel: string;
    streakTiers: Record<
      | 'dormant'
      | 'spark'
      | 'small-flame'
      | 'growing-flame'
      | 'intense-flame'
      | 'bonfire'
      | 'radiant-blaze'
      | 'eternal-flame',
      {
        label: string;
        message: string;
      }
    >;
    longestStreakLabel: string;
    weekDays: {
      mon: string;
      tue: string;
      wed: string;
      thu: string;
      fri: string;
      sat: string;
      sun: string;
    };
    annualGoalsTitle: string;
    editGoalsAction: string;
    booksGoalLabel: string;
    pagesGoalLabel: string;
    booksRemainingLabel: string;
    pagesRemainingLabel: string;
    goalsCompletedBadge: string;
    recentActivityTitle: string;
    recentSessionSingular: string;
    recentSessionPlural: string;
    viewAllSessionsAction: string;
    noRecentActivity: string;
    pagesReadBadge: string;
    minutesBadge: string;
    editGoalModalTitle: string;
    targetBooksInputLabel: string;
    targetPagesInputLabel: string;
    quoteRecall: {
      sectionTitle: string;
      shuffleAction: string;
      shuffleAria: string;
      openBookAction: string;
      openInReaderAction: string;
      exportCardAction: string;
      expandAction: string;
      collapseAction: string;
      typeQuote: string;
      typeNote: string;
      typeBookmark: string;
      pageBadgePrefix: string;
      favoriteAria: string;
    };
  };
}

export const ES_DASHBOARD: DashboardI18n = {
  dashboard: {
    title: 'Resumen de lectura',
    subtitle: 'Tu actividad y progreso en un solo vistazo.',
    metricsAria: 'Resumen de lectura',
    books: 'Libros',
    reading: 'Leyendo',
    completed: 'Completados',
    pages: 'Páginas',
    speed: 'Velocidad',
    pagesPerHourUnit: 'pp/h',
    statusDistribution: 'Distribución por estado',
    viewFullAnalytics: 'Ver historial',
    currentlyReading: 'Leyendo ahora',
    otherActiveReads: 'Otras lecturas en curso',
    progress: 'Progreso',
    currentPageLabel: 'Página actual',
    updatePageAction: 'Actualizar',
    pageInputAria: 'Número de página actual',
    openFullLogAction: 'Añadir lectura detallada',
    openFullLogAria: 'Abrir registro completo de lectura',
    viewBookDetailAction: 'Ver detalle',
    viewBookDetailAriaPrefix: 'Ver detalles de',
    welcomeTitle: '¡Te damos la bienvenida a Pawlum!',
    welcomeSubtitle:
      'Tu espacio privado y local para registrar tus lecturas y hábitos. Empieza añadiendo tu primer libro.',
    addFirstBook: 'Añadir mi primer libro',
    noActiveReadsTitle: 'Sin lecturas en curso',
    noActiveReadsSubtitle: 'Elige un libro de tu lista de pendientes para empezar a leer:',
    startReadingAction: 'Empezar a leer',
    allCompletedTitle: '¡Biblioteca al día!',
    allCompletedSubtitle: 'Has completado todos tus libros registrados. ¡Enhorabuena!',
    addNewBook: 'Añadir nuevo libro',
    pageInputMustBeGreater: 'La página debe ser mayor a la actual',
    confirmCompletionTitle: '¿Has terminado este libro?',
    confirmCompletionMessage:
      'Estás a punto de registrar la página final. El libro pasará al estado Completado con fecha de hoy.',
    confirmCompletionAction: 'Sí, completar libro',
    streakTitle: 'Racha de lectura',
    streakDaysLabel: 'días seguidos',
    streakTodayDone: '¡Lectura de hoy completada!',
    streakTodayPending: 'Lee hoy para mantener la racha',
    streakKeepAliveNudge: 'Lee unas páginas hoy para mantener viva tu llama.',
    streakNextStageLabel: 'Siguiente nivel',
    streakTiers: {
      dormant: {
        label: 'Brasa dormida',
        message: 'Hoy es un gran día para encender tu primera chispa.',
      },
      spark: {
        label: 'Chispa inicial',
        message: 'Todo gran hábito comienza con una pequeña chispa.',
      },
      'small-flame': {
        label: 'Llama pequeña',
        message: 'Tu constancia empieza a tomar fuerza día a día.',
      },
      'growing-flame': {
        label: 'Llama viva',
        message: '¡Más de una semana! Tu hábito de lectura ya brilla.',
      },
      'intense-flame': {
        label: 'Llama intensa',
        message: 'Dos semanas o más de impulso imparable.',
      },
      bonfire: {
        label: 'Hoguera',
        message: '¡Un mes entero ardiendo con fuerza!',
      },
      'radiant-blaze': {
        label: 'Hoguera radiante',
        message: 'Sesenta días o más: una disciplina admirable.',
      },
      'eternal-flame': {
        label: 'Llama eterna',
        message: '¡Cien días o más! Tu llama eterna es imparable.',
      },
    },
    longestStreakLabel: 'Récord histórico',
    weekDays: {
      mon: 'L',
      tue: 'M',
      wed: 'X',
      thu: 'J',
      fri: 'V',
      sat: 'S',
      sun: 'D',
    },
    annualGoalsTitle: 'Metas anuales',
    editGoalsAction: 'Editar metas',
    booksGoalLabel: 'Libros leídos',
    pagesGoalLabel: 'Páginas leídas',
    booksRemainingLabel: 'libros restantes',
    pagesRemainingLabel: 'págs. restantes',
    goalsCompletedBadge: '¡Metas anuales completadas!',
    recentActivityTitle: 'Actividad reciente',
    recentSessionSingular: 'sesión reciente',
    recentSessionPlural: 'sesiones recientes',
    viewAllSessionsAction: 'Ver todo el historial',
    noRecentActivity: 'Aún no has registrado sesiones de lectura.',
    pagesReadBadge: 'págs.',
    minutesBadge: 'min.',
    editGoalModalTitle: 'Configurar metas anuales',
    targetBooksInputLabel: 'Objetivo de libros',
    targetPagesInputLabel: 'Objetivo de páginas',
    quoteRecall: {
      sectionTitle: 'Recuerdo de lectura',
      shuffleAction: 'Otra cita',
      shuffleAria: 'Mostrar otra cita o nota aleatoria',
      openBookAction: 'Abrir libro',
      openInReaderAction: 'Leer en lector',
      exportCardAction: 'Compartir tarjeta',
      expandAction: 'Leer más',
      collapseAction: 'Ver menos',
      typeQuote: 'Cita',
      typeNote: 'Nota',
      typeBookmark: 'Marcador',
      pageBadgePrefix: 'p.',
      favoriteAria: 'Destacada',
    },
  },
};
