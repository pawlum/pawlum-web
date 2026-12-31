import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18nService } from '../../../../../../core/i18n/i18n.service';
import { SeriesPublicationStatus } from '@domain/series/models/series.model';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';

@Component({
  selector: 'app-saga-detail-metadata-panel',
  standalone: true,
  imports: [FormsModule, UiSelectComponent],
  templateUrl: './saga-detail-metadata-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SagaDetailMetadataPanelComponent {
  readonly editName = model.required<string>();
  readonly editExpectedVolumes = model.required<string | number | null>();
  readonly editPublicationStatus = model.required<SeriesPublicationStatus | ''>();
  readonly editDescription = model.required<string>();
  readonly editNotes = model.required<string>();
  readonly isSavingMetadata = input.required<boolean>();
  readonly cancelled = output<void>();
  readonly saved = output<void>();
  protected readonly i18n = inject(I18nService);
  protected readonly publicationStatusOptions = computed<readonly UiSelectOption[]>(() => [
    { value: '', label: '—' },
    { value: 'ongoing', label: this.i18n.t().crossFeature.publicationStatus.ongoing },
    { value: 'completed', label: this.i18n.t().crossFeature.publicationStatus.completed },
    { value: 'hiatus', label: this.i18n.t().crossFeature.publicationStatus.hiatus },
  ]);
  protected setPublicationStatus(value: string): void {
    if (value === '' || value === 'ongoing' || value === 'completed' || value === 'hiatus')
      this.editPublicationStatus.set(value);
  }
}
