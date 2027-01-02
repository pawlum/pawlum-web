export interface SettingsShellI18n {
  title: string;
  subtitle: string;
  languageLabel: string;
  spanishOption: string;
  englishOption: string;
  tabs: {
    navAriaLabel: string;
    general: string;
    catalog: string;
    data: string;
    privacy: string;
    advanced: string;
  };
  search: {
    placeholder: string;
    ariaLabel: string;
    clearLabel: string;
    resultsLabel: string;
    emptyTitle: string;
    emptyDescription: string;
  };
  backupReminder: {
    title: string;
    description: string;
    exportAction: string;
    dismissAction: string;
  };
  preferences: {
    sectionTitle: string;
    sectionDescription: string;
    themeLabel: string;
    themeLight: string;
    themeDark: string;
    themeAmoled: string;
    themeSystem: string;
    themePackLabel: string;
    themePackDescription: string;
    themePackActiveBadge: string;
    themePackDefaultAccentHint: string;
    themePacks: {
      editorial: {
        name: string;
        description: string;
        fontLabel: string;
      };
      minimal: {
        name: string;
        description: string;
        fontLabel: string;
      };
      feline: {
        name: string;
        description: string;
        fontLabel: string;
      };
    };
    accentLabel: string;
    accents: {
      blue: string;
      indigo: string;
      emerald: string;
      amber: string;
      rose: string;
    };
    desktopDockLabel: string;
    mobileDockLabel: string;
    adaptiveTintLabel: string;
    adaptiveTintDescription: string;
    dashboardQuoteRecallLabel: string;
    dashboardQuoteRecallDescription: string;
    dashboardDiscoveryShelfLabel: string;
    dashboardDiscoveryShelfDescription: string;
    showTopHeaderLabel: string;
    showTopHeaderDescription: string;
    readingFamiliarLabel: string;
    readingFamiliarDescription: string;
    readingFamiliarAuto: string;
    readingFamiliarAlways: string;
    readingFamiliarHidden: string;
    keyboardShortcutsLabel: string;
    keyboardShortcutsDescription: string;
    reducedMotionLabel: string;
    reducedMotionDescription: string;
    reducedMotionSystem: string;
    reducedMotionReduce: string;
    contentWidthLabel: string;
    contentWidthDescription: string;
    contentWidthStandard: string;
    contentWidthWide: string;
    contentWidthFluid: string;
    modalDrawerSideLabel: string;
    modalDrawerSideDescription: string;
    modalDrawerSideAuto: string;
    modalDrawerSideRight: string;
    modalDrawerSideLeft: string;
    defaultViewLabel: string;
    viewGrid: string;
    viewDetailed: string;
    viewCompact: string;
  };
  backgroundTasks: {
    sectionTitle: string;
    sectionDescription: string;
    autoDismissLabel: string;
    autoDismissDescription: string;
    autoDismiss5s: string;
    autoDismiss10s: string;
    autoDismissManual: string;
    systemNotificationsLabel: string;
    systemNotificationsDescription: string;
    permissionDeniedHint: string;
    unsupportedHint: string;
  };
}

