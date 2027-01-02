import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { LucideDynamicIcon, LucideHeadphones } from '@core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { formatLocalizedDate } from '../../../../core/utils/date-formatter';
import { ResolveCoverPipe } from '../../../../shared/pipes/resolve-cover.pipe';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import {
  computeReadingLogPercentDelta,
  formatPercentDeltaLabel,
  isAudiobookReadingLog,
} from '@domain/books/utils/audiobook-sync.utils';

export interface RecentSessionItem {
  log: ReadingLog;
  book?: Book;
  bookTitle: string;
  bookAuthor: string;
  coverUrl?: string;
  formattedDate: string;
  isAudiobook: boolean;
  percentDeltaLabel: string | null;
}

@Component({
  selector: 'app-recent-activity-feed',
  standalone: true,
  imports: [LucideDynamicIcon, ResolveCoverPipe],
  templateUrl: './recent-activity-feed.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full',
  },
})
export class RecentActivityFeedComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly HeadphonesIcon = LucideHeadphones;

  readonly logs = input.required<ReadingLog[]>();
  readonly books = input.required<Book[]>();

  readonly bookSelected = output<Book>();
  readonly logSelected = output<ReadingLog>();
  readonly viewAllRequested = output<void>();

  protected readonly recentSessions = computed<RecentSessionItem[]>(() => {
    const booksMap = new Map<string, Book>();
    for (const b of this.books()) {
      booksMap.set(b.id, b);
    }
    const locale = this.i18n.intlLocale();

    const sortedLogs = [...this.logs()]
      .filter(
        (log) =>
          log.pagesRead > 0 || (isAudiobookReadingLog(log) && (log.timeSpentMinutes ?? 0) > 0)
      )
      .sort((a, b) => {
        if (b.date !== a.date) {
          return b.date > a.date ? 1 : -1;
        }
        return b.createdAt > a.createdAt ? 1 : b.createdAt < a.createdAt ? -1 : 0;
      })
      .slice(0, 5);

    return sortedLogs.map((log) => {
      const book = booksMap.get(log.bookId);
      const percentDelta = computeReadingLogPercentDelta(log, book?.totalPages);
      return {
        log,
        book,
        bookTitle: book?.title || 'Libro desconocido',
        bookAuthor: book?.author || '',
        coverUrl: book?.coverUrl,
        formattedDate: formatLocalizedDate(log.date, true, locale),
        isAudiobook: isAudiobookReadingLog(log),
        percentDeltaLabel:
          percentDelta !== null ? formatPercentDeltaLabel(percentDelta, locale) : null,
      };
    });
  });

  protected onItemClick(item: RecentSessionItem): void {
    if (item.book) {
      this.bookSelected.emit(item.book);
    }
    this.logSelected.emit(item.log);
  }
}
