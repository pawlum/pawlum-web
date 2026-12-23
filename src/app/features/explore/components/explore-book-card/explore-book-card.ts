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
import { LucideBookOpen, LucideCheckCircle2, LucideDynamicIcon } from '@core/icons/lucide-icons';
import { BOOK_STATUS_CONFIG, type BookStatus } from '@domain/books/models/book.model';
import type { ExploreBookItem } from '../../models/explore.model';
import type { ExploreRecommendationReason } from '../../models/explore-recommendations.model';
import { formatBookLanguageBadge } from '../../utils/author-bibliography.utils';

@Component({
  selector: 'app-explore-book-card',
  standalone: true,
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './explore-book-card.html',
})
export class ExploreBookCard {
  protected readonly i18n = inject(I18nService);
  protected readonly BookOpen = LucideBookOpen;
  protected readonly CheckCircle = LucideCheckCircle2;

  readonly book = input.required<ExploreBookItem>();
  readonly rank = input<number | null>(null);
  readonly reason = input<ExploreRecommendationReason | null>(null);
  readonly libraryStatus = input<BookStatus | null>(null);
  readonly compact = input<boolean>(false);
  readonly showLanguageBadge = input<boolean>(false);

  readonly selectBook = output<ExploreBookItem>();
  readonly selectAuthor = output<string>();

  protected readonly coverError = signal(false);

  protected readonly languageBadge = computed(() =>
    this.showLanguageBadge() ? formatBookLanguageBadge(this.book().language) : null
  );

  protected readonly statusBadge = computed(() => {
    const status = this.libraryStatus();
    if (!status) return null;
    const config = BOOK_STATUS_CONFIG[status];
    const statusLabel = this.i18n.t().status[status] ?? config.label;
    return {
      text: `${this.i18n.t().explore.card.inLibrary} · ${statusLabel}`,
      badgeClass: config.badgeClass,
      dotClass: config.dotClass,
    };
  });

  protected readonly reasonLabel = computed(() => {
    const r = this.reason();
    if (!r) return null;
    if (r.kind === 'author') {
      return this.i18n.t().explore.sections.forYou.reasonAuthor;
    }
    if (r.kind === 'discovery') {
      return this.i18n.t().explore.sections.discoverNew.badge;
    }
    return this.i18n.t().explore.sections.forYou.reasonGenre.replace('{seed}', r.seed);
  });

  protected readonly reasonTitle = computed(() => {
    const r = this.reason();
    if (!r) return null;
    if (r.kind === 'author') {
      return `${this.i18n.t().explore.sections.forYou.reasonAuthor} · ${r.seed}`;
    }
    if (r.kind === 'discovery') {
      return `${this.i18n.t().explore.sections.discoverNew.badge} · ${r.seed}`;
    }
    return this.i18n.t().explore.sections.forYou.reasonGenre.replace('{seed}', r.seed);
  });

  protected readonly bookAriaLabel = computed(() =>
    this.i18n.t().explore.card.viewBook.replace('{title}', this.book().title)
  );

  protected readonly authorAriaLabel = computed(() =>
    this.i18n.t().explore.card.viewAuthor.replace('{author}', this.book().author)
  );

  protected readonly pagesLabel = computed(() => {
    const pages = this.book().totalPages;
    if (!pages || pages <= 0) return null;
    return this.i18n.t().explore.card.pagesShort.replace('{pages}', String(pages));
  });

  protected onCoverError(): void {
    this.coverError.set(true);
  }

  protected onSelectBook(): void {
    this.selectBook.emit(this.book());
  }

  protected onSelectAuthor(event: Event): void {
    event.stopPropagation();
    const author = this.book().author?.trim();
    if (author) {
      this.selectAuthor.emit(author);
    }
  }
}
