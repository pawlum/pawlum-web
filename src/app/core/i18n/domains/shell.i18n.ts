export interface ShellI18n {
  crossFeature: {
    readNowAction: string;
    readNowAria: string;
    openAuthorAria: string;
    volumeShort: string;
    publicationStatus: { ongoing: string; completed: string; hiatus: string };
  };
  nav: {
    home: string;
    books: string;
    series: string;
    stats: string;
    explore: string;
    settings: string;
    about: string;
    github: string;
    addBook: string;
    createBookAria: string;
    collapseSidebar: string;
    expandSidebar: string;
    lightTheme: string;
    darkTheme: string;
    switchToLight: string;
    switchToDark: string;
    mainMenuAria: string;
    bottomNavAria: string;
    dockPosition: string;
    dockLeft: string;
    dockRight: string;
    dockTop: string;
    dockBottom: string;
    dockDragHint: string;
    quickDockAria: string;
    moreMenuAria: string;
    moveDockTop: string;
    moveDockBottom: string;
  };
  topHeader: {
    ariaLabel: string;
    searchPlaceholder: string;
    searchAria: string;
    streakAria: string;
    streakDays: string;
    streakStartHint: string;
    streakStartAria: string;
    streakModalCloseAria: string;
    streakViewStats: string;
    streakReadTag: string;
    addBook: string;
    addBookAria: string;
  };
  status: {
    pending: string;
    reading: string;
    completed: string;
    abandoned: string;
    discarded: string;
  };
  common: {
    save: string;
    saving: string;
    cancel: string;
    close: string;
  };
  confirmDialog: {
    confirm: string;
    cancel: string;
    delete: string;
    dontAskAgainMinor: string;
    entityPreviewFallbackAlt: string;
  };
  skipToMain: string;
  routeTitles: {
    dashboard: string;
    books: string;
    series: string;
    stats: string;
    explore: string;
    settings: string;
    about: string;
    reader: string;
    listen: string;
  };
  network: {
    browserOfflineTitle: string;
    browserOfflineNotice: string;
  };
  pwaUpdate: {
    title: string;
    message: string;
    reloadAction: string;
    reloadingAction: string;
    dismissAria: string;
  };
  readingFamiliar: {
    regionAria: string;
    companionTitle: string;
    expandAria: string;
    collapseAria: string;
    closeAria: string;
    todaySummary: string;
    todayMinutesOnly: string;
    todayPagesOnly: string;
    continuingBook: string;
    emptyPrompt: string;
    celebratingLabel: string;
    moodSleeping: string;
    moodReading: string;
    moodCelebrating: string;
  };
  toast: {
    undoAction: string;
    redoAction: string;
    undoneToast: string;
    redoneToast: string;
    bookDeleted: string;
    readingLogDeleted: string;
  };
  undo: {
    undoLabel: string;
    redoLabel: string;
    undoAria: string;
    redoAria: string;
    undoWithActionAria: string;
    redoWithActionAria: string;
    bookAdded: string;
    booksAddedMany: string;
    bookUpdated: string;
    bookDeleted: string;
    booksDeletedMany: string;
    shelfRenamed: string;
    shelfRemoved: string;
    rereadStarted: string;
    bookLent: string;
    bookReturned: string;
    readingLogAdded: string;
    readingLogUpdated: string;
    readingLogDeleted: string;
    annotationAdded: string;
    annotationUpdated: string;
    annotationDeleted: string;
    seriesUpdated: string;
    readerProgressPages: string;
    readerProgressPercent: string;
  };
  commandPalette: {
    dialogAria: string;
    searchPlaceholder: string;
    searchAria: string;
    emptyTitle: string;
    emptyHint: string;
    sectionBooks: string;
    sectionSeries: string;
    sectionRoutes: string;
    sectionSettings: string;
    sectionShortcuts: string;
    shortcutsTitle: string;
    shortcutsSubtitle: string;
    backToSearch: string;
    shortcutCommandPalette: string;
    shortcutUndo: string;
    shortcutRedo: string;
    shortcutNewBook: string;
    shortcutSearchCatalog: string;
    shortcutHelp: string;
    shortcutEscape: string;
    navigateHint: string;
    selectHint: string;
    closeHint: string;
  };
}

