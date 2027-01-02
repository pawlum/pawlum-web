import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import {
  LucideBookOpen,
  LucideClock,
  LucideDynamicIcon,
  LucideLayers,
  LucideStar,
} from '../../../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../../../core/i18n/i18n.service';
import { SagaAggregation } from '@domain/series/models/series.model';
import { SagaSegmentedProgressComponent } from '../../../saga-segmented-progress/saga-segmented-progress';
const LONG_DESCRIPTION_THRESHOLD = 240;
@Component({
  selector: 'app-saga-detail-summary',
  standalone: true,
  imports: [LucideDynamicIcon, SagaSegmentedProgressComponent],
  templateUrl: './saga-detail-summary.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SagaDetailSummaryComponent {
  readonly saga = input.required<SagaAggregation>();
  readonly isFeline = input.required<boolean>();
  readonly showFullDescription = input.required<boolean>();
  readonly descriptionToggled = output<void>();
  protected readonly i18n = inject(I18nService);
  protected readonly BookOpen = LucideBookOpen;
  protected readonly Clock = LucideClock;
  protected readonly Layers = LucideLayers;
  protected readonly Star = LucideStar;
  protected readonly segmentedProgressAriaLabel = computed<string>(() =>
    this.i18n
      .t()
      .series.card.segmentedProgressAria.replace('{percent}', String(this.saga().progressPercent))
  );

  protected readonly isLongDescription = computed<boolean>(
    () => (this.saga().metadata?.description?.length ?? 0) > LONG_DESCRIPTION_THRESHOLD
  );

  protected readonly formattedHours = computed<string>(() => {
    const minutes = this.saga().totalReadingMinutes;
    if (minutes <= 0) {
      return '0h';
    }
    const hours = minutes / 60;
    return hours >= 10 ? `${Math.round(hours)}h` : `${hours.toFixed(1)}h`;
  });
}
