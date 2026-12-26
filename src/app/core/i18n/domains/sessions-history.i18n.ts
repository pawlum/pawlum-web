export interface SessionsHistoryI18n {
  sessionsHistory: {
    modalTitle: string;
    modalSubtitle: string;
    closeAria: string;
    searchLabel: string;
    searchPlaceholder: string;
    yearLabel: string;
    allYearsOption: string;
    dateFromLabel: string;
    dateToLabel: string;
    clearFiltersAction: string;
    summarySessions: string;
    summaryPages: string;
    summaryDuration: string;
    unknownBook: string;
    pagesBadge: string;
    audiobookBadge: string;
    minutesUnit: string;
    hoursUnit: string;
    editAction: string;
    editAriaPrefix: string;
    openBookAriaPrefix: string;
    deleteAction: string;
    deleteAriaPrefix: string;
    loadMoreAction: string;
    showingCount: string;
    emptyTitle: string;
    emptyDescription: string;
    emptyFilteredTitle: string;
    emptyFilteredDescription: string;
  };
}

export const ES_SESSIONS_HISTORY: SessionsHistoryI18n = {
  sessionsHistory: {
    modalTitle: 'Historial de sesiones',
    modalSubtitle: 'Busca, filtra y gestiona todas tus sesiones de lectura.',
    closeAria: 'Cerrar historial de sesiones',
    searchLabel: 'Buscar libro o autor',
    searchPlaceholder: 'Título o autor...',
    yearLabel: 'Año',
    allYearsOption: 'Todos los años',
    dateFromLabel: 'Desde',
    dateToLabel: 'Hasta',
    clearFiltersAction: 'Limpiar filtros',
    summarySessions: 'Sesiones',
    summaryPages: 'Páginas',
    summaryDuration: 'Tiempo',
    unknownBook: 'Libro desconocido',
    pagesBadge: 'págs.',
    audiobookBadge: 'Audiolibro',
    minutesUnit: 'min',
    hoursUnit: 'h',
    editAction: 'Editar',
    editAriaPrefix: 'Editar sesión de',
    openBookAriaPrefix: 'Abrir libro',
    deleteAction: 'Eliminar',
    deleteAriaPrefix: 'Eliminar sesión de',
    loadMoreAction: 'Cargar más sesiones',
    showingCount: 'Mostrando {shown} de {total}',
    emptyTitle: 'Aún no hay sesiones registradas',
    emptyDescription: 'Cuando registres páginas leídas, aparecerán aquí.',
    emptyFilteredTitle: 'Sin resultados para estos filtros',
    emptyFilteredDescription: 'Prueba a cambiar la búsqueda, el año o el rango de fechas.',
  },
};

export const EN_SESSIONS_HISTORY: SessionsHistoryI18n = {
  sessionsHistory: {
    modalTitle: 'Reading Sessions History',
    modalSubtitle: 'Search, filter, and manage all your reading sessions.',
    closeAria: 'Close reading sessions history',
    searchLabel: 'Search book or author',
    searchPlaceholder: 'Title or author...',
    yearLabel: 'Year',
    allYearsOption: 'All years',
    dateFromLabel: 'From',
    dateToLabel: 'To',
    clearFiltersAction: 'Clear filters',
    summarySessions: 'Sessions',
    summaryPages: 'Pages',
    summaryDuration: 'Time',
    unknownBook: 'Unknown book',
    pagesBadge: 'pages',
    audiobookBadge: 'Audiobook',
    minutesUnit: 'min',
    hoursUnit: 'h',
    editAction: 'Edit',
    editAriaPrefix: 'Edit session for',
    openBookAriaPrefix: 'Open book',
    deleteAction: 'Delete',
    deleteAriaPrefix: 'Delete session for',
    loadMoreAction: 'Load more sessions',
    showingCount: 'Showing {shown} of {total}',
    emptyTitle: 'No reading sessions logged yet',
    emptyDescription: 'Once you log pages read, they will appear here.',
    emptyFilteredTitle: 'No sessions match these filters',
    emptyFilteredDescription: 'Try adjusting your search, year, or date range.',
  },
};