export const ES_SETTINGS_SHELL: SettingsShellI18n = {
  title: 'Ajustes',
  subtitle: 'Configura tus preferencias locales de Pawlum.',
  languageLabel: 'Idioma activo',
  spanishOption: 'Español (es)',
  englishOption: 'Inglés (en)',
  tabs: {
    navAriaLabel: 'Categorías de ajustes',
    general: 'General y apariencia',
    catalog: 'Catálogo y lectura',
    data: 'Datos y copias',
    privacy: 'Privacidad y escáner',
    advanced: 'Avanzado y sistema',
  },
  search: {
    placeholder: 'Buscar ajustes (ej. idioma, offline, cifrado, compresión)...',
    ariaLabel: 'Buscar en ajustes',
    clearLabel: 'Limpiar búsqueda',
    resultsLabel: 'Resultados de búsqueda',
    emptyTitle: 'No se encontraron ajustes',
    emptyDescription: 'Prueba con otros términos como idioma, tema, copias, offline o cifrado.',
  },
  backupReminder: {
    title: 'Recordatorio de copia de seguridad',
    description:
      'Han pasado más de 30 días desde tu última copia local o todavía no has exportado ninguna.',
    exportAction: 'Exportar copia',
    dismissAction: 'Descartar recordatorio',
  },
  preferences: {
    sectionTitle: 'Preferencias de interfaz',
    sectionDescription:
      'Personaliza el idioma, el tema visual, el color de acento, el movimiento y el dock.',
    themeLabel: 'Modo de color',
    themeLight: 'Claro',
    themeDark: 'Oscuro',
    themeAmoled: 'AMOLED puro',
    themeSystem: 'Sistema',
    themePackLabel: 'Estilo visual y tipografía',
    themePackDescription:
      'Cada estilo aplica su propia paleta, geometría y tipografía local 100% sin conexión.',
    themePackActiveBadge: 'Activo',
    themePackDefaultAccentHint: 'Recomendado',
    themePacks: {
      editorial: {
        name: 'Editorial',
        description: 'Papel cálido, serif clásico y jerarquía de revista.',
        fontLabel: 'Newsreader + Plus Jakarta Sans',
      },
      minimal: {
        name: 'Minimal',
        description: 'Líneas nítidas, radios sobrios y cero sombras.',
        fontLabel: 'Instrument Sans + IBM Plex Mono',
      },
      feline: {
        name: 'Felino',
        description: 'Pergamino acogedor, curvas suaves y acentos espresso.',
        fontLabel: 'Fraunces + Plus Jakarta Sans',
      },
    },
    accentLabel: 'Color de acento',
    accents: {
      blue: 'Azul clásico',
      indigo: 'Índigo',
      emerald: 'Esmeralda',
      amber: 'Ámbar editorial',
      rose: 'Terracota',
    },
    desktopDockLabel: 'Dock en escritorio',
    mobileDockLabel: 'Dock en móvil',
    adaptiveTintLabel: 'Tinte adaptativo por portada',
    adaptiveTintDescription:
      'Aplica un sutil halo cromático (--book-tint) extraído de cada portada en tarjetas y sagas.',
    dashboardQuoteRecallLabel: 'Recuerdo de citas y notas en Inicio',
    dashboardQuoteRecallDescription:
      'Muestra una tarjeta aleatoria en el panel principal cuando tienes citas, notas o marcadores guardados.',
    dashboardDiscoveryShelfLabel: 'Estantería de descubrimientos en Inicio',
    dashboardDiscoveryShelfDescription:
      'Muestra una estantería inferior con recomendaciones locales o libros pendientes de tu biblioteca.',
    showTopHeaderLabel: 'Barra superior de acciones rápidas',
    showTopHeaderDescription:
      'Muestra búsqueda rápida, racha actual y el botón de añadir libro en Inicio, Biblioteca, Sagas, Explorar y Stats.',
    readingFamiliarLabel: 'Mascota compañera de lectura',
    readingFamiliarDescription:
      'Muestra un discreto gato naranja en todos los temas con tu resumen diario real. Se oculta siempre dentro del lector.',
    readingFamiliarAuto: 'Automático (Todos los temas)',
    readingFamiliarAlways: 'Siempre visible',
    readingFamiliarHidden: 'Oculto',
    keyboardShortcutsLabel: 'Atajos de teclado y paleta de comandos',
    keyboardShortcutsDescription:
      'Habilita Ctrl/Cmd+K para buscar y atajos rápidos (N, /, ?) fuera de campos de texto.',
    reducedMotionLabel: 'Movimiento y animaciones',
    reducedMotionDescription:
      'Reduce las transiciones y animaciones de la interfaz o sigue la preferencia del sistema.',
    reducedMotionSystem: 'Sistema',
    reducedMotionReduce: 'Reducido',
    contentWidthLabel: 'Ancho del contenido',
    contentWidthDescription:
      'Ajusta el ancho máximo del espacio de trabajo en monitores grandes y ultrapanorámicos.',
    contentWidthStandard: 'Estándar',
    contentWidthWide: 'Amplio',
    contentWidthFluid: 'Fluido',
    modalDrawerSideLabel: 'Lado de los paneles laterales',
    modalDrawerSideDescription:
      'Automático abre los paneles grandes (libro, formulario, saga) en el lado opuesto al dock lateral en escritorio.',
    modalDrawerSideAuto: 'Automático',
    modalDrawerSideRight: 'Derecha',
    modalDrawerSideLeft: 'Izquierda',
    defaultViewLabel: 'Vista del catálogo',
    viewGrid: 'Cuadrícula',
    viewDetailed: 'Detallada',
    viewCompact: 'Compacta',
  },
  backgroundTasks: {
    sectionTitle: 'Notificaciones de tareas en segundo plano',
    sectionDescription:
      'Controla cuánto permanecen visibles las tareas completadas y los avisos opcionales del sistema.',
    autoDismissLabel: 'Ocultar tareas completadas automáticamente',
    autoDismissDescription:
      'Las tareas con error permanecen fijadas hasta que las descartes o reintentes.',
    autoDismiss5s: 'Después de 5 segundos',
    autoDismiss10s: 'Después de 10 segundos',
    autoDismissManual: 'Manual (no ocultar)',
    systemNotificationsLabel: 'Notificaciones del sistema en segundo plano',
    systemNotificationsDescription:
      'Envía un aviso nativo solo cuando la pestaña está oculta y una tarea termina o falla.',
    permissionDeniedHint:
      'El navegador bloqueó el permiso de notificaciones. Actívalo en la configuración del sitio para usar esta opción.',
    unsupportedHint: 'Este navegador no admite notificaciones del sistema.',
  },
};
