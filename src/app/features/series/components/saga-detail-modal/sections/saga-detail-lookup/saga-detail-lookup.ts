import { getPublicationStatusBadgeClass } from '../../saga-detail-modal.utils';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import {
  LucideCheck,
  LucideDynamicIcon,
  LucideGlobe,
  LucideX,
} from '../../../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../../../core/i18n/i18n.service';
import { SeriesPublicationStatus } from '@domain/series/models/series.model';
import {
  SagaMetadataCandidate,
  SagaMetadataLookupStatus,
} from '../../../../models/series-metadata-lookup.model';
@Component({
  selector: 'app-saga-detail-lookup',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './saga-detail-lookup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SagaDetailLookupComponent {
  readonly lookupStatus = input.required<SagaMetadataLookupStatus>();
  readonly lookupCandidates = input.required<SagaMetadataCandidate[]>();
  readonly lookupAppliedFeedback = input.required<boolean>();
  readonly dismissed = output<void>();
  readonly candidateApplied = output<SagaMetadataCandidate>();
  protected readonly i18n = inject(I18nService);
  protected readonly Check = LucideCheck;
  protected readonly Globe = LucideGlobe;
  protected readonly X = LucideX;
  protected getPublicationStatusLabel(status: SeriesPublicationStatus): string {
    return this.i18n.t().crossFeature.publicationStatus[status];
  }

  protected readonly getPublicationStatusBadgeClass = getPublicationStatusBadgeClass;
}
