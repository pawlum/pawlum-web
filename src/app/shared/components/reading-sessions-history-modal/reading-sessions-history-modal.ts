import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  LucideClock,
  LucideDynamicIcon,
  LucideHeadphones,
  LucidePencil,
  LucideRotateCcw,
  LucideSearch,
  LucideTrash2,
  LucideX,
} from '@core/icons/lucide-icons';
import { I18nService } from '@core/i18n/i18n.service';
import { ES_SESSIONS_HISTORY } from '@core/i18n/domains/sessions-history.i18n';
import { EN_SESSIONS_HISTORY } from '@core/i18n/domains/sessions-history.en.i18n';
import { UiStateService } from '@core/services/ui-state.service';
import { formatLocalizedDate, formatLocalizedNumber } from '@core/utils/date-formatter';
import { createSheetCloseController } from '@core/utils/sheet-close.utils';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import {
  computeReadingLogPercentDelta,
  formatPercentDeltaLabel,
  isAudiobookReadingLog,
} from '@domain/books/utils/audiobook-sync.utils';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';
import { ResolveCoverPipe } from '@shared/pipes/resolve-cover.pipe';

export interface SessionHistoryRow {
  log: ReadingLog;
  bookTitle: string;
  bookAuthor: string;
  coverUrl?: string;
  formattedDate: string;
  hasBook: boolean;
  isAudiobook: boolean;
  percentDeltaLabel: string | null;
}

const BATCH_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 120;

