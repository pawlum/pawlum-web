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
import { formatLocalizedDate } from '@core/utils/date-formatter';
import { ReadingLog } from '@domain/books/models/book.model';

@Component({
  selector: 'app-book-detail-sessions-section',
  standalone: true,
  templateUrl: './book-detail-sessions-section.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class BookDetailSessionsSectionComponent {
  readonly bookLogs = input.required<ReadingLog[]>();
  readonly editRequested = output<ReadingLog>();
  readonly deleteRequested = output<string>();
  protected readonly i18n = inject(I18nService);
  protected readonly showAllLogs = signal(false);
  protected readonly visibleBookLogs = computed(() =>
    this.showAllLogs() ? this.bookLogs() : this.bookLogs().slice(0, 2)
  );
  protected toggleLogsExpanded(): void {
    this.showAllLogs.update((expanded) => !expanded);
  }
  protected formatDate(date?: string): string {
    return formatLocalizedDate(date, true, this.i18n.intlLocale());
  }
}
