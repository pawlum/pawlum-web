import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { LucideIconComponent } from '@core/icons/lucide-icon';
import { LucideChevronDown, LucidePencil, LucideTrash2 } from '@core/icons/lucide-icons';
import { I18nService } from '@core/i18n/i18n.service';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
import { compareLexicographic, formatLocalizedDate } from '@core/utils/date-formatter';
import { BookReadSession } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { formatRatingBadge } from '../../../../../shared/utils/book-display.utils';

@Component({
  selector: 'app-book-read-history-section',
  standalone: true,
  imports: [LucideIconComponent],
  templateUrl: './book-read-history-section.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BookReadHistorySectionComponent {
  protected readonly i18n = inject(I18nService);
  private readonly booksService = inject(BooksService);
  private readonly confirmDialogService = inject(ConfirmDialogService);

  protected readonly chevronIcon = LucideChevronDown;
  protected readonly pencilIcon = LucidePencil;
  protected readonly trashIcon = LucideTrash2;

  readonly bookId = input.required<string>();
  readonly readHistory = input.required<readonly BookReadSession[]>();

  protected readonly isExpanded = signal<boolean>(false);
  protected readonly editingSessionId = signal<string | null>(null);
  protected readonly editStartDate = signal<string>('');
  protected readonly editFinishDate = signal<string>('');
  protected readonly editRating = signal<string>('');
  protected readonly editNotes = signal<string>('');
  protected readonly editError = signal<string>('');
  protected readonly isSaving = signal<boolean>(false);

  protected readonly sortedSessions = computed(() =>
    [...this.readHistory()].sort((a, b) => compareLexicographic(b.finishDate, a.finishDate))
  );

  protected toggleExpanded(): void {
    this.isExpanded.update((current) => !current);
  }

  protected formatDate(isoDate: string): string {
    return formatLocalizedDate(isoDate);
  }

  protected getRatingBadge(rating: number): string {
    return formatRatingBadge(rating);
  }

  protected startEdit(session: BookReadSession): void {
    this.editingSessionId.set(session.id);
    this.editStartDate.set(session.startDate ? session.startDate.slice(0, 10) : '');
    this.editFinishDate.set(session.finishDate.slice(0, 10));
    this.editRating.set(session.rating !== undefined ? String(session.rating) : '');
    this.editNotes.set(session.notes ?? '');
    this.editError.set('');
  }

  protected cancelEdit(): void {
    this.editingSessionId.set(null);
    this.editError.set('');
  }

  protected onInputField(
    field: 'startDate' | 'finishDate' | 'rating' | 'notes',
    event: Event
  ): void {
    const target = event.target as HTMLInputElement | HTMLTextAreaElement | null;
    const value = target?.value ?? '';
    switch (field) {
      case 'startDate':
        this.editStartDate.set(value);
        break;
      case 'finishDate':
        this.editFinishDate.set(value);
        break;
      case 'rating':
        this.editRating.set(value);
        break;
      case 'notes':
        this.editNotes.set(value);
        break;
    }
  }

  protected async saveEdit(sessionId: string): Promise<void> {
    const finishDate = this.editFinishDate().trim();
    if (!finishDate) {
      this.editError.set(this.i18n.t().bookDetail.pastReadFinishRequiredError);
      return;
    }

    const startDate = this.editStartDate().trim();
    const rawRating = this.editRating().trim();
    const parsedRating = rawRating === '' ? undefined : Number.parseFloat(rawRating);
    const boundedRating =
      parsedRating !== undefined && Number.isFinite(parsedRating)
        ? Math.min(10, Math.max(0, parsedRating))
        : undefined;
    const notes = this.editNotes().trim();

    this.isSaving.set(true);
    try {
      await this.booksService.updateReadHistoryEntry(this.bookId(), {
        id: sessionId,
        ...(startDate ? { startDate } : {}),
        finishDate,
        ...(boundedRating !== undefined ? { rating: boundedRating } : {}),
        ...(notes ? { notes } : {}),
      });
      this.editingSessionId.set(null);
      this.editError.set('');
    } finally {
      this.isSaving.set(false);
    }
  }

  protected async requestDelete(sessionId: string): Promise<void> {
    const confirmed = await this.confirmDialogService.confirm({
      title: this.i18n.t().bookDetail.pastReadDeleteConfirmTitle,
      message: this.i18n.t().bookDetail.pastReadDeleteConfirmMessage,
      confirmLabel: this.i18n.t().bookDetail.deleteAction,
      cancelLabel: this.i18n.t().bookDetail.pastReadCancelAction,
      severity: 'danger',
    });

    if (!confirmed) {
      return;
    }

    if (this.editingSessionId() === sessionId) {
      this.cancelEdit();
    }
    await this.booksService.removeReadHistoryEntry(this.bookId(), sessionId);
  }
}
