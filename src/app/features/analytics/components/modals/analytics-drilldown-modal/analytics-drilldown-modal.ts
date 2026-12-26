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
import { RouterLink } from '@angular/router';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import { getStatusBadgeClass } from '../../../../../shared/utils/book-display.utils';
import { ResolveCoverPipe } from '@shared/pipes/resolve-cover.pipe';
import { formatLocalizedDate } from '../../../../../core/utils/date-formatter';
import { createSheetCloseController } from '../../../../../core/utils/sheet-close.utils';
import { Book, BookStatus } from '@domain/books/models/book.model';
import { AnalyticsDrilldownFilter, AnalyticsDrilldownItem } from '../../../models/analytics.model';
import { AnalyticsService } from '../../../services/analytics.service';

@Component({
  selector: 'app-analytics-drilldown-modal',
  standalone: true,
  imports: [RouterLink, ResolveCoverPipe],
  templateUrl: './analytics-drilldown-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class AnalyticsDrilldownModalComponent implements OnDestroy {
  private readonly analyticsService = inject(AnalyticsService);
  private readonly uiState = inject(UiStateService);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;
  protected readonly i18n = inject(I18nService);

  readonly filter = input.required<AnalyticsDrilldownFilter>();
  readonly closed = output<void>();
  readonly bookSelected = output<Book>();

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  protected readonly getStatusBadgeClass = getStatusBadgeClass;

  constructor() {
    this.uiState.acquireScrollLock();
    queueMicrotask(() => {
      this.closeButton()?.nativeElement.focus();
    });
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected readonly matchingItems = computed<AnalyticsDrilldownItem[]>(() =>
    this.analyticsService.getDrilldownItems(this.filter())
  );

  protected readonly matchingBooks = computed<Book[]>(() =>
    this.matchingItems().map((item) => item.book)
  );

  protected readonly dateSummary = computed<{
    totalPages: number;
    totalMinutes: number;
    hasEstimated: boolean;
  } | null>(() => {
    if (this.filter().kind !== 'date') {
      return null;
    }
    const items = this.matchingItems();
    let totalPages = 0;
    let totalMinutes = 0;
    let hasEstimated = false;
    for (const item of items) {
      totalPages += item.pagesInContext ?? 0;
      totalMinutes += item.minutesInContext ?? 0;
      if (item.isEstimated) {
        hasEstimated = true;
      }
    }
    return { totalPages, totalMinutes, hasEstimated };
  });

  protected readonly filterHeading = computed<string>(() => {
    const f = this.filter();
    const t = this.i18n.t();
    switch (f.kind) {
      case 'genre':
        return f.genre;
      case 'author':
        return f.author;
      case 'format': {
        const formatLabels: Record<string, string> = {
          physical: t.bookForm.formats.physical,
          ebook: t.bookForm.formats.ebook,
          audiobook: t.bookForm.formats.audiobook,
        };
        return formatLabels[f.formatKey] ?? f.formatKey;
      }
      case 'status':
        return t.status[f.status];
      case 'rating-bucket':
        return f.label;
      case 'length-bucket': {
        const lenLabels: Record<string, string> = {
          short: t.stats.lengthLongevity.shortBucket,
          medium: t.stats.lengthLongevity.mediumBucket,
          long: t.stats.lengthLongevity.longBucket,
          epic: t.stats.lengthLongevity.epicBucket,
        };
        return lenLabels[f.bucket] ?? f.bucket;
      }
      case 'era':
        return f.era;
      case 'date':
        return formatLocalizedDate(f.date, false, this.i18n.intlLocale());
      case 'publisher':
        return f.publisher;
      case 'book-ids':
        return f.title;
    }
  });

  protected readonly catalogQueryParams = computed<Record<string, string> | null>(
    (): Record<string, string> | null => {
      const f = this.filter();
      if (f.kind === 'genre') {
        return { genre: f.genre };
      }
      if (f.kind === 'author') {
        return { q: f.author };
      }
      if (f.kind === 'status') {
        return { status: f.status };
      }
      if (f.kind === 'publisher') {
        return { q: f.publisher };
      }
      return null;
    }
  );

  protected getStatusLabel(status: BookStatus): string {
    return this.i18n.t().status[status];
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.handleClose();
    }
  }

  protected onEscape(): void {
    this.handleClose();
  }

  protected handleClose(): void {
    this.closeController.close(() => {
      this.closed.emit();
    });
  }

  protected handleBookClick(book: Book): void {
    this.bookSelected.emit(book);
  }
}