export const ES_SHELL: ShellI18n = {
  crossFeature: {
    readNowAction: 'Leer ahora',
    readNowAria: 'Abrir libro en el lector integrado',
    openAuthorAria: 'Ver ficha de {author}',
    volumeShort: 'Vol.',
    publicationStatus: { ongoing: 'En publicación', completed: 'Finalizada', hiatus: 'En pausa' },
  },
  nav: {
    home: 'Inicio',
    books: 'Libros',
    series: 'Sagas',
    stats: 'Stats',
    explore: 'Explorar',
    settings: 'Ajustes',
    about: 'Acerca de',
    github: 'GitHub',
    addBook: 'Añadir libro',
    createBookAria: 'Crear nuevo libro',
    collapseSidebar: 'Contraer barra lateral',
    expandSidebar: 'Expandir barra lateral',
    lightTheme: 'Tema claro',
    darkTheme: 'Tema oscuro',
    switchToLight: 'Cambiar a tema claro',
    switchToDark: 'Cambiar a tema oscuro',
    mainMenuAria: 'Menú principal',
    bottomNavAria: 'Navegación inferior',
    dockPosition: 'Posición del dock',
    dockLeft: 'Izquierda',
    dockRight: 'Derecha',
    dockTop: 'Arriba',
    dockBottom: 'Abajo',
    dockDragHint: 'Arrastra para acoplar el dock',
    quickDockAria: 'Cambiar posición del dock',
    moreMenuAria: 'Más opciones de navegación',
    moveDockTop: 'Mover arriba',
    moveDockBottom: 'Mover abajo',
  },
  topHeader: {
    ariaLabel: 'Barra superior de acciones rápidas',
    searchPlaceholder: 'Buscar libros, autores, sagas...',
    searchAria: 'Abrir búsqueda global',
    streakAria: 'Racha de lectura: {days} días. Ver detalle de racha',
    streakDays: '{days} d',
    streakStartHint: 'Racha',
    streakStartAria: 'Sin racha activa. Ver detalle de racha',
    streakModalCloseAria: 'Cerrar modal de racha de lectura',
    streakViewStats: 'Ver estadísticas',
    streakReadTag: 'Leído',
    addBook: 'Añadir libro',
    addBookAria: 'Crear nuevo libro',
  },
  status: {
    pending: 'Por leer',
    reading: 'Leyendo',
    completed: 'Completado',
    abandoned: 'Abandonado',
    discarded: 'Descartado',
  },
  common: {
    save: 'Guardar',
    saving: 'Guardando...',
    cancel: 'Cancelar',
    close: 'Cerrar',
  },
  confirmDialog: {
    confirm: 'Confirmar',
    cancel: 'Cancelar',
    delete: 'Eliminar',
    dontAskAgainMinor: 'No volver a preguntar para esta acción',
    entityPreviewFallbackAlt: 'Portada del elemento',
  },
  skipToMain: 'Saltar al contenido principal',
  routeTitles: {
    dashboard: 'Inicio',
    books: 'Biblioteca',
    series: 'Sagas',
    stats: 'Estadísticas',
    explore: 'Explorar',
    settings: 'Ajustes',
    about: 'Acerca de',
    reader: 'Lector',
    listen: 'Audiolibro',
  },
  network: {
    browserOfflineTitle: 'Sin conexión a internet',
    browserOfflineNotice:
      'Tu navegador está sin conexión. Los metadatos y portadas online no se pueden consultar ahora, pero tu biblioteca local sigue funcionando con normalidad.',
  },
  pwaUpdate: {
    title: 'Nueva versión disponible',
    message: 'Hay una actualización de Pawlum lista para cargar.',
    reloadAction: 'Actualizar ahora',
    reloadingAction: 'Actualizando...',
    dismissAria: 'Descartar aviso de actualización',
  },
  readingFamiliar: {
    regionAria: 'Compañero de lectura',
    companionTitle: 'Compañero de lectura',
    expandAria: 'Mostrar compañero de lectura',
    collapseAria: 'Minimizar compañero de lectura',
    closeAria: 'Cerrar tarjeta del compañero de lectura',
    todaySummary: 'Hoy: {minutes} min · {pages} págs.',
    todayMinutesOnly: 'Hoy: {minutes} min',
    todayPagesOnly: 'Hoy: {pages} págs.',
    continuingBook: 'Continuando: {title}',
    emptyPrompt: '¿Leemos unas páginas hoy?',
    celebratingLabel: 'Buen ritmo hoy',
    moodSleeping: 'Descansando',
    moodReading: 'Leyendo contigo',
    moodCelebrating: 'Jugando con el ovillo',
  },
  toast: {
    undoAction: 'Deshacer',
    redoAction: 'Rehacer',
    undoneToast: 'Deshecho: {action}',
    redoneToast: 'Rehecho: {action}',
    bookDeleted: 'Libro eliminado',
    readingLogDeleted: 'Sesión de lectura eliminada',
  },
  undo: {
    undoLabel: 'Deshacer',
    redoLabel: 'Rehacer',
    undoAria: 'Deshacer última acción',
    redoAria: 'Rehacer acción',
    undoWithActionAria: 'Deshacer: {action}',
    redoWithActionAria: 'Rehacer: {action}',
    bookAdded: 'Añadir «{title}»',
    booksAddedMany: 'Añadir {count} libros',
    bookUpdated: 'Editar «{title}»',
    bookDeleted: 'Eliminar «{title}»',
    booksDeletedMany: 'Eliminar {count} libros',
    shelfRenamed: 'Renombrar estantería «{old}» a «{next}»',
    shelfRemoved: 'Eliminar estantería «{name}»',
    rereadStarted: 'Iniciar relectura de «{title}»',
    bookLent: 'Prestar «{title}»',
    bookReturned: 'Devolver «{title}»',
    readingLogAdded: 'Añadir sesión (+{pages} págs.)',
    readingLogUpdated: 'Editar sesión de lectura',
    readingLogDeleted: 'Eliminar sesión ({pages} págs.)',
    annotationAdded: 'Añadir anotación',
    annotationUpdated: 'Editar anotación',
    annotationDeleted: 'Eliminar anotación',
    seriesUpdated: 'Editar saga «{name}»',
    readerProgressPages: 'Avance en eBook (pág. {from} → {to})',
    readerProgressPercent: 'Avance en eBook ({from}% → {to}%)',
  },
  commandPalette: {
    dialogAria: 'Paleta de comandos y atajos de teclado',
    searchPlaceholder: 'Buscar libros, sagas, rutas o ajustes...',
    searchAria: 'Buscar en la paleta de comandos',
    emptyTitle: 'Sin resultados',
    emptyHint: 'Prueba con el título de un libro, una saga, una sección o un ajuste.',
    sectionBooks: 'Libros',
    sectionSeries: 'Sagas',
    sectionRoutes: 'Navegación',
    sectionSettings: 'Ajustes',
    sectionShortcuts: 'Atajos de teclado',
    shortcutsTitle: 'Atajos de teclado',
    shortcutsSubtitle: 'Disponibles fuera de campos de texto, modales y el lector.',
    backToSearch: 'Volver al buscador',
    shortcutCommandPalette: 'Abrir o cerrar la paleta de comandos',
    shortcutUndo: 'Deshacer la última operación',
    shortcutRedo: 'Rehacer la operación deshecha',
    shortcutNewBook: 'Crear un nuevo libro',
    shortcutSearchCatalog: 'Ir al catálogo y enfocar el buscador',
    shortcutHelp: 'Mostrar esta guía de atajos',
    shortcutEscape: 'Cerrar paleta o diálogo activo',
    navigateHint: 'Navegar',
    selectHint: 'Abrir',
    closeHint: 'Cerrar',
  },
};
