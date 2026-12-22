export interface BooksCatalogI18n {
  books: {
    title: string;
    subtitle: string;
    listAria: string;
    noFormat: string;
    pagesUnit: string;
    noRating: string;
    logAction: string;
    logReadingAria: string;
    viewDetails: string;
    edit: string;
    delete: string;
    emptyState: string;
    confirmDeleteBookTitle: string;
    confirmDeleteBook: string;
    confirmDeleteLogTitle: string;
    confirmDeleteLog: string;
    confirmDeleteLogUnknownBook: string;
    persistenceError: string;
    lentBadge: string;
    lentBadgeAria: string;
  };
  catalog: {
    toolbarAria: string;
    searchPlaceholder: string;
    searchAria: string;
    clearSearchAria: string;
    viewModeGroupAria: string;
    sortLabel: string;
    statusFilterAria: string;
    viewModes: {
      grid: string;
      detailed: string;
      compact: string;
    };
    sortOptions: {
      recent: string;
      titleAsc: string;
      titleDesc: string;
      authorAsc: string;
      ratingDesc: string;
      progressDesc: string;
      pagesDesc: string;
    };
    statusChips: {
      all: string;
      reading: string;
      pending: string;
      completed: string;
      abandoned: string;
      discarded: string;
    };
    filterButton: string;
    filterButtonAria: string;
    activeFiltersBadgeAria: string;
    resultsCount: string;
    resultsCountSingle: string;
    emptyState: {
      title: string;
      description: string;
      resetAction: string;
    };
    drawer: {
      formatTitle: string;
      formatAll: string;
      ratingTitle: string;
      ratingAll: string;
    };
    advancedModal: {
      title: string;
      closeAria: string;
      formatTitle: string;
      formatAll: string;
      ratingTitle: string;
      ratingAny: string;
      genresTitle: string;
      genresAll: string;
      genresSearchPlaceholder: string;
      genresSearchAria: string;
      genresNoMatch: string;
      genresShowAll: string;
      genresShowLess: string;
      genresModeGrouped: string;
      genresModeRaw: string;
      subgenresTitle: string;
      sagaScopeTitle: string;
      sagaScopeAll: string;
      sagaScopeInSaga: string;
      sagaScopeStandalone: string;
      seriesSelectLabel: string;
      seriesSelectAll: string;
      coverAndDataTitle: string;
      coverAll: string;
      coverHasCover: string;
      coverMissingCover: string;
      metadataLabel: string;
      metadataAll: string;
      metadataMissingIsbn: string;
      metadataMissingPublisher: string;
      metadataMissingYear: string;
      metadataMissingPages: string;
      metadataUnrated: string;
      metadataHasNotes: string;
      yearsTitle: string;
      pubYearFromLabel: string;
      pubYearToLabel: string;
      readingYearLabel: string;
      readingYearAll: string;
      pagesAndPublisherTitle: string;
      pagesMinLabel: string;
      pagesMaxLabel: string;
      pagesUnder200: string;
      pages200To400: string;
      pages400To600: string;
      pagesOver600: string;
      publisherLabel: string;
      publisherAll: string;
      shelvesTitle: string;
      shelvesAll: string;
      lentOnlyLabel: string;
      lentOnlyHint: string;
      clearAll: string;
      showResults: string;
      showResultsSingle: string;
    };
    activeChips: {
      barAria: string;
      removeAria: string;
      clearAll: string;
      formatPrefix: string;
      ratingPrefix: string;
      genrePrefix: string;
      seriesPrefix: string;
      publisherPrefix: string;
      pubYearPrefix: string;
      readingYearPrefix: string;
      pagesPrefix: string;
      shelfPrefix: string;
      lentOnlyLabel: string;
    };
    bulk: {
      selectButton: string;
      selectButtonAria: string;
      doneButton: string;
      doneButtonAria: string;
      barAria: string;
      selectedCount: string;
      selectedCountSingle: string;
      selectAllVisible: string;
      clearSelection: string;
      selectBookAria: string;
      deselectBookAria: string;
      statusAction: string;
      genreAction: string;
      genreInputLabel: string;
      genrePlaceholder: string;
      genreApply: string;
      sagaAction: string;
      sagaSelectLabel: string;
      sagaInputLabel: string;
      sagaPlaceholder: string;
      sagaApply: string;
      sagaClear: string;
      shelfAction: string;
      shelfInputLabel: string;
      shelfPlaceholder: string;
      shelfApply: string;
      deleteAction: string;
      confirmDeleteTitle: string;
      confirmDeleteMessage: string;
      updatedToast: string;
      deletedToast: string;
    };
    shelvesStrip: {
      stripAria: string;
      label: string;
      allShelves: string;
      clearShelvesAria: string;
      manageShelves: string;
    };
    shelvesModal: {
      title: string;
      subtitle: string;
      closeAria: string;
      emptyTitle: string;
      emptyHint: string;
      bookCountSingular: string;
      bookCountPlural: string;
      filterAction: string;
      filterAria: string;
      renameAria: string;
      renameInputAria: string;
      renamePlaceholder: string;
      saveRenameAria: string;
      cancelRenameAria: string;
      renameEmptyError: string;
      removeAria: string;
      confirmRemoveTitle: string;
      confirmRemoveMessage: string;
      renamedToast: string;
      removedToast: string;
    };
  };
}

