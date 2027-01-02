import { inject, signal, Signal } from '@angular/core';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { UiStateService } from '../../../../core/services/ui-state.service';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { SagaAggregation } from '@domain/series/models/series.model';
import { SeriesService } from '@domain/series/services/series.service';
export class SagaDetailStatusController {
  private readonly seriesService = inject(SeriesService);
  private readonly booksService = inject(BooksService);
  private readonly uiState = inject(UiStateService);
  private readonly i18n = inject(I18nService);
  readonly showDiscontinuePanel = signal<boolean>(false);
  readonly cascadeDiscardPending = signal<boolean>(true);
  readonly showResumePanel = signal<boolean>(false);
  readonly cascadeRestoreDiscarded = signal<boolean>(true);
  readonly isUpdatingSagaStatus = signal<boolean>(false);
  constructor(private readonly saga: Signal<SagaAggregation>) {}
  openDiscontinuePanel(): void {
    this.cascadeDiscardPending.set(true);
    this.showDiscontinuePanel.set(true);
  }

  cancelDiscontinuePanel(): void {
    this.showDiscontinuePanel.set(false);
  }

  onCascadeDiscardChange(event: Event): void {
    this.cascadeDiscardPending.set((event.target as HTMLInputElement).checked);
  }

  openResumePanel(): void {
    this.cascadeRestoreDiscarded.set(true);
    this.showResumePanel.set(true);
  }

  cancelResumePanel(): void {
    this.showResumePanel.set(false);
  }

  onCascadeRestoreChange(event: Event): void {
    this.cascadeRestoreDiscarded.set((event.target as HTMLInputElement).checked);
  }

  async confirmDiscontinueSaga(): Promise<void> {
    if (this.isUpdatingSagaStatus()) {
      return;
    }

    this.isUpdatingSagaStatus.set(true);
    try {
      const current = this.saga();
      await this.seriesService.upsertSeriesMetadata({
        id: current.id,
        normalizedKey: current.normalizedKey,
        name: current.name,
        userStatus: 'dropped',
      });

      if (this.cascadeDiscardPending()) {
        const pendingBooks = current.books.filter((book) => book.status === 'pending');
        if (pendingBooks.length > 0) {
          const nowIso = new Date().toISOString();
          const reason = this.i18n.t().bookForm.discardReasonPresets.discontinuedSaga;
          const updatedBooks: Book[] = pendingBooks.map((book) => ({
            ...book,
            status: 'discarded',
            discardReason: reason,
            updatedAt: nowIso,
          }));
          await this.booksService.updateMany(updatedBooks);
        }
      }

      this.showDiscontinuePanel.set(false);
      this.uiState.showToast(this.i18n.t().series.detail.discontinuedBadge);
    } finally {
      this.isUpdatingSagaStatus.set(false);
    }
  }

  async confirmResumeSaga(): Promise<void> {
    if (this.isUpdatingSagaStatus()) {
      return;
    }

    this.isUpdatingSagaStatus.set(true);
    try {
      const current = this.saga();
      await this.seriesService.upsertSeriesMetadata({
        id: current.id,
        normalizedKey: current.normalizedKey,
        name: current.name,
        userStatus: 'active',
      });

      if (this.cascadeRestoreDiscarded()) {
        const discardedBooks = current.books.filter((book) => book.status === 'discarded');
        if (discardedBooks.length > 0) {
          const nowIso = new Date().toISOString();
          const updatedBooks: Book[] = discardedBooks.map((book) => ({
            ...book,
            status: 'pending',
            discardReason: undefined,
            updatedAt: nowIso,
          }));
          await this.booksService.updateMany(updatedBooks);
        }
      }

      this.showResumePanel.set(false);
      this.uiState.showToast(this.i18n.t().series.detail.resumeSagaConfirm);
    } finally {
      this.isUpdatingSagaStatus.set(false);
    }
  }
}
