export interface SettingsCatalogI18n {
  catalogReading: {
    displayCardTitle: string;
    displayCardDescription: string;
    defaultViewLabel: string;
    viewGrid: string;
    viewDetailed: string;
    viewCompact: string;
    defaultSortLabel: string;
    showCardActionsLabel: string;
    showCardActionsDescription: string;
    showCardProgressLabel: string;
    showCardProgressDescription: string;
    readingCardTitle: string;
    readingCardDescription: string;
    defaultFormatLabel: string;
    defaultStatusLabel: string;
    ratingReminderLabel: string;
    ratingReminderDescription: string;
    ratingReminderOff: string;
    ratingReminder1d: string;
    ratingReminder3d: string;
    ratingReminder7d: string;
    defaultPurchaseCurrencyLabel: string;
    defaultPurchaseCurrencyDescription: string;
    trackReadingTimeLabel: string;
    trackReadingTimeDescription: string;
    readingSpeedLabel: string;
    readingSpeedDescription: string;
    readingSpeedUnit: string;
    readingSpeedTestAction: string;
    readingSpeedResetAction: string;
    readingSpeedSavedToast: string;
    confirmationsCardTitle: string;
    confirmationsCardDescription: string;
    confirmDeleteReadingLogLabel: string;
    confirmUnlinkSagaBookLabel: string;
    confirmManualAntiqueYearLabel: string;
    restoreAllConfirmations: string;
    analyticsLayoutCardTitle: string;
    analyticsLayoutCardDescription: string;
    analyticsPresetLabel: string;
    analyticsPresetEditorial: string;
    analyticsPresetMinimalist: string;
    analyticsPresetHabitsFocus: string;
    analyticsPresetCollector: string;
    analyticsPresetDeepData: string;
    analyticsPresetCustom: string;
    analyticsResetLayoutAction: string;
    analyticsOpenStudioLink: string;
    ebookReaderCardTitle: string;
    ebookReaderCardDescription: string;
    ebookMergePolicyLabel: string;
    ebookMergePolicyDescription: string;
    ebookMergePolicyAsk: string;
    ebookMergePolicyFillEmpty: string;
    ebookMergePolicyNever: string;
    ebookPreservePhysicalPagesLabel: string;
    ebookPreservePhysicalPagesDescription: string;
    ebookAutoLogSessionsLabel: string;
    ebookAutoLogSessionsDescription: string;
    readerDefaultsHeading: string;
    readerThemeLabel: string;
    readerThemeAuto: string;
    readerThemePaper: string;
    readerThemeSepia: string;
    readerThemeNight: string;
    readerThemeMidnight: string;
    readerLayoutLabel: string;
    readerLayoutPaginated: string;
    readerLayoutScrolled: string;
    readerFontFamilyLabel: string;
    readerFontSerif: string;
    readerFontSans: string;
    readerFontMono: string;
    readerFontDyslexic: string;
    readerFontSizeLabel: string;
    readerLineHeightLabel: string;
    readerMarginLabel: string;
    readerAlignLabel: string;
    readerAlignLeft: string;
    readerAlignJustify: string;
    readerAutoHideHudLabel: string;
    readerAutoHideHudDescription: string;
    readerResetDefaultsAction: string;
    audiobookCardTitle: string;
    audiobookCardDescription: string;
    audiobookDefaultSpeedLabel: string;
    audiobookDefaultSpeedHint: string;
    audiobookSkipBackwardLabel: string;
    audiobookSkipForwardLabel: string;
    audiobookSkipSecondsOption: string;
    audiobookAutoRewindLabel: string;
    audiobookAutoRewindDescription: string;
    audiobookAutoLogSessionsLabel: string;
    audiobookAutoLogSessionsDescription: string;
    audiobookSyncWithEbookLabel: string;
    audiobookSyncWithEbookDescription: string;
    audiobookResetDefaultsAction: string;
    annualGoalsCardTitle: string;
    annualGoalsCardDescription: string;
    annualGoalsBooksLabel: string;
    annualGoalsPagesLabel: string;
    annualGoalsSaveAction: string;
    annualGoalsSavedToast: string;
    exploreCardTitle: string;
    exploreCardDescription: string;
    exploreRefreshLabel: string;
    exploreRefreshDaily: string;
    exploreRefreshWeekly: string;
    exploreRefreshManual: string;
    exploreRefreshOff: string;
    exploreLanguageScopeLabel: string;
    exploreLanguageApp: string;
    exploreLanguageEs: string;
    exploreLanguageEn: string;
    exploreLanguageGlobal: string;
    exploreRecommendationsLabel: string;
    exploreRecommendationsDescription: string;
    exploreClearCacheLabel: string;
    exploreClearCacheDescription: string;
    exploreClearCacheAction: string;
    exploreCacheClearedToast: string;
  };
}

