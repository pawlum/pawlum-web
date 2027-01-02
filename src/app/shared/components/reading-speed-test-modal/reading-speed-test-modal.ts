import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  LucideAlertTriangle,
  LucideBookOpen,
  LucideCheckCircle2,
  LucideClock,
  LucideDynamicIcon,
  LucidePlay,
  LucideRotateCcw,
  LucideX,
} from '../../../core/icons/lucide-icons';
import { ES_READING_SPEED } from '../../../core/i18n/domains/reading-speed.i18n';
import { EN_READING_SPEED } from '../../../core/i18n/domains/reading-speed.en.i18n';
import { I18nService } from '../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../core/services/app-preferences.service';
import { UiStateService } from '../../../core/services/ui-state.service';
import { createSheetCloseController } from '@core/utils/sheet-close.utils';
import {
  ReadingSpeedPassage,
  getReadingSpeedPassagesForLocale,
} from '../../data/reading-speed-passages';
import {
  MIN_SPEED_TEST_SECONDS,
  calculateWpm,
  pagesPerHourFromWpm,
} from '../../utils/reading-speed.utils';

export type ReadingSpeedTestStep = 'intro' | 'reading' | 'quiz';

@Component({
  selector: 'app-reading-speed-test-modal',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './reading-speed-test-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscapeKey()',
  },
})
export class ReadingSpeedTestModalComponent {
  protected readonly i18n = inject(I18nService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly uiState = inject(UiStateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;

  readonly isOpen = input<boolean>(false);
  readonly closed = output<void>();
  readonly wpmSaved = output<number>();

  protected readonly AlertTriangle = LucideAlertTriangle;
  protected readonly BookOpen = LucideBookOpen;
  protected readonly CheckCircle2 = LucideCheckCircle2;
  protected readonly Clock = LucideClock;
  protected readonly Play = LucidePlay;
  protected readonly RotateCcw = LucideRotateCcw;
  protected readonly X = LucideX;

  protected readonly reducedMotion = computed(
    () => this.appPreferences.reducedMotion() === 'reduce'
  );

  protected readonly availablePassages = computed<readonly ReadingSpeedPassage[]>(() =>
    getReadingSpeedPassagesForLocale(this.i18n.locale())
  );

  protected readonly copy = computed(() =>
    this.i18n.locale() === 'en' ? EN_READING_SPEED.readingSpeed : ES_READING_SPEED.readingSpeed
  );

  protected readonly step = signal<ReadingSpeedTestStep>('intro');
  protected readonly selectedPassageId = signal<string>('');
  protected readonly elapsedSeconds = signal<number>(0);
  protected readonly isPausedByVisibility = signal<boolean>(false);
  protected readonly answers = signal<Record<string, number>>({});

  protected readonly selectedPassage = computed<ReadingSpeedPassage>(() => {
    const list = this.availablePassages();
    const id = this.selectedPassageId();
    return list.find((item) => item.id === id) ?? list[0];
  });

  protected readonly formattedTimer = computed<string>(() => {
    const total = Math.max(0, Math.floor(this.elapsedSeconds()));
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  });

  protected readonly wasClampedTooShort = computed<boolean>(
    () => this.step() === 'quiz' && this.elapsedSeconds() < MIN_SPEED_TEST_SECONDS
  );

  protected readonly measuredWpm = computed<number>(() =>
    calculateWpm(this.selectedPassage().wordCount, this.elapsedSeconds())
  );

  protected readonly estimatedPagesPerHour = computed<number>(() =>
    pagesPerHourFromWpm(this.measuredWpm())
  );

  protected readonly answeredCount = computed<number>(() => {
    const current = this.answers();
    return this.selectedPassage().questions.filter((q) => current[q.id] !== undefined).length;
  });

  protected readonly allQuestionsAnswered = computed<boolean>(
    () => this.answeredCount() === this.selectedPassage().questions.length
  );

  protected readonly comprehensionScore = computed<number>(() => {
    const current = this.answers();
    return this.selectedPassage().questions.reduce(
      (sum, q) => sum + (current[q.id] === q.correctIndex ? 1 : 0),
      0
    );
  });

  protected readonly hasLowComprehension = computed<boolean>(
    () => this.allQuestionsAnswered() && this.comprehensionScore() < 2
  );

  private timerId: ReturnType<typeof setInterval> | null = null;
  private activeSegmentStartMs: number | null = null;
  private accumulatedMs = 0;
  private hasScrollLock = false;
  private readonly handleVisibilityChange = (): void => {
    if (this.step() !== 'reading') {
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      this.pauseReadingTimer();
      this.isPausedByVisibility.set(true);
    } else if (this.isPausedByVisibility()) {
      this.isPausedByVisibility.set(false);
      this.resumeReadingTimer();
    }
  };

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }

    effect(() => {
      const open = this.isOpen();
      if (open && !this.hasScrollLock) {
        this.uiState.acquireScrollLock();
        this.hasScrollLock = true;
        this.resetState();
      } else if (!open && this.hasScrollLock) {
        this.stopReadingTimer();
        this.uiState.releaseScrollLock();
        this.hasScrollLock = false;
      }
    });

    this.destroyRef.onDestroy(() => {
      this.stopReadingTimer();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      }
      if (this.hasScrollLock) {
        this.uiState.releaseScrollLock();
        this.hasScrollLock = false;
      }
    });
  }

  protected selectPassage(passageId: string): void {
    this.selectedPassageId.set(passageId);
  }

  protected startReading(): void {
    this.answers.set({});
    this.accumulatedMs = 0;
    this.elapsedSeconds.set(0);
    this.isPausedByVisibility.set(false);
    this.step.set('reading');
    this.resumeReadingTimer();
  }

  protected finishReading(): void {
    this.pauseReadingTimer();
    this.isPausedByVisibility.set(false);
    this.elapsedSeconds.set(this.accumulatedMs / 1000);
    this.step.set('quiz');
  }

  protected selectAnswer(questionId: string, optionIndex: number): void {
    this.answers.update((prev) => ({
      ...prev,
      [questionId]: optionIndex,
    }));
  }

  protected retryTest(): void {
    this.resetState();
  }

  protected saveMeasuredWpm(): void {
    const wpm = this.measuredWpm();
    this.appPreferences.setReadingSpeedWpm(wpm);
    const toast = this.copy().savedToast.replace('{wpm}', String(wpm));
    this.uiState.showToast(toast);
    this.wpmSaved.emit(wpm);
    this.close();
  }

  protected onEscapeKey(): void {
    if (this.isOpen()) {
      this.close();
    }
  }

  protected close(): void {
    this.stopReadingTimer();
    this.closeController.close(() => this.closed.emit());
  }

  protected formatWordCount(count: number): string {
    return this.copy().wordCountLabel.replace('{count}', String(count));
  }

  protected formatScoreBadge(): string {
    const total = this.selectedPassage().questions.length;
    return this.copy()
      .scoreBadge.replace('{score}', String(this.comprehensionScore()))
      .replace('{total}', String(total));
  }

  protected formatLowWarningTitle(): string {
    const total = this.selectedPassage().questions.length;
    return this.copy()
      .lowComprehensionWarningTitle.replace('{score}', String(this.comprehensionScore()))
      .replace('{total}', String(total));
  }

  protected formatSaveLabel(): string {
    return this.copy().saveWpmBtn.replace('{wpm}', String(this.measuredWpm()));
  }

  protected formatQuestionProgress(index: number): string {
    const total = this.selectedPassage().questions.length;
    return this.copy()
      .quizProgressLabel.replace('{index}', String(index + 1))
      .replace('{total}', String(total));
  }

  private resetState(): void {
    this.stopReadingTimer();
    this.accumulatedMs = 0;
    this.elapsedSeconds.set(0);
    this.isPausedByVisibility.set(false);
    this.answers.set({});
    this.step.set('intro');
    const first = this.availablePassages()[0];
    if (first && !this.availablePassages().some((p) => p.id === this.selectedPassageId())) {
      this.selectedPassageId.set(first.id);
    }
  }

  private resumeReadingTimer(): void {
    if (this.timerId !== null) {
      return;
    }
    this.activeSegmentStartMs = Date.now();
    this.timerId = setInterval(() => {
      if (this.activeSegmentStartMs !== null) {
        const totalMs = this.accumulatedMs + (Date.now() - this.activeSegmentStartMs);
        this.elapsedSeconds.set(totalMs / 1000);
      }
    }, 250);
  }

  private pauseReadingTimer(): void {
    if (this.activeSegmentStartMs !== null) {
      this.accumulatedMs += Math.max(0, Date.now() - this.activeSegmentStartMs);
      this.activeSegmentStartMs = null;
    }
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private stopReadingTimer(): void {
    this.pauseReadingTimer();
  }
}
