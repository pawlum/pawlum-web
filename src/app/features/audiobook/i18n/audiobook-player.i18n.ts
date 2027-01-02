export interface AudiobookPlayerI18n {
  miniPlayer: {
    regionAria: string;
    expandAria: string;
    playAria: string;
    pauseAria: string;
    skipBackAria: string;
    closeAria: string;
    remainingSuffix: string;
  };
  listen: {
    loading: string;
    backToLibrary: string;
    backAria: string;
    bookDetailAria: string;
    errorNotFoundTitle: string;
    errorNotFoundDesc: string;
    errorNoTracksTitle: string;
    errorNoTracksDesc: string;
    errorLoadFailedTitle: string;
    errorLoadFailedDesc: string;
    retryAction: string;
    scrubberLabel: string;
    scrubberValueText: string;
    remainingBookSuffix: string;
    prevChapterAria: string;
    nextChapterAria: string;
    skipBackAria: string;
    skipForwardAria: string;
    playAria: string;
    pauseAria: string;
    speedAction: string;
    speedAria: string;
    sleepTimerAction: string;
    sleepTimerAria: string;
    sleepEndOfChapterShort: string;
    chaptersAction: string;
    chaptersAria: string;
    bookmarksAction: string;
    bookmarksAria: string;
    trackFallback: string;
    narratedByPrefix: string;
    closeDrawerAria: string;
    toggleMuteAria: string;
  };
  chapters: {
    title: string;
    empty: string;
    playingNow: string;
  };
  bookmarks: {
    title: string;
    addHeading: string;
    labelPlaceholder: string;
    notePlaceholder: string;
    addAction: string;
    empty: string;
    jumpAria: string;
    deleteAria: string;
  };
  sleepTimer: {
    title: string;
    activeLabel: string;
    endOfChapterLabel: string;
    minutesSuffix: string;
    customLabel: string;
    customPlaceholder: string;
    customStartAction: string;
    fadeOutLabel: string;
    cancelAction: string;
    inactiveHint: string;
  };
  speed: {
    title: string;
    sliderLabel: string;
    resetAction: string;
  };
  sync: {
    fromEbookPrompt: string;
    fromPhysicalPrompt: string;
    currentPositionLabel: string;
    jumpAction: string;
    keepCurrentAction: string;
    revertAction: string;
    revertDismissAria: string;
    applyAction: string;
    dismissAria: string;
  };
}

export const ES_AUDIOBOOK_PLAYER: AudiobookPlayerI18n = {
  miniPlayer: {
    regionAria: 'Reproductor de audiolibro',
    expandAria: 'Abrir reproductor completo de',
    playAria: 'Reproducir audiolibro',
    pauseAria: 'Pausar audiolibro',
    skipBackAria: 'Retroceder {seconds} segundos',
    closeAria: 'Cerrar reproductor',
    remainingSuffix: 'rest.',
  },
  listen: {
    loading: 'Cargando audiolibro...',
    backToLibrary: 'Volver a la biblioteca',
    backAria: 'Volver',
    bookDetailAria: 'Ver ficha del libro',
    errorNotFoundTitle: 'Audiolibro no encontrado',
    errorNotFoundDesc: 'Este libro no tiene un audiolibro guardado en este navegador.',
    errorNoTracksTitle: 'Sin pistas de audio',
    errorNoTracksDesc: 'No se encontraron archivos de audio asociados a este libro.',
    errorLoadFailedTitle: 'No se pudo cargar el audio',
    errorLoadFailedDesc: 'Ocurrió un problema al leer las pistas guardadas.',
    retryAction: 'Reintentar',
    scrubberLabel: 'Posición de reproducción',
    scrubberValueText: '{current} de {total}',
    remainingBookSuffix: 'restantes',
    prevChapterAria: 'Capítulo anterior',
    nextChapterAria: 'Capítulo siguiente',
    skipBackAria: 'Retroceder {seconds} segundos',
    skipForwardAria: 'Avanzar {seconds} segundos',
    playAria: 'Reproducir',
    pauseAria: 'Pausar',
    speedAction: 'Velocidad',
    speedAria: 'Ajustar velocidad de reproducción',
    sleepTimerAction: 'Dormir',
    sleepTimerAria: 'Configurar temporizador de apagado',
    sleepEndOfChapterShort: 'Fin cap.',
    chaptersAction: 'Capítulos',
    chaptersAria: 'Abrir lista de capítulos',
    bookmarksAction: 'Marcadores',
    bookmarksAria: 'Abrir marcadores de audio',
    trackFallback: 'Pista {index}',
    narratedByPrefix: 'Voz:',
    closeDrawerAria: 'Cerrar panel',
    toggleMuteAria: 'Silenciar o activar sonido',
  },
  chapters: {
    title: 'Capítulos',
    empty: 'Este audiolibro no tiene capítulos definidos.',
    playingNow: 'En curso',
  },
  bookmarks: {
    title: 'Marcadores',
    addHeading: 'Guardar marcador actual',
    labelPlaceholder: 'Etiqueta opcional...',
    notePlaceholder: 'Nota opcional...',
    addAction: 'Guardar',
    empty: 'Aún no hay marcadores en este audiolibro.',
    jumpAria: 'Saltar al marcador',
    deleteAria: 'Eliminar marcador',
  },
  sleepTimer: {
    title: 'Temporizador',
    activeLabel: 'Se pausará en',
    endOfChapterLabel: 'Fin del capítulo',
    minutesSuffix: 'min',
    customLabel: 'Minutos personalizados',
    customPlaceholder: 'Ej. 20',
    customStartAction: 'Activar',
    fadeOutLabel: 'Atenuar volumen los últimos 10 s',
    cancelAction: 'Cancelar temporizador',
    inactiveHint: 'Pausa la reproducción automáticamente.',
  },
  speed: {
    title: 'Velocidad',
    sliderLabel: 'Ajuste fino',
    resetAction: 'Restablecer 1.0×',
  },
  sync: {
    fromEbookPrompt: 'eBook al {percent}% (~{target}) · audio en {current} ({currentPercent}%)',
    fromPhysicalPrompt: 'Libro al {percent}% (~{target}) · audio en {current} ({currentPercent}%)',
    currentPositionLabel: 'Audio en {current}',
    jumpAction: 'Ir al {percent}% (~{target})',
    keepCurrentAction: 'Seguir aquí ({current})',
    revertAction: 'Volver a {time}',
    revertDismissAria: 'Ocultar opción de volver',
    applyAction: 'Sincronizar',
    dismissAria: 'Descartar sugerencia de sincronización',
  },
};
