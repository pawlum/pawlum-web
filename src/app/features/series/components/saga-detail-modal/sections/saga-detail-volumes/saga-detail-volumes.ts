import { getBookProgressPercent } from '../../saga-detail-modal.utils';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import {
  LucideBookOpen,
  LucideCheck,
  LucideDynamicIcon,
  LucideFileText,
  LucidePlus,
  LucideSlidersHorizontal,
  LucideStar,
  LucideUnlink,
} from '../../../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../../../core/i18n/i18n.service';
import { BookStatus } from '@domain/books/models/book.model';
import { SagaAggregation } from '@domain/series/models/series.model';
import { ResolveCoverPipe } from '@shared/pipes/resolve-cover.pipe';
import { getStatusBadgeClass } from '@shared/utils/book-display.utils';

@Component({
  selector: 'app-saga-detail-volumes',
  standalone: true,
  imports: [LucideDynamicIcon, ResolveCoverPipe],
  templateUrl: './saga-detail-volumes.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SagaDetailVolumesComponent {
  readonly saga = input.required<SagaAggregation>();
  readonly isFeline = input.required<boolean>();
  readonly isOrganizeMode = input.required<boolean>();
  readonly organizeToggled = output<void>();
  readonly openBook = output<string>();
  readonly volumeCommitted = output<{ bookId: string; value: string }>();
  readonly bookUnlinked = output<string>();
  readonly missingVolumeAdded = output<number>();
  protected readonly i18n = inject(I18nService);
  protected readonly BookOpen = LucideBookOpen;
  protected readonly Check = LucideCheck;
  protected readonly FileText = LucideFileText;
  protected readonly Plus = LucidePlus;
  protected readonly SlidersHorizontal = LucideSlidersHorizontal;
  protected readonly Star = LucideStar;
  protected readonly Unlink = LucideUnlink;
  protected readonly getBookStatusClass = getStatusBadgeClass;
  protected getBookStatusLabel(status: BookStatus): string {
    return this.i18n.t().status[status];
  }
  protected readonly getBookProgressPercent = getBookProgressPercent;
}