export const ES_SETTINGS_CATALOG: SettingsCatalogI18n = {
  catalogReading: {
    displayCardTitle: 'Catálogo y tarjetas',
    displayCardDescription:
      'Configura la vista predeterminada, el orden inicial y los elementos visibles en las tarjetas.',
    defaultViewLabel: 'Vista predeterminada',
    viewGrid: 'Cuadrícula',
    viewDetailed: 'Detallada',
    viewCompact: 'Compacta',
    defaultSortLabel: 'Orden predeterminado',
    showCardActionsLabel: 'Acciones rápidas en tarjetas',
    showCardActionsDescription:
      'Muestra los botones de registrar lectura, ver, editar y eliminar en cada tarjeta.',
    showCardProgressLabel: 'Barra de progreso en cuadrícula',
    showCardProgressDescription:
      'Muestra la barra de progreso inferior sobre las portadas en la vista en cuadrícula.',
    readingCardTitle: 'Nuevo libro y sesiones de lectura',
    readingCardDescription:
      'Agiliza el alta de libros y el registro rápido de páginas desde el panel principal.',
    defaultFormatLabel: 'Formato por defecto',
    defaultStatusLabel: 'Estado inicial',
    ratingReminderLabel: 'Recordatorio de valoración al terminar',
    ratingReminderDescription:
      'Pregunta tu valoración al completar un libro sin puntuar y permite posponerla.',
    ratingReminderOff: 'Desactivado',
    ratingReminder1d: '1 día',
    ratingReminder3d: '3 días',
    ratingReminder7d: '7 días',
    defaultPurchaseCurrencyLabel: 'Moneda de compra predeterminada',
    defaultPurchaseCurrencyDescription:
      'Divisa ISO 4217 usada por defecto al registrar el precio de un libro.',
    trackReadingTimeLabel: 'Registrar tiempo de lectura (minutos)',
    trackReadingTimeDescription:
      'Incluye el campo de duración en minutos al registrar sesiones (prepara analíticas de ritmo lector).',
    readingSpeedLabel: 'Velocidad de lectura (PPM)',
    readingSpeedDescription:
      'Se usa para calcular tiempos estimados en el lector y en tu cola de pendientes cuando no hay sesiones con duración.',
    readingSpeedUnit: 'PPM',
    readingSpeedTestAction: 'Hacer test de velocidad',
    readingSpeedResetAction: 'Restablecer (250)',
    readingSpeedSavedToast: 'Velocidad de lectura actualizada.',
    confirmationsCardTitle: 'Diálogos de confirmación',
    confirmationsCardDescription:
      'Activa o silencia avisos individuales antes de realizar acciones destructivas o especiales.',
    confirmDeleteReadingLogLabel: 'Preguntar antes de eliminar una sesión de lectura',
    confirmUnlinkSagaBookLabel: 'Preguntar antes de desvincular un libro de una saga',
    confirmManualAntiqueYearLabel:
      'Preguntar antes de guardar un año de publicación antiguo (< 1900)',
    restoreAllConfirmations: 'Restablecer todas las confirmaciones',
    analyticsLayoutCardTitle: 'Diseño del Estudio de Analíticas',
    analyticsLayoutCardDescription:
      'Elige un preset de distribución para /stats o restablece el orden y visibilidad de tus widgets.',
    analyticsPresetLabel: 'Preset del panel',
    analyticsPresetEditorial: 'Editorial equilibrado (por defecto)',
    analyticsPresetMinimalist: 'Enfoque minimalista (4 widgets clave)',
    analyticsPresetHabitsFocus: 'Hábitos y ritmo (7 widgets)',
    analyticsPresetCollector: 'Colección y sagas (8 widgets)',
    analyticsPresetDeepData: 'Biblioteca profunda y datos',
    analyticsPresetCustom: 'Personalizado',
    analyticsResetLayoutAction: 'Restablecer diseño',
    analyticsOpenStudioLink: 'Abrir Estudio en /stats',
    ebookReaderCardTitle: 'eBooks y Lector',
    ebookReaderCardDescription:
      'Configura cómo se fusionan los metadatos al adjuntar archivos digitales y la apariencia por defecto del lector.',
    ebookMergePolicyLabel: 'Política de fusión de metadatos',
    ebookMergePolicyDescription:
      'Define qué hacer con título, autor, sinopsis o portada al adjuntar un EPUB/PDF.',
    ebookMergePolicyAsk: 'Preguntar cada vez',
    ebookMergePolicyFillEmpty: 'Completar solo campos vacíos',
    ebookMergePolicyNever: 'No sobrescribir metadatos',
    ebookPreservePhysicalPagesLabel: 'Conservar siempre las páginas físicas existentes',
    ebookPreservePhysicalPagesDescription:
      'Evita que el conteo estimado del eBook reemplace las páginas de tu edición en papel.',
    ebookAutoLogSessionsLabel: 'Registrar sesiones de lectura automáticamente desde el lector',
    ebookAutoLogSessionsDescription:
      'Guarda el tiempo y páginas leídas en tu historial al cerrar o pausar el lector integrado.',
    readerDefaultsHeading: 'Apariencia predeterminada del lector',
    readerThemeLabel: 'Tema del lector',
    readerThemeAuto: 'Seguir a Pawlum',
    readerThemePaper: 'Papel',
    readerThemeSepia: 'Sepia',
    readerThemeNight: 'Noche',
    readerThemeMidnight: 'Medianoche',
    readerLayoutLabel: 'Modo de lectura',
    readerLayoutPaginated: 'Paginado',
    readerLayoutScrolled: 'Desplazamiento vertical',
    readerFontFamilyLabel: 'Tipografía',
    readerFontSerif: 'Serif editorial',
    readerFontSans: 'Sans moderna',
    readerFontMono: 'Monoespaciada',
    readerFontDyslexic: 'Alta legibilidad (OpenDyslexic)',
    readerFontSizeLabel: 'Tamaño de fuente',
    readerLineHeightLabel: 'Interlineado',
    readerMarginLabel: 'Márgenes laterales',
    readerAlignLabel: 'Alineación',
    readerAlignLeft: 'Izquierda',
    readerAlignJustify: 'Justificado',
    readerAutoHideHudLabel: 'Ocultar controles al leer',
    readerAutoHideHudDescription:
      'Oculta automáticamente las barras superior e inferior al pasar de página o hacer scroll.',
    readerResetDefaultsAction: 'Restablecer apariencia del lector',
    audiobookCardTitle: 'Audiolibros y reproducción',
    audiobookCardDescription:
      'Configura velocidad predeterminada, saltos rápidos, rebobinado tras pausa y sincronización con tus sesiones de lectura.',
    audiobookDefaultSpeedLabel: 'Velocidad de reproducción predeterminada',
    audiobookDefaultSpeedHint: 'Entre 0.5× y 3.0×',
    audiobookSkipBackwardLabel: 'Salto hacia atrás',
    audiobookSkipForwardLabel: 'Salto hacia adelante',
    audiobookSkipSecondsOption: '{seconds} s',
    audiobookAutoRewindLabel: 'Rebobinado automático tras pausa',
    audiobookAutoRewindDescription:
      'Retrocede unos segundos al reanudar para no perder el hilo (0 s desactiva).',
    audiobookAutoLogSessionsLabel: 'Registrar sesiones de escucha automáticamente',
    audiobookAutoLogSessionsDescription:
      'Guarda el tiempo de escucha en tu historial y rachas al pausar o cerrar el reproductor.',
    audiobookSyncWithEbookLabel: 'Sincronizar progreso con el eBook',
    audiobookSyncWithEbookDescription:
      'Comparte el porcentaje de avance entre la edición digital y el audiolibro del mismo título.',
    audiobookResetDefaultsAction: 'Restablecer audiolibros',
    annualGoalsCardTitle: 'Metas anuales de lectura',
    annualGoalsCardDescription:
      'Define tus objetivos anuales de libros completados y páginas leídas. Se sincronizan con el panel principal y las estadísticas.',
    annualGoalsBooksLabel: 'Objetivo de libros',
    annualGoalsPagesLabel: 'Objetivo de páginas',
    annualGoalsSaveAction: 'Guardar metas',
    annualGoalsSavedToast: 'Metas anuales guardadas.',
    exploreCardTitle: 'Explorar y descubrimiento',
    exploreCardDescription:
      'Controla la frecuencia de actualización, el idioma de novedades y las recomendaciones locales en /explore.',
    exploreRefreshLabel: 'Actualización automática',
    exploreRefreshDaily: 'Diaria (recomendado)',
    exploreRefreshWeekly: 'Semanal',
    exploreRefreshManual: 'Solo manual',
    exploreRefreshOff: 'Desactivada',
    exploreLanguageScopeLabel: 'Idioma y región de descubrimiento',
    exploreLanguageApp: 'Seguir idioma de la app',
    exploreLanguageEs: 'Español',
    exploreLanguageEn: 'Inglés',
    exploreLanguageGlobal: 'Global',
    exploreRecommendationsLabel: 'Recomendaciones personalizadas locales',
    exploreRecommendationsDescription:
      'Calcula sugerencias en tu dispositivo usando tus géneros, autores mejor valorados y biblioteca local sin enviar telemetría.',
    exploreClearCacheLabel: 'Caché de Explorar',
    exploreClearCacheDescription:
      'Elimina las listas diarias, novedades y búsquedas en caché de /explore.',
    exploreClearCacheAction: 'Limpiar caché de Explorar',
    exploreCacheClearedToast: 'Caché de Explorar eliminada.',
  },
};
