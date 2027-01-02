import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { UiStateService } from '@core/services/ui-state.service';
import { formatLocalIsoDate, formatLocalizedDate } from '@core/utils/date-formatter';
import { LucideArrowUpRight, LucideDynamicIcon } from '@core/icons/lucide-icons';
import { ResolveCoverPipe } from '@shared/pipes/resolve-cover.pipe';
import { formatRatingBadge } from '@shared/utils/book-display.utils';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import {
  resolveBookHybridSyncSuggestion,
  roundFraction4,
} from '@domain/books/utils/audiobook-sync.utils';
import { getBookProgressPercentage, getEbookSyncSummary } from '../../book-detail-modal.utils';
import { ES_HYBRID_SYNC, type HybridSyncI18n } from '../../../../../i18n/hybrid-sync.i18n';

@Component({
  selector: 'app-book-detail-cover-rail',
  standalone: true,
  imports: [LucideDynamicIcon, ResolveCoverPipe],
  templateUrl: './book-detail-cover-rail.html',
  styleUrl: './book-detail-cover-rail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block space-y-4' },
})
export class BookDetailCoverRailComponent {
  readonly book = input.required<Book>();
  readonly authorSelected = output<string>();
  readonly seriesSelected = output<string>();
  readonly readRequested = output<string>();
  readonly logRequested = output<void>();
  readonly editRequested = output<void>();
  readonly rereadRequested = output<void>();
  readonly discardRequested = output<void>();
  protected readonly i18n = inject(I18nService);
  private readonly uiState = inject(UiStateService);
  private readonly booksService = inject(BooksService);
  protected readonly ArrowUpRight = LucideArrowUpRight;
  protected readonly isLendFormOpen = signal(false);
  protected readonly lendBorrowerDraft = signal('');
  protected readonly lendDateDraft = signal(formatLocalIsoDate());
  protected readonly lendNotesDraft = signal('');
  private readonly dismissedHybridSyncKey = signal<string | null>(null);
  private readonly enHybridSync = signal<HybridSyncI18n | null>(null);
  protected readonly hybridSyncCopy = computed<HybridSyncI18n>(() =>
    this.i18n.locale() === 'en' ? (this.enHybridSync() ?? ES_HYBRID_SYNC) : ES_HYBRID_SYNC
  );
  protected readonly totalReadsCount = computed(
    () => (this.book().readHistory?.length ?? 0) + (this.book().status === 'completed' ? 1 : 0)
  );
  constructor() {
    effect(() => {
      if (this.i18n.locale() === 'en' && !this.enHybridSync()) {
        void import('../../../../../i18n/hybrid-sync.en.i18n').then((m) =>
          this.enHybridSync.set(m.EN_HYBRID_SYNC)
        );
      }
    });
  }
  protected readonly progressPercentage = computed(() => getBookProgressPercentage(this.book()));

  protected readonly ebookSyncSummary = computed(() => getEbookSyncSummary(this.book()));

  protected readonly hybridSyncSuggestion = computed(() => {
    const currentBook = this.book();
    if (!currentBook) {
      return null;
    }
    const suggestion = resolveBookHybridSyncSuggestion(currentBook);
    if (!suggestion) {
      return null;
    }
    const key = `${currentBook.id}:${suggestion.audiobookFraction}:${currentBook.currentPage}`;
    return this.dismissedHybridSyncKey() === key ? null : suggestion;
  });

  protected readonly hybridSyncPromptText = computed(() => {
    const currentBook = this.book();
    const suggestion = this.hybridSyncSuggestion();
    if (!currentBook || !suggestion) {
      return '';
    }
    return this.hybridSyncCopy()
      .prompt.replace('{percent}', String(suggestion.audiobookPercent))
      .replace('{page}', String(suggestion.projectedPage))
      .replace('{total}', String(currentBook.totalPages));
  });

  protected readonly hybridSyncApplyLabel = computed(() => {
    const suggestion = this.hybridSyncSuggestion();
    if (!suggestion) {
      return '';
    }
    return this.hybridSyncCopy().apply.replace('{page}', String(suggestion.projectedPage));
  });

