export interface ExploreI18n {
  explore: {
    subtitle: string;
    languageScope: {
      label: string;
      app: string;
      es: string;
      en: string;
      global: string;
    };
    actions: {
      refresh: string;
      refreshing: string;
      preferences: string;
      clearSearch: string;
      closeAuthor: string;
      expandTop50: string;
      collapseTop10: string;
      allGenres: string;
      privacySettings: string;
      viewAll: string;
      showLess: string;
    };
    search: {
      label: string;
      placeholder: string;
      modeLabel: string;
      modeAll: string;
      modeBooks: string;
      modeAuthors: string;
      yourAuthors: string;
      authorBooksCountAria: string;
      offlineDisabled: string;
      resultsTitle: string;
      booksHeading: string;
      authorsHeading: string;
      emptyResults: string;
      searching: string;
      error: string;
    };
    sections: {
      forYou: {
        title: string;
        subtitle: string;
        reasonAuthor: string;
        reasonGenre: string;
        empty: string;
      };
      newReleases: {
        title: string;
        subtitle: string;
        empty: string;
      };
      trending: {
        title: string;
        subtitleTop10: string;
        subtitleTop50: string;
        empty: string;
      };
    };
    authorPanel: {
      title: string;
      worksCount: string;
      loading: string;
      empty: string;
      offlineHint: string;
    };
    authorModal: {
      close: string;
      bornPrefix: string;
      bioHeading: string;
      readMore: string;
      readLess: string;
      genresLabel: string;
      bibliographyHeading: string;
      localBooksHeading: string;
      loadingProfile: string;
      offlineHint: string;
      emptyWorks: string;
      openAuthorAria: string;
      inLibraryBadge: string;
    };
    card: {
      inLibrary: string;
      viewBook: string;
      viewAuthor: string;
      noCover: string;
      pagesShort: string;
    };
    status: {
      lastUpdated: string;
      offlineCached: string;
      offlineEmptyTitle: string;
      offlineEmptyBody: string;
      loading: string;
    };
    preview: {
      close: string;
      noCover: string;
      enriching: string;
      offlineNotice: string;
      year: string;
      pages: string;
      publisher: string;
      isbn: string;
      genres: string;
      synopsis: string;
      showMoreSynopsis: string;
      showLessSynopsis: string;
      noSynopsis: string;
      addToPending: string;
      quickAddLabel: string;
      adding: string;
      addedToast: string;
      addError: string;
      editDetails: string;
      inLibraryLabel: string;
      openInLibrary: string;
      reconsiderAndOpen: string;
      discardReasonPrefix: string;
    };
  };
}

