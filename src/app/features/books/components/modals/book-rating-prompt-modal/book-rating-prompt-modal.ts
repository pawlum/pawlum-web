import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  inject,
  signal,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { LucideDynamicIcon, LucideStar, LucideX } from '@core/icons/lucide-icons';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { UiStateService } from '@core/services/ui-state.service';
import { createSheetCloseController } from '@core/utils/sheet-close.utils';
import { BooksService } from '@domain/books/services/books.service';
import { RatingReminderService } from '@domain/books/services/rating-reminder.service';
import { ResolveCoverPipe } from '@shared/pipes/resolve-cover.pipe';

@Component({
  selector: 'app-book-rating-prompt-modal',
  standalone: true,
  imports: [LucideDynamicIcon, ResolveCoverPipe],
  templateUrl: './book-rating-prompt-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class BookRatingPromptModalComponent implements OnDestroy {
  private readonly uiState = inject(UiStateService);
  private readonly booksService = inject(BooksService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;
  protected readonly ratingReminder = inject(RatingReminderService);
  protected readonly i18n = inject(I18nService);

  protected readonly StarIcon = LucideStar;
  protected readonly CloseIcon = LucideX;
  protected readonly starValues = [1, 2, 3, 4, 5] as const;

  protected readonly reducedMotion = this.appPreferences.reducedMotion;
  protected readonly selectedRating = signal<number>(0);
  protected readonly isSaving = signal<boolean>(false);

  protected readonly book = computed(() => this.ratingReminder.activePromptBook());
  protected readonly canSave = computed(() => this.selectedRating() >= 1 && !this.isSaving());

  constructor() {
    this.uiState.acquireScrollLock();
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected selectRating(value: number): void {
    if (value < 1 || value > 5) {
      return;
    }
    this.selectedRating.set(value);
  }

  protected getStarAriaLabel(star: number): string {
    const copy = this.i18n.t().ratingPrompt;
    return star === 1
      ? copy.starAriaSingular
      : copy.starAriaPlural.replace('{count}', String(star));
  }

  protected onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  protected onEscape(): void {
    this.close();
  }

  protected close(): void {
    this.closeController.close(() => {
      this.ratingReminder.closePrompt();
    });
  }

  protected async saveRating(): Promise<void> {
    const currentBook = this.book();
    const rating = this.selectedRating();
    if (!currentBook || rating < 1 || rating > 5 || this.isSaving()) {
      return;
    }

    this.isSaving.set(true);
    try {
      await this.booksService.update(currentBook.id, {
        ...currentBook,
        rating,
        updatedAt: new Date().toISOString(),
      });
      this.ratingReminder.clearForBook(currentBook.id);
      this.uiState.showToast(this.i18n.t().ratingPrompt.savedToast);
    } catch (error) {
      console.error('[BookRatingPromptModal] Failed to save rating:', error);
    } finally {
      this.isSaving.set(false);
    }
  }

  protected remindLater(): void {
    const currentBook = this.book();
    if (!currentBook) {
      this.close();
      return;
    }
    this.closeController.close(() => {
      this.ratingReminder.scheduleLater(currentBook.id);
      this.uiState.showToast(this.i18n.t().ratingPrompt.snoozedToast);
    });
  }

  protected dontAskAgain(): void {
    const currentBook = this.book();
    if (!currentBook) {
      this.close();
      return;
    }
    this.closeController.close(() => {
      this.ratingReminder.dismissBook(currentBook.id);
      this.uiState.showToast(this.i18n.t().ratingPrompt.dismissedToast);
    });
  }
}
