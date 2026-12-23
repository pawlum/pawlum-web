import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { LucideBookOpen, LucideIconComponent, LucideX } from '@core/icons/lucide-icons';
import { UiStateService } from '@core/services/ui-state.service';
import { formatLocalizedDate, formatLocalizedNumber } from '@core/utils/date-formatter';
import type { Book, ReadingLog } from '@domain/books/models/book.model';
import { ResolveCoverPipe } from '@shared/pipes/resolve-cover.pipe';

const ISO_DATE_PREFIX_RE = /^(\d{4}-\d{2}-\d{2})/;

function extractDateKey(value: string | undefined | null): string | null {
  if (!value) {
    return null;
  }
  const match = ISO_DATE_PREFIX_RE.exec(value);
  return match ? match[1] : null;
}

export interface DayActivitySessionEntry {
  log: ReadingLog;
  book: Book | undefined;
  pages: number;
  minutes: number;
}

@Component({
  selector: 'app-day-activity-modal',
  standalone: true,
  imports: [LucideIconComponent, ResolveCoverPipe],
  templateUrl: './day-activity-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class DayActivityModalComponent implements OnDestroy {
  private readonly uiState = inject(UiStateService);
  protected readonly i18n = inject(I18nService);

  readonly dateIso = input.required<string>();
  readonly logs = input.required<ReadingLog[]>();
  readonly books = input.required<Book[]>();

  readonly closed = output<void>();
  readonly bookSelected = output<string>();

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  protected readonly iconX = LucideX;
  protected readonly iconBookOpen = LucideBookOpen;

  constructor() {
    this.uiState.acquireScrollLock();
    queueMicrotask(() => {
      this.closeButton()?.nativeElement.focus();
    });
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected readonly formattedDate = computed(() =>
    formatLocalizedDate(this.dateIso(), false, this.i18n.intlLocale())
  );

  private readonly booksById = computed(() => {
    const map = new Map<string, Book>();
    for (const book of this.books()) {
      map.set(book.id, book);
    }
    return map;
  });

  protected readonly dayEntries = computed<DayActivitySessionEntry[]>(() => {
    const targetDate = this.dateIso();
    const bookMap = this.booksById();
    const matching: DayActivitySessionEntry[] = [];

    for (const log of this.logs()) {
      if (extractDateKey(log.date) !== targetDate) {
        continue;
      }
      const pages = Number.isFinite(log.pagesRead) && log.pagesRead > 0 ? log.pagesRead : 0;
      const minutes =
        log.timeSpentMinutes !== undefined &&
        Number.isFinite(log.timeSpentMinutes) &&
        log.timeSpentMinutes > 0
          ? log.timeSpentMinutes
          : 0;
      matching.push({
        log,
        book: bookMap.get(log.bookId),
        pages,
        minutes,
      });
    }

    matching.sort((a, b) => (b.log.date > a.log.date ? 1 : b.log.date < a.log.date ? -1 : 0));
    return matching;
  });

  protected readonly summary = computed(() => {
    let totalPages = 0;
    let totalMinutes = 0;
    const entries = this.dayEntries();
    for (const entry of entries) {
      totalPages += entry.pages;
      totalMinutes += entry.minutes;
    }
    const locale = this.i18n.intlLocale();
    return {
      sessionCount: entries.length,
      totalPages,
      totalMinutes,
      formattedPages: formatLocalizedNumber(totalPages, locale),
      formattedMinutes: formatLocalizedNumber(totalMinutes, locale),
    };
  });

  protected formatCount(value: number): string {
    return formatLocalizedNumber(value, this.i18n.intlLocale());
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closed.emit();
    }
  }

  protected onEscape(): void {
    this.closed.emit();
  }

  protected handleClose(): void {
    this.closed.emit();
  }

  protected handleBookClick(bookId: string | undefined): void {
    if (bookId) {
      this.bookSelected.emit(bookId);
    }
  }
}
