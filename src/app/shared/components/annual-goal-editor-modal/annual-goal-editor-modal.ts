import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { LucideDynamicIcon, LucideX } from '@core/icons/lucide-icons';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { UiStateService } from '@core/services/ui-state.service';
import { createSheetCloseController } from '@core/utils/sheet-close.utils';

export interface AnnualGoalValues {
  year?: number;
  targetBooks: number;
  targetPages: number;
}

export interface AnnualGoalSavePayload {
  year: number;
  targetBooks: number;
  targetPages: number;
}

export const GOAL_BOOKS_BOUNDS = { min: 1, max: 1000 } as const;
export const GOAL_PAGES_BOUNDS = { min: 10, max: 1_000_000 } as const;

/**
 * Parses an annual goal string into a non-negative integer, stripping locale grouping
 * separators (dots, commas, spaces, underscores) without mutating while typing.
 */
export function parseGoalInteger(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const normalized = trimmed.replace(/[\s.,_]/g, '');
  if (!/^\d+$/.test(normalized)) {
    return null;
  }

  const parsed = Number.parseInt(normalized, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function isValidBooksGoal(value: number | null): boolean {
  return value !== null && value >= GOAL_BOOKS_BOUNDS.min && value <= GOAL_BOOKS_BOUNDS.max;
}

export function isValidPagesGoal(value: number | null): boolean {
  return value !== null && value >= GOAL_PAGES_BOUNDS.min && value <= GOAL_PAGES_BOUNDS.max;
}

@Component({
  selector: 'app-annual-goal-editor-modal',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './annual-goal-editor-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape()',
  },
})
export class AnnualGoalEditorModalComponent implements OnDestroy {
  protected readonly i18n = inject(I18nService);
  private readonly uiState = inject(UiStateService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;

  protected readonly CloseIcon = LucideX;
  protected readonly reducedMotion = this.appPreferences.reducedMotion;

  readonly isOpen = input<boolean>(true);
  readonly goals = input.required<AnnualGoalValues>();

  readonly saved = output<AnnualGoalSavePayload>();
  readonly cancelled = output<void>();

  private readonly booksInputRef = viewChild<ElementRef<HTMLInputElement>>('booksInput');
  private scrollLocked = false;

  protected readonly booksGoalRaw = signal<string>('');
  protected readonly pagesGoalRaw = signal<string>('');

  protected readonly parsedBooksGoal = computed<number | null>(() =>
    parseGoalInteger(this.booksGoalRaw())
  );
  protected readonly parsedPagesGoal = computed<number | null>(() =>
    parseGoalInteger(this.pagesGoalRaw())
  );
  protected readonly isBooksGoalValid = computed<boolean>(() =>
    isValidBooksGoal(this.parsedBooksGoal())
  );
  protected readonly isPagesGoalValid = computed<boolean>(() =>
    isValidPagesGoal(this.parsedPagesGoal())
  );
  protected readonly areGoalInputsValid = computed<boolean>(
    () => this.isBooksGoalValid() && this.isPagesGoalValid()
  );

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const current = this.goals();
      if (open) {
        this.booksGoalRaw.set(String(current.targetBooks));
        this.pagesGoalRaw.set(String(current.targetPages));
        if (!this.scrollLocked) {
          this.uiState.acquireScrollLock();
          this.scrollLocked = true;
        }
        queueMicrotask(() => {
          this.booksInputRef()?.nativeElement.focus();
        });
      } else if (this.scrollLocked) {
        this.uiState.releaseScrollLock();
        this.scrollLocked = false;
      }
    });
  }

  ngOnDestroy(): void {
    if (this.scrollLocked) {
      this.uiState.releaseScrollLock();
      this.scrollLocked = false;
    }
  }

  protected close(): void {
    this.closeController.close(() => {
      if (this.scrollLocked) {
        this.uiState.releaseScrollLock();
        this.scrollLocked = false;
      }
      this.cancelled.emit();
    });
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  protected handleEscape(): void {
    if (this.isOpen()) {
      this.close();
    }
  }

  protected saveGoals(): void {
    const booksVal = this.parsedBooksGoal();
    const pagesVal = this.parsedPagesGoal();
    if (booksVal === null || pagesVal === null || !this.areGoalInputsValid()) {
      return;
    }

    const targetBooks = Math.max(GOAL_BOOKS_BOUNDS.min, Math.min(GOAL_BOOKS_BOUNDS.max, booksVal));
    const targetPages = Math.max(GOAL_PAGES_BOUNDS.min, Math.min(GOAL_PAGES_BOUNDS.max, pagesVal));
    const year = this.goals().year ?? new Date().getFullYear();

    if (this.scrollLocked) {
      this.uiState.releaseScrollLock();
      this.scrollLocked = false;
    }
    this.saved.emit({ year, targetBooks, targetPages });
  }

  protected onBooksInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.booksGoalRaw.set(target.value);
  }

  protected onPagesInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.pagesGoalRaw.set(target.value);
  }
}