  protected async applyHybridSyncToBook(): Promise<void> {
    const currentBook = this.book();
    const suggestion = this.hybridSyncSuggestion();
    if (!currentBook || !suggestion) {
      return;
    }
    const nowIso = new Date().toISOString();
    let nextEbook = currentBook.ebook;
    if (currentBook.ebook) {
      const nextFraction = roundFraction4(suggestion.audiobookFraction);
      const prevFraction = currentBook.ebook.progressFraction ?? 0;
      const moved = Math.abs(nextFraction - prevFraction) > 0.005;
      if (moved) {
        const { lastCfi: _staleCfi, ...rest } = currentBook.ebook;
        void _staleCfi;
        nextEbook = {
          ...rest,
          progressFraction: nextFraction,
          syncedFromPhysicalAt: nowIso,
        };
      }
    }
    const nextBook: Book = {
      ...currentBook,
      currentPage: suggestion.projectedPage,
      ...(nextEbook !== undefined ? { ebook: nextEbook } : {}),
      updatedAt: nowIso,
    };
    await this.booksService.update(currentBook.id, nextBook, { skipUndo: false });
    this.uiState.showToast(this.hybridSyncCopy().toast);
  }

  protected dismissHybridSyncSuggestion(): void {
    const currentBook = this.book();
    const suggestion = this.hybridSyncSuggestion();
    if (!currentBook || !suggestion) {
      return;
    }
    this.dismissedHybridSyncKey.set(
      `${currentBook.id}:${suggestion.audiobookFraction}:${currentBook.currentPage}`
    );
  }

  protected openLendForm(): void {
    this.lendBorrowerDraft.set('');
    this.lendDateDraft.set(formatLocalIsoDate());
    this.lendNotesDraft.set('');
    this.isLendFormOpen.set(true);
  }

  protected cancelLendForm(): void {
    this.isLendFormOpen.set(false);
  }

  protected onLendBorrowerInput(event: Event): void {
    this.lendBorrowerDraft.set((event.target as HTMLInputElement).value);
  }

  protected onLendDateInput(event: Event): void {
    this.lendDateDraft.set((event.target as HTMLInputElement).value);
  }

  protected onLendNotesInput(event: Event): void {
    this.lendNotesDraft.set((event.target as HTMLInputElement).value);
  }

  protected async saveLoan(): Promise<void> {
    const currentBook = this.book();
    const borrower = this.lendBorrowerDraft().trim();
    const lentDate = this.lendDateDraft().trim() || formatLocalIsoDate();
    if (!currentBook || !borrower) {
      return;
    }

    const notes = this.lendNotesDraft().trim();
    const updated = await this.booksService.lendBook(currentBook.id, {
      borrower,
      lentDate,
      ...(notes ? { notes } : {}),
    });
    if (updated) {
      this.isLendFormOpen.set(false);
      this.uiState.showToast(this.i18n.t().bookDetail.lentToast);
    }
  }

  protected async markAsReturned(): Promise<void> {
    const currentBook = this.book();
    if (!currentBook || !currentBook.loan) {
      return;
    }

    const updated = await this.booksService.markBookReturned(currentBook.id);
    if (updated) {
      this.uiState.showToast(this.i18n.t().bookDetail.returnedToast);
    }
  }

  protected getSeriesLabel(book?: Book): string {
    const name = book?.series?.name?.trim();
    if (!name) {
      return '';
    }

    const volume = book?.series?.volumeNumber
      ? ` · ${this.i18n.t().bookDetail.volumePrefix} ${book.series.volumeNumber}`
      : '';
    return `${name}${volume}`;
  }

  protected getRatingBadge(rating?: number): string {
    return formatRatingBadge(rating, this.i18n.t().books.noRating);
  }

  protected formatDate(date?: string): string {
    return formatLocalizedDate(date, true, this.i18n.intlLocale());
  }
}