@Component({
  selector: 'app-reading-sessions-history-modal',
  standalone: true,
  imports: [LucideDynamicIcon, UiSelectComponent, ResolveCoverPipe],
  templateUrl: './reading-sessions-history-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape($event)',
  },
})
export class ReadingSessionsHistoryModalComponent {
  private readonly booksService = inject(BooksService);
  private readonly readingLogService = inject(ReadingLogService);
  private readonly uiState = inject(UiStateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;
  protected readonly i18n = inject(I18nService);
  protected readonly t = computed(
    () => (this.i18n.locale() === 'en' ? EN_SESSIONS_HISTORY : ES_SESSIONS_HISTORY).sessionsHistory
  );

  readonly initialYear = input<string>('');
  readonly suspended = input<boolean>(false);

  readonly closed = output<void>();
  readonly editRequested = output<ReadingLog>();
  readonly bookSelected = output<string>();

  protected readonly ClockIcon = LucideClock;
  protected readonly HeadphonesIcon = LucideHeadphones;
  protected readonly CloseIcon = LucideX;
  protected readonly SearchIcon = LucideSearch;
  protected readonly PencilIcon = LucidePencil;
  protected readonly TrashIcon = LucideTrash2;
  protected readonly ResetIcon = LucideRotateCcw;

  protected readonly searchInput = signal('');
  protected readonly debouncedSearch = signal('');
  protected readonly selectedYear = signal('');
  protected readonly dateFrom = signal('');
  protected readonly dateTo = signal('');
  protected readonly visibleCount = signal(BATCH_SIZE);
  protected readonly deletingId = signal<string | null>(null);

  private readonly sentinelRef = viewChild<ElementRef<HTMLElement>>('loadMoreSentinel');
  private readonly closeBtnRef = viewChild<ElementRef<HTMLButtonElement>>('closeBtn');
  private searchTimerId: ReturnType<typeof setTimeout> | null = null;
  private observer: IntersectionObserver | null = null;

  protected readonly booksById = computed<Map<string, Book>>(() => {
    const map = new Map<string, Book>();
    for (const book of this.booksService.books()) {
      map.set(book.id, book);
    }
    return map;
  });

  protected readonly sortedLogs = computed<ReadingLog[]>(() => {
    const logs = this.readingLogService.readingLogs();
    return [...logs].sort((a, b) => {
      if (b.date !== a.date) {
        return b.date > a.date ? 1 : -1;
      }
      return b.createdAt > a.createdAt ? 1 : b.createdAt < a.createdAt ? -1 : 0;
    });
  });

  protected readonly availableYears = computed<string[]>(() => {
    const years = new Set<string>();
    for (const log of this.sortedLogs()) {
      if (log.date && log.date.length >= 4) {
        const year = log.date.slice(0, 4);
        if (/^\d{4}$/.test(year)) {
          years.add(year);
        }
      }
    }
    return [...years].sort((a, b) => (b > a ? 1 : b < a ? -1 : 0));
  });

  protected readonly yearOptions = computed<readonly UiSelectOption[]>(() => [
    { value: '', label: this.t().allYearsOption },
    ...this.availableYears().map((year) => ({ value: year, label: year })),
  ]);

  protected readonly hasActiveFilters = computed(
    () =>
      this.debouncedSearch().trim().length > 0 ||
      this.selectedYear().length > 0 ||
      this.dateFrom().length > 0 ||
      this.dateTo().length > 0
  );

  protected readonly filteredLogs = computed<ReadingLog[]>(() => {
    const logs = this.sortedLogs();
    const query = this.debouncedSearch().trim().toLowerCase();
    const year = this.selectedYear();
    const from = this.dateFrom();
    const to = this.dateTo();

    if (!query && !year && !from && !to) {
      return logs;
    }

    const booksMap = this.booksById();
    const result: ReadingLog[] = [];

    for (const log of logs) {
      const datePrefix = log.date ? log.date.slice(0, 10) : '';
      if (year && !datePrefix.startsWith(year)) {
        continue;
      }
      if (from && datePrefix < from) {
        continue;
      }
      if (to && datePrefix > to) {
        continue;
      }
      if (query) {
        const book = booksMap.get(log.bookId);
        const title = book?.title?.toLowerCase() ?? '';
        const author = book?.author?.toLowerCase() ?? '';
        if (!title.includes(query) && !author.includes(query)) {
          continue;
        }
      }
      result.push(log);
    }

    return result;
  });

  protected readonly summary = computed(() => {
    const logs = this.filteredLogs();
    let totalPages = 0;
    let totalMinutes = 0;
    for (const log of logs) {
      totalPages += log.pagesRead || 0;
      totalMinutes += log.timeSpentMinutes || 0;
    }
    const locale = this.i18n.intlLocale();
    return {
      sessionsCount: logs.length,
      sessionsLabel: formatLocalizedNumber(logs.length, locale),
      pagesLabel: formatLocalizedNumber(totalPages, locale),
      totalMinutes,
      durationLabel: this.formatDuration(totalMinutes),
    };
  });

  protected readonly visibleRows = computed<SessionHistoryRow[]>(() => {
    const logs = this.filteredLogs().slice(0, this.visibleCount());
    const booksMap = this.booksById();
    const locale = this.i18n.intlLocale();
    const unknownBook = this.t().unknownBook;

    return logs.map((log) => {
      const book = booksMap.get(log.bookId);
      const percentDelta = computeReadingLogPercentDelta(log, book?.totalPages);
      return {
        log,
        bookTitle: book?.title || unknownBook,
        bookAuthor: book?.author || '',
        coverUrl: book?.coverUrl,
        formattedDate: formatLocalizedDate(log.date, true, locale),
        hasBook: book !== undefined,
        isAudiobook: isAudiobookReadingLog(log),
        percentDeltaLabel:
          percentDelta !== null ? formatPercentDeltaLabel(percentDelta, locale) : null,
      };
    });
  });

  protected readonly hasMore = computed(() => this.filteredLogs().length > this.visibleCount());

  protected readonly showingLabel = computed(() =>
    this.t()
      .showingCount.replace('{shown}', String(this.visibleRows().length))
      .replace('{total}', String(this.filteredLogs().length))
  );

  constructor() {
    this.uiState.acquireScrollLock();

    effect(() => {
      const presetYear = this.initialYear();
      if (presetYear && /^\d{4}$/.test(presetYear)) {
        this.selectedYear.set(presetYear);
      }
    });

    effect(() => {
      const sentinel = this.sentinelRef()?.nativeElement;
      const shouldObserve = this.hasMore();
      this.disconnectObserver();

      if (!sentinel || !shouldObserve || typeof IntersectionObserver === 'undefined') {
        return;
      }

      this.observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            this.loadMore();
          }
        },
        { rootMargin: '120px' }
      );
      this.observer.observe(sentinel);
    });

    queueMicrotask(() => this.closeBtnRef()?.nativeElement.focus({ preventScroll: true }));

    this.destroyRef.onDestroy(() => {
      this.uiState.releaseScrollLock();
      this.disconnectObserver();
      if (this.searchTimerId !== null) {
        clearTimeout(this.searchTimerId);
        this.searchTimerId = null;
      }
    });
  }

  protected close(): void {
    this.closeController.close(() => this.closed.emit());
  }

  protected handleEscape(event: Event): void {
    if (this.suspended()) {
      return;
    }
    event.preventDefault();
    this.close();
  }

  protected onSearchChange(value: string): void {
    this.searchInput.set(value);
    if (this.searchTimerId !== null) {
      clearTimeout(this.searchTimerId);
    }
    if (!value.trim()) {
      this.searchTimerId = null;
      this.debouncedSearch.set('');
      this.visibleCount.set(BATCH_SIZE);
      return;
    }
    this.searchTimerId = setTimeout(() => {
      this.searchTimerId = null;
      this.debouncedSearch.set(value);
      this.visibleCount.set(BATCH_SIZE);
    }, SEARCH_DEBOUNCE_MS);
  }

  protected onYearChange(value: string): void {
    this.selectedYear.set(value);
    this.visibleCount.set(BATCH_SIZE);
  }

  protected onDateFromChange(value: string): void {
    this.dateFrom.set(value);
    this.visibleCount.set(BATCH_SIZE);
  }

  protected onDateToChange(value: string): void {
    this.dateTo.set(value);
    this.visibleCount.set(BATCH_SIZE);
  }

  protected clearFilters(): void {
    if (this.searchTimerId !== null) {
      clearTimeout(this.searchTimerId);
      this.searchTimerId = null;
    }
    this.searchInput.set('');
    this.debouncedSearch.set('');
    this.selectedYear.set('');
    this.dateFrom.set('');
    this.dateTo.set('');
    this.visibleCount.set(BATCH_SIZE);
  }

  protected loadMore(): void {
    const total = this.filteredLogs().length;
    this.visibleCount.update((current) => Math.min(total, current + BATCH_SIZE));
  }

  protected onSelectBook(bookId: string): void {
    if (this.booksById().has(bookId)) {
      this.bookSelected.emit(bookId);
    }
  }

  protected onEdit(log: ReadingLog): void {
    this.editRequested.emit(log);
  }

  protected async onDelete(log: ReadingLog): Promise<void> {
    if (this.deletingId() === log.id) {
      return;
    }
    this.deletingId.set(log.id);
    try {
      await this.readingLogService.remove(log.id);
    } finally {
      this.deletingId.set(null);
    }
  }

  protected formatDuration(totalMinutes: number): string {
    const t = this.t();
    if (totalMinutes < 60) {
      return `${totalMinutes} ${t.minutesUnit}`;
    }
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return minutes > 0
      ? `${hours}${t.hoursUnit} ${minutes}${t.minutesUnit}`
      : `${hours}${t.hoursUnit}`;
  }

  private disconnectObserver(): void {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
  }
}
