import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { ConfirmDialogService } from '../../../../../core/services/confirm-dialog.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import {
  formatLocalizedDate,
  getCurrentLocalDateTime,
} from '../../../../../core/utils/date-formatter';
import { shouldAutofocusTextInput } from '@core/utils/device-input.utils';
import { ReadingLog } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { RatingReminderService } from '@domain/books/services/rating-reminder.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import {
  extractYearFromIsoPrefix,
  getMaxAllowedIsoDate,
  getMaxAllowedYear,
  isValidReadingActivityYear,
} from '../../../utils/temporal-bounds.utils';

@Component({
  selector: 'app-reading-log-editor',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './reading-log-editor.html',
  styleUrl: './reading-log-editor.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape($event)',
  },
})
export class ReadingLogEditorComponent implements AfterViewInit, OnDestroy {
  private readonly uiState = inject(UiStateService);
  protected readonly i18n = inject(I18nService);
  protected readonly appPreferences = inject(AppPreferencesService);
  private readonly booksService = inject(BooksService);
  private readonly ratingReminder = inject(RatingReminderService);
  private readonly readingLogService = inject(ReadingLogService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly destroyRef = inject(DestroyRef);
  private closeTimerId: ReturnType<typeof setTimeout> | null = null;

  protected readonly maxAllowedYear = getMaxAllowedYear();
  protected readonly maxAllowedDateTime = `${getMaxAllowedIsoDate()}T23:59`;
  protected readonly dateError = signal<string | null>(null);

  readonly bookId = input.required<string>();
  readonly existingLog = input<ReadingLog | undefined>(undefined);
  readonly closed = output<void>();
  readonly saved = output<ReadingLog>();

  private readonly pagesReadInput = viewChild<ElementRef<HTMLInputElement>>('pagesReadInput');

  protected draft: ReadingLog = this.emptyLog();
  protected readonly isSaving = signal(false);
  protected readonly isClosing = signal(false);

  constructor() {
    this.uiState.acquireScrollLock();
    this.destroyRef.onDestroy(() => {
      if (this.closeTimerId !== null) {
        clearTimeout(this.closeTimerId);
        this.closeTimerId = null;
      }
    });

    effect(() => {
      const selected = this.existingLog();
      const currentBookId = this.bookId();

      if (selected) {
        const dateWithTime =
          selected.date && !selected.date.includes('T') ? `${selected.date}T12:00` : selected.date;
        this.draft = { ...selected, date: dateWithTime };
      } else {
        this.draft = this.emptyLog(currentBookId);
      }
    });
  }

  ngAfterViewInit(): void {
    if (shouldAutofocusTextInput()) {
      queueMicrotask(() => this.pagesReadInput()?.nativeElement.focus({ preventScroll: true }));
    }
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected handleEscape(event: Event): void {
    if (this.confirmDialogService.activeDialog() !== null) {
      return;
    }
    event.preventDefault();
    this.cancel();
  }

  protected onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) {
      this.cancel();
    }
  }

  protected async save(): Promise<void> {
    if (this.isSaving()) {
      return;
    }

    const effectiveDate = this.draft.date || getCurrentLocalDateTime();
    const parsedYear = extractYearFromIsoPrefix(effectiveDate);
    if (parsedYear === null || !isValidReadingActivityYear(parsedYear)) {
      this.dateError.set(
        this.i18n.t().readingLog.dateInvalidBoundsError.replace('{max}', '' + this.maxAllowedYear)
      );
      return;
    }
    this.dateError.set(null);

    this.isSaving.set(true);
    const now = new Date().toISOString();

    const normalized: ReadingLog = {
      ...this.draft,
      bookId: this.bookId() || this.draft.bookId,
      pagesRead: Number(this.draft.pagesRead) || 0,
      timeSpentMinutes: this.appPreferences.trackReadingTime()
        ? Number(this.draft.timeSpentMinutes) || 0
        : undefined,
      date: this.draft.date || getCurrentLocalDateTime(),
      createdAt: this.draft.createdAt || now,
    };

    try {
      const bookBefore =
        typeof this.booksService.books === 'function'
          ? this.booksService.books().find((book) => book.id === normalized.bookId)
          : undefined;
      if (!normalized.id) {
        normalized.id = crypto.randomUUID();
        normalized.createdAt = now;
        await this.readingLogService.add(normalized);
      } else {
        await this.readingLogService.update(normalized.id, normalized);
      }

      const bookAfter =
        typeof this.booksService.books === 'function'
          ? this.booksService.books().find((book) => book.id === normalized.bookId)
          : undefined;
      if (bookAfter) {
        this.ratingReminder.notifyBookCompleted(bookAfter, bookBefore?.status);
      }

      this.saved.emit(normalized);
      this.closed.emit();
    } catch (error) {
      console.error('[ReadingLogEditor] Failed to save reading session:', error);
    } finally {
      this.isSaving.set(false);
    }
  }

  protected cancel(): void {
    if (this.isClosing()) {
      return;
    }

    this.isClosing.set(true);
    if (this.closeTimerId !== null) {
      clearTimeout(this.closeTimerId);
    }
    this.closeTimerId = window.setTimeout(() => {
      this.closeTimerId = null;
      this.closed.emit();
    }, 180);
  }

  protected formatDate(date?: string): string {
    return formatLocalizedDate(date, true, this.i18n.intlLocale());
  }

  private emptyLog(bookId = ''): ReadingLog {
    return {
      id: '',
      bookId,
      date: getCurrentLocalDateTime(),
      pagesRead: 0,
      timeSpentMinutes: 0,
      notes: '',
      createdAt: new Date().toISOString(),
    };
  }
}
