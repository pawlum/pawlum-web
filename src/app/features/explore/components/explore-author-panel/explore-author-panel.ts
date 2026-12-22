import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideBookOpen,
  LucideDynamicIcon,
  LucideLoader2,
  LucideWifiOff,
  LucideX,
} from '@core/icons/lucide-icons';
import type { BookStatus } from '@domain/books/models/book.model';
import type { ExploreAuthorWorksResult, ExploreBookItem } from '../../models/explore.model';
import { lookupExploreBookStatus } from '../../utils/explore-library-lookup.utils';
import { ExploreBookCard } from '../explore-book-card/explore-book-card';

@Component({
  selector: 'app-explore-author-panel',
  standalone: true,
  imports: [LucideDynamicIcon, ExploreBookCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './explore-author-panel.html',
})
export class ExploreAuthorPanel {
  protected readonly i18n = inject(I18nService);
  protected readonly X = LucideX;
  protected readonly Loader = LucideLoader2;
  protected readonly BookOpen = LucideBookOpen;
  protected readonly WifiOff = LucideWifiOff;

  readonly authorName = input.required<string>();
  readonly result = input<ExploreAuthorWorksResult | null>(null);
  readonly isLoading = input<boolean>(false);
  readonly offline = input<boolean>(false);
  readonly libraryIndex = input.required<ReadonlyMap<string, BookStatus>>();

  readonly closePanel = output<void>();
  readonly selectBook = output<ExploreBookItem>();

  protected readonly worksCountLabel = computed(() => {
    const count = this.result()?.books.length ?? 0;
    return this.i18n.t().explore.authorPanel.worksCount.replace('{count}', String(count));
  });

  protected getStatus(book: ExploreBookItem): BookStatus | null {
    return lookupExploreBookStatus(book, this.libraryIndex());
  }

  protected onEscape(): void {
    this.closePanel.emit();
  }

  protected onClose(): void {
    this.closePanel.emit();
  }

  protected onSelectBook(book: ExploreBookItem): void {
    this.selectBook.emit(book);
  }
}
