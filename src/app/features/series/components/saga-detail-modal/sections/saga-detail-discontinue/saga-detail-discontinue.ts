import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { I18nService } from '../../../../../../core/i18n/i18n.service';
import { SagaAggregation } from '@domain/series/models/series.model';
@Component({
  selector: 'app-saga-detail-discontinue',
  standalone: true,
  templateUrl: './saga-detail-discontinue.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SagaDetailDiscontinueComponent {
  readonly saga = input.required<SagaAggregation>();
  readonly showDiscontinuePanel = input.required<boolean>();
  readonly cascadeDiscardPending = input.required<boolean>();
  readonly isUpdatingSagaStatus = input.required<boolean>();
  readonly opened = output<void>();
  readonly cancelled = output<void>();
  readonly cascadeChanged = output<Event>();
  readonly confirmed = output<void>();
  protected readonly i18n = inject(I18nService);
}
