import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { LucideArrowUpRight, LucideDynamicIcon } from '@core/icons/lucide-icons';
import { formatLocalizedCurrency, formatLocalizedDate } from '@core/utils/date-formatter';
import { Book, BookOwnershipStatus, LiteraryCategory } from '@domain/books/models/book.model';
import { BookReadHistorySectionComponent } from '../../../book-read-history-section/book-read-history-section';

@Component({
  selector: 'app-book-detail-metadata-block',
  standalone: true,
  imports: [BookReadHistorySectionComponent, LucideDynamicIcon],
  templateUrl: './book-detail-metadata-block.html',
  styleUrl: './book-detail-metadata-block.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block space-y-6' },
})
export class BookDetailMetadataBlockComponent {
  readonly book = input.required<Book>();
  readonly genreSelected = output<string>();
  readonly shelfSelected = output<string>();
  readonly seriesSelected = output<string>();
  readonly reconsiderRequested = output<void>();
  protected readonly i18n = inject(I18nService);
  protected readonly ArrowUpRight = LucideArrowUpRight;
  protected readonly isSynopsisExpanded = signal(false);
  protected readonly synopsisNeedsCollapse = computed(
    () => (this.book().synopsis?.trim().length ?? 0) > 220
  );

  protected toggleSynopsis(): void {
    this.isSynopsisExpanded.update((expanded) => !expanded);
  }
  protected getSeriesLabel(book: Book): string {
    const name = book.series?.name?.trim();
    if (!name) return '';
    const volume = book.series?.volumeNumber
      ? ` · ${this.i18n.t().bookDetail.volumePrefix} ${book.series.volumeNumber}`
      : '';
    return `${name}${volume}`;
  }
  protected formatDate(date?: string): string {
    return formatLocalizedDate(date, true, this.i18n.intlLocale());
  }
  protected getLiteraryCategoryLabel(category: LiteraryCategory): string {
    return this.i18n.t().bookDetail.literaryCategories[category];
  }
  protected getOwnershipStatusLabel(status: BookOwnershipStatus): string {
    return this.i18n.t().bookDetail.ownershipStatuses[status];
  }
  protected formatPurchaseAmount(amount: number, currency?: string): string {
    return formatLocalizedCurrency(amount, currency || 'EUR', this.i18n.intlLocale());
  }
}