export const ES_BOOKS_CATALOG: BooksCatalogI18n = {
  books: {
    title: 'Biblioteca',
    subtitle: 'Gestiona tus libros y registra tu progreso.',
    listAria: 'Lista de libros',
    noFormat: 'Sin formato',
    pagesUnit: 'págs.',
    noRating: 'Sin valoración',
    logAction: 'Registrar',
    logReadingAria: 'Registrar lectura de',
    viewDetails: 'Ver detalles',
    edit: 'Editar',
    delete: 'Eliminar',
    emptyState: 'No hay libros todavía.',
    persistenceError: 'No se pudo guardar en el almacenamiento local (cuota excedida o bloqueado).',
    lentBadge: 'Prestado',
    lentBadgeAria: 'Libro prestado a',
    confirmDeleteBookTitle: 'Eliminar libro',
    confirmDeleteBook:
      '¿Estás seguro de que deseas eliminar este libro? Se conservarán sus lecturas asociadas.',
    confirmDeleteLogTitle: 'Eliminar sesión de lectura',
    confirmDeleteLog: '¿Deseas borrar este registro de lectura?',
    confirmDeleteLogUnknownBook: 'Sesión de lectura',
  },
  catalog: {
    toolbarAria: 'Controles del catálogo de libros',
    searchPlaceholder: 'Buscar por título, autor o saga...',
    searchAria: 'Buscar en la biblioteca',
    clearSearchAria: 'Limpiar búsqueda',
    viewModeGroupAria: 'Selector de tipo de vista',
    sortLabel: 'Ordenar libros',
    statusFilterAria: 'Filtro por estado de lectura',
    viewModes: {
      grid: 'Vista de cuadrícula',
      detailed: 'Vista detallada',
      compact: 'Vista compacta',
    },
    sortOptions: {
      recent: 'Recientes',
      titleAsc: 'Título (A-Z)',
      titleDesc: 'Título (Z-A)',
      authorAsc: 'Autor (A-Z)',
      ratingDesc: 'Mayor valoración',
      progressDesc: 'Mayor progreso',
      pagesDesc: 'Número de páginas',
    },
    statusChips: {
      all: 'Todos',
      reading: 'Leyendo',
      pending: 'Por leer',
      completed: 'Completados',
      abandoned: 'Abandonados',
      discarded: 'Descartados',
    },
    filterButton: 'Filtros',
    filterButtonAria: 'Abrir filtros avanzados',
    activeFiltersBadgeAria: 'filtros activos',
    resultsCount: 'Mostrando {count} de {total} libros',
    resultsCountSingle: 'Mostrando 1 libro',
    emptyState: {
      title: 'No se encontraron libros',
      description:
        'No hay libros que coincidan con los criterios de búsqueda y filtros seleccionados.',
      resetAction: 'Restablecer filtros',
    },
    drawer: {
      formatTitle: 'Formato',
      formatAll: 'Todos los formatos',
      ratingTitle: 'Valoración mínima',
      ratingAll: 'Todas las valoraciones',
    },
    advancedModal: {
      title: 'Filtros avanzados',
      closeAria: 'Cerrar filtros avanzados',
      formatTitle: 'Formato',
      formatAll: 'Todos',
      ratingTitle: 'Valoración mínima',
      ratingAny: 'Cualquiera',
      genresTitle: 'Géneros y etiquetas',
      genresAll: 'Todos',
      genresSearchPlaceholder: 'Buscar género...',
      genresSearchAria: 'Buscar género o etiqueta',
      genresNoMatch: 'No hay géneros que coincidan',
      genresShowAll: 'Ver todos ({count})',
      genresShowLess: 'Mostrar menos',
      genresModeGrouped: 'Agrupados',
      genresModeRaw: 'Todas las etiquetas',
      subgenresTitle: 'Subgéneros',
      sagaScopeTitle: 'Pertenencia a saga',
      sagaScopeAll: 'Todos',
      sagaScopeInSaga: 'En saga',
      sagaScopeStandalone: 'Independientes',
      seriesSelectLabel: 'Saga específica',
      seriesSelectAll: 'Todas las sagas',
      coverAndDataTitle: 'Portada y completitud de datos',
      coverAll: 'Todas',
      coverHasCover: 'Con portada',
      coverMissingCover: 'Sin portada',
      metadataLabel: 'Estado de metadatos',
      metadataAll: 'Todos los libros',
      metadataMissingIsbn: 'Sin ISBN',
      metadataMissingPublisher: 'Sin editorial',
      metadataMissingYear: 'Sin año de publicación',
      metadataMissingPages: 'Sin número de páginas',
      metadataUnrated: 'Sin valoración',
      metadataHasNotes: 'Con notas',
      yearsTitle: 'Año de publicación y lectura',
      pubYearFromLabel: 'Publicación desde',
      pubYearToLabel: 'Publicación hasta',
      readingYearLabel: 'Año de lectura',
      readingYearAll: 'Cualquier año',
      pagesAndPublisherTitle: 'Extensión y editorial',
      pagesMinLabel: 'Páginas mín.',
      pagesMaxLabel: 'Páginas máx.',
      pagesUnder200: '< 200',
      pages200To400: '200–400',
      pages400To600: '400–600',
      pagesOver600: '600+',
      publisherLabel: 'Editorial',
      publisherAll: 'Todas las editoriales',
      shelvesTitle: 'Estanterías personalizadas',
      shelvesAll: 'Todas',
      lentOnlyLabel: 'Solo prestados actualmente',
      lentOnlyHint: 'Muestra libros con un préstamo físico activo.',
      clearAll: 'Limpiar todo',
      showResults: 'Ver {count} libros',
      showResultsSingle: 'Ver 1 libro',
    },
    activeChips: {
      barAria: 'Filtros activos',
      removeAria: 'Quitar filtro {label}',
      clearAll: 'Limpiar todo',
      formatPrefix: 'Formato',
      ratingPrefix: 'Valoración',
      genrePrefix: 'Género',
      seriesPrefix: 'Saga',
      publisherPrefix: 'Editorial',
      pubYearPrefix: 'Publicación',
      readingYearPrefix: 'Año lectura',
      pagesPrefix: 'Páginas',
      shelfPrefix: 'Estantería',
      lentOnlyLabel: 'Prestados',
    },
    bulk: {
      selectButton: 'Seleccionar',
      selectButtonAria: 'Activar modo de selección múltiple',
      doneButton: 'Listo',
      doneButtonAria: 'Salir del modo de selección múltiple',
      barAria: 'Acciones en lote sobre libros seleccionados',
      selectedCount: '{count} seleccionados',
      selectedCountSingle: '1 seleccionado',
      selectAllVisible: 'Sel. visibles ({count})',
      clearSelection: 'Deseleccionar',
      selectBookAria: 'Seleccionar libro',
      deselectBookAria: 'Deseleccionar libro',
      statusAction: 'Estado',
      genreAction: 'Género',
      genreInputLabel: 'Añadir género o etiqueta',
      genrePlaceholder: 'Ej. Fantasía, Pendiente...',
      genreApply: 'Añadir',
      sagaAction: 'Saga',
      sagaSelectLabel: 'Seleccionar saga existente',
      sagaInputLabel: 'O escribir nombre de saga',
      sagaPlaceholder: 'Nombre de la saga...',
      sagaApply: 'Asignar',
      sagaClear: 'Quitar saga',
      shelfAction: 'Estantería',
      shelfInputLabel: 'Asignar a estantería',
      shelfPlaceholder: 'Ej. Favoritos, Firmados...',
      shelfApply: 'Asignar',
      deleteAction: 'Eliminar',
      confirmDeleteTitle: 'Eliminar libros seleccionados',
      confirmDeleteMessage:
        '¿Seguro que quieres eliminar {count} libros seleccionados? Se borrarán también sus sesiones de lectura, portadas, eBooks y anotaciones.',
      updatedToast: '{count} libros actualizados',
      deletedToast: '{count} libros eliminados',
    },
    shelvesStrip: {
      stripAria: 'Filtro rápido por estanterías',
      label: 'Estanterías',
      allShelves: 'Todas',
      clearShelvesAria: 'Mostrar todas las estanterías',
      manageShelves: 'Gestionar',
    },
    shelvesModal: {
      title: 'Gestionar estanterías',
      subtitle: 'Filtra, renombra o elimina etiquetas de estantería en toda tu biblioteca.',
      closeAria: 'Cerrar gestor de estanterías',
      emptyTitle: 'No hay estanterías todavía',
      emptyHint:
        'Asigna estanterías al editar un libro o desde las acciones en lote para organizar tu biblioteca.',
      bookCountSingular: '1 libro',
      bookCountPlural: '{count} libros',
      filterAction: 'Filtrar',
      filterAria: 'Filtrar catálogo por «{name}»',
      renameAria: 'Renombrar estantería «{name}»',
      renameInputAria: 'Nuevo nombre de estantería',
      renamePlaceholder: 'Nombre de la estantería...',
      saveRenameAria: 'Guardar nuevo nombre',
      cancelRenameAria: 'Cancelar renombrado',
      renameEmptyError: 'El nombre de la estantería no puede estar vacío.',
      removeAria: 'Eliminar estantería «{name}»',
      confirmRemoveTitle: 'Eliminar estantería',
      confirmRemoveMessage:
        'Se quitará la etiqueta «{name}» de {count} libros. Tus libros no se eliminarán.',
      renamedToast: 'Estantería «{old}» renombrada a «{next}» ({count} libros)',
      removedToast: 'Estantería «{name}» eliminada de {count} libros',
    },
  },
};
