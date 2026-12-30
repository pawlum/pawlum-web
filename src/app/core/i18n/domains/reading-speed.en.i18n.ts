import type { ReadingSpeedI18n } from './reading-speed.i18n';

export const EN_READING_SPEED: ReadingSpeedI18n = {
  readingSpeed: {
    modalTitle: 'Reading Speed Test',
    modalSubtitle: 'Calibrate your words per minute (WPM) for more accurate reading ETAs.',
    closeAria: 'Close reading speed test',
    stepIntroTitle: 'Pick a passage and read at your natural pace',
    stepIntroDescription:
      'Afterward, answer 3 quick comprehension questions. Your result stays private on this device.',
    choosePassageLabel: 'Reading passage',
    wordCountLabel: '{count} words',
    startReadingBtn: 'Start reading',
    readingTimerLabel: 'Elapsed time',
    readingPausedBadge: 'Paused (tab hidden)',
    finishedReadingBtn: 'Finished reading',
    restartBtn: 'Restart',
    quizTitle: 'Comprehension mini-quiz',
    quizSubtitle: 'Answer the 3 questions to check retention and save your reading speed.',
    quizProgressLabel: 'Question {index} of {total}',
    scoreBadge: 'Comprehension: {score}/{total}',
    wpmResultLabel: 'Measured reading speed',
    wpmUnit: 'WPM',
    estimatedPaceLabel: 'Approx. pace',
    pagesPerHourUnit: 'pages/h',
    lowComprehensionWarningTitle: 'Low comprehension ({score}/{total})',
    lowComprehensionWarningBody:
      'You may have read a bit too fast to retain the details. Feel free to retry at a comfortable pace, or save this value anyway.',
    goodComprehensionBody:
      'Great comprehension. Save this pace to power your reader and backlog time estimates.',
    saveWpmBtn: 'Save speed ({wpm} WPM)',
    retryBtn: 'Retry test',
    savedToast: 'Reading speed saved: {wpm} WPM',
    elapsedTooShortNote: 'Very fast read: a 5s floor was applied to avoid unrealistic spikes.',
  },
};
