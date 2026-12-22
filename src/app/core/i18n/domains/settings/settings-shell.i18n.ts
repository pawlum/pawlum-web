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
    themeSystem: string;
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
    defaultViewLabel: string;
    viewGrid: string;
    viewDetailed: string;
    viewCompact: string;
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
    themeLabel: 'Tema visual',
    themeLight: 'Claro',
    themeDark: 'Oscuro',
    themeSystem: 'Sistema',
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
    defaultViewLabel: 'Vista del catálogo',
    viewGrid: 'Cuadrícula',
    viewDetailed: 'Detallada',
    viewCompact: 'Compacta',
  },
};
