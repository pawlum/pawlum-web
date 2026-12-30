export interface ReadingSpeedI18n {
  readingSpeed: {
    modalTitle: string;
    modalSubtitle: string;
    closeAria: string;
    stepIntroTitle: string;
    stepIntroDescription: string;
    choosePassageLabel: string;
    wordCountLabel: string;
    startReadingBtn: string;
    readingTimerLabel: string;
    readingPausedBadge: string;
    finishedReadingBtn: string;
    restartBtn: string;
    quizTitle: string;
    quizSubtitle: string;
    quizProgressLabel: string;
    scoreBadge: string;
    wpmResultLabel: string;
    wpmUnit: string;
    estimatedPaceLabel: string;
    pagesPerHourUnit: string;
    lowComprehensionWarningTitle: string;
    lowComprehensionWarningBody: string;
    goodComprehensionBody: string;
    saveWpmBtn: string;
    retryBtn: string;
    savedToast: string;
    elapsedTooShortNote: string;
  };
}

export const ES_READING_SPEED: ReadingSpeedI18n = {
  readingSpeed: {
    modalTitle: 'Test de velocidad lectora',
    modalSubtitle: 'Calibra tus palabras por minuto (PPM) para estimaciones más precisas.',
    closeAria: 'Cerrar test de velocidad lectora',
    stepIntroTitle: 'Elige un fragmento y lee a tu ritmo natural',
    stepIntroDescription:
      'Al terminar responderás 3 preguntas breves de comprensión. El resultado se guarda solo en tu dispositivo.',
    choosePassageLabel: 'Fragmento de lectura',
    wordCountLabel: '{count} palabras',
    startReadingBtn: 'Empezar a leer',
    readingTimerLabel: 'Tiempo transcurrido',
    readingPausedBadge: 'Pausado (pestaña oculta)',
    finishedReadingBtn: 'He terminado de leer',
    restartBtn: 'Reiniciar',
    quizTitle: 'Mini-test de comprensión',
    quizSubtitle: 'Responde las 3 preguntas para ver tu puntuación y guardar tu ritmo.',
    quizProgressLabel: 'Pregunta {index} de {total}',
    scoreBadge: 'Comprensión: {score}/{total}',
    wpmResultLabel: 'Tu velocidad medida',
    wpmUnit: 'PPM',
    estimatedPaceLabel: 'Equivale aprox. a',
    pagesPerHourUnit: 'págs/h',
    lowComprehensionWarningTitle: 'Comprensión baja ({score}/{total})',
    lowComprehensionWarningBody:
      'Quizá leíste demasiado rápido para retener el detalle. Puedes repetir el test a un ritmo más cómodo o guardar igualmente este valor.',
    goodComprehensionBody:
      'Buena comprensión. Puedes guardar este ritmo para mejorar tus estimaciones de lectura.',
    saveWpmBtn: 'Guardar velocidad ({wpm} PPM)',
    retryBtn: 'Repetir test',
    savedToast: 'Velocidad lectora guardada: {wpm} PPM',
    elapsedTooShortNote:
      'Lectura muy rápida: se aplicó un mínimo de 5 s para evitar valores irreales.',
  },
};