export const ES_EXPLORE: ExploreI18n = {
  explore: {
    subtitle: 'Busca libros y autores sin salir de Pawlum y descubre nuevas lecturas.',
    languageScope: {
      label: 'Idioma de descubrimiento',
      app: 'Mi idioma',
      es: 'Español',
      en: 'English',
      global: 'Global',
    },
    actions: {
      refresh: 'Actualizar',
      refreshing: 'Actualizando...',
      preferences: 'Ajustes de Explorar',
      clearSearch: 'Limpiar búsqueda',
      closeAuthor: 'Cerrar autor',
      expandTop50: 'Ver Top 50',
      collapseTop10: 'Mostrar Top 10',
      allGenres: 'Todos',
      privacySettings: 'Abrir Privacidad',
      viewAll: 'Ver todos',
      showLess: 'Mostrar menos',
    },
    search: {
      label: 'Buscar libros o autores',
      placeholder: 'Buscar por título, autor o ISBN...',
      modeLabel: 'Tipo de búsqueda',
      modeAll: 'Todo',
      modeBooks: 'Libros',
      modeAuthors: 'Autores',
      yourAuthors: 'Tus autores',
      authorBooksCountAria: '{author} ({count} libros en tu biblioteca)',
      offlineDisabled: 'Búsqueda en vivo desactivada en modo sin conexión.',
      resultsTitle: 'Resultados de búsqueda',
      booksHeading: 'Libros',
      authorsHeading: 'Autores',
      emptyResults: 'No encontramos coincidencias para esta búsqueda.',
      searching: 'Buscando en catálogos externos...',
      error: 'No se pudo completar la búsqueda. Inténtalo de nuevo.',
    },
    sections: {
      forYou: {
        title: 'Para ti',
        subtitle: 'Selección local basada en tu biblioteca, sin telemetría.',
        reasonAuthor: 'Por leer',
        reasonGenre: 'Porque te gusta {seed}',
        empty: 'No hay recomendaciones nuevas disponibles todavía.',
      },
      newReleases: {
        title: 'Novedades',
        subtitle: 'Publicaciones recientes en el idioma seleccionado.',
        empty: 'No hay novedades guardadas todavía.',
      },
      trending: {
        title: 'Tendencias',
        subtitleTop10: 'Los 10 títulos más populares ahora mismo.',
        subtitleTop50: 'Los 50 títulos más populares ahora mismo.',
        empty: 'No hay tendencias guardadas todavía.',
      },
    },
    authorPanel: {
      title: 'Bibliografía de',
      worksCount: '{count} obras',
      loading: 'Cargando obras del autor...',
      empty: 'No se encontraron obras para este autor.',
      offlineHint: 'Conéctate para cargar la bibliografía completa del autor.',
    },
    authorModal: {
      close: 'Cerrar ficha de autor',
      bornPrefix: 'Nac.',
      bioHeading: 'Biografía',
      readMore: 'Leer más',
      readLess: 'Leer menos',
      genresLabel: 'Géneros destacados',
      bibliographyHeading: 'Bibliografía',
      localBooksHeading: 'En tu biblioteca',
      loadingProfile: 'Cargando perfil del autor...',
      offlineHint: 'Modo sin conexión: se muestran solo los datos guardados y tus libros locales.',
      emptyWorks: 'No se encontraron obras adicionales para este autor.',
      openAuthorAria: 'Ver ficha de {author}',
      inLibraryBadge: 'En biblioteca',
    },
    card: {
      inLibrary: 'En biblioteca',
      viewBook: 'Inspeccionar {title}',
      viewAuthor: 'Ver obras de {author}',
      noCover: 'Sin portada',
      pagesShort: '{pages} págs.',
    },
    status: {
      lastUpdated: 'Actualizado',
      offlineCached: 'Sin conexión · Mostrando datos guardados en caché.',
      offlineEmptyTitle: 'Explorar requiere conexión para nuevas consultas',
      offlineEmptyBody: 'Activa la conexión o revisa el modo sin conexión en Ajustes.',
      loading: 'Cargando catálogo...',
    },
    preview: {
      close: 'Cerrar vista previa',
      noCover: 'Sin portada',
      enriching: 'Completando ficha del libro...',
      offlineNotice: 'Modo sin conexión: se muestran solo los datos ya disponibles.',
      year: 'Año',
      pages: 'Páginas',
      publisher: 'Editorial',
      isbn: 'ISBN',
      genres: 'Géneros',
      synopsis: 'Sinopsis',
      showMoreSynopsis: 'Leer más',
      showLessSynopsis: 'Leer menos',
      noSynopsis: 'No hay sinopsis disponible para esta edición.',
      addToPending: 'Añadir a Pendientes',
      quickAddLabel: 'O añadir directamente como:',
      adding: 'Añadiendo...',
      addedToast: '«{title}» añadido como {status}.',
      addError: 'No se pudo añadir el libro a tu biblioteca.',
      editDetails: 'Editar detalles antes de añadir',
      inLibraryLabel: 'Ya está en tu biblioteca',
      openInLibrary: 'Abrir en mi biblioteca',
      reconsiderAndOpen: 'Reconsiderar y abrir',
      discardReasonPrefix: 'Motivo:',
    },
  },
};
