import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { CatalogFilterCriteria } from '../../../models/catalog-filter.model';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';
import { NamedCountOption, PublicationYearBounds } from './catalog-advanced-filters-modal';
interface PagePreset {
  key: 'under200' | '200to400' | '400to600' | 'over600';
  min?: number;
  max?: number;
}

@Component({
  selector: 'app-catalog-advanced-filters-ranges',
  standalone: true,
  imports: [UiSelectComponent],
  templateUrl: './catalog-advanced-filters-ranges.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogAdvancedFiltersRangesComponent {
  protected readonly i18n = inject(I18nService);
  readonly criteria = input.required<CatalogFilterCriteria>();
  readonly publicationYearBounds = input<PublicationYearBounds>({});
  readonly availableReadingYears = input<number[]>([]);
  readonly availablePublishers = input<NamedCountOption[]>([]);
  readonly criteriaChange = output<Partial<CatalogFilterCriteria>>();
  protected readonly pagePresets: readonly PagePreset[] = [
    { key: 'under200', min: undefined, max: 199 },
    { key: '200to400', min: 200, max: 400 },
    { key: '400to600', min: 400, max: 600 },
    { key: 'over600', min: 600, max: undefined },
  ];

  protected readonly readingYearSelectOptions = computed<readonly UiSelectOption[]>(() => [
    { value: '', label: this.i18n.t().catalog.advancedModal.readingYearAll },
    ...this.availableReadingYears().map((year) => ({
      value: String(year),
      label: String(year),
    })),
  ]);

  protected readonly publisherSelectOptions = computed<readonly UiSelectOption[]>(() => [
    { value: '', label: this.i18n.t().catalog.advancedModal.publisherAll },
    ...this.availablePublishers().map((pub) => ({
      value: pub.name,
      label: `${pub.name} (${pub.count})`,
    })),
  ]);

  protected onPubYearMinInput(event: Event): void {
    const value = this.parseOptionalInt((event.target as HTMLInputElement).value);
    this.criteriaChange.emit({ publicationYearMin: value });
  }

  protected onPubYearMaxInput(event: Event): void {
    const value = this.parseOptionalInt((event.target as HTMLInputElement).value);
    this.criteriaChange.emit({ publicationYearMax: value });
  }

  protected onReadingYearChange(value: string): void {
    const readingYear = this.parseOptionalInt(value);
    this.criteriaChange.emit({ readingYear });
  }

  protected onPagesMinInput(event: Event): void {
    const value = this.parseOptionalInt((event.target as HTMLInputElement).value);
    this.criteriaChange.emit({ pagesMin: value });
  }

  protected onPagesMaxInput(event: Event): void {
    const value = this.parseOptionalInt((event.target as HTMLInputElement).value);
    this.criteriaChange.emit({ pagesMax: value });
  }

  protected isPagePresetActive(preset: PagePreset): boolean {
    const c = this.criteria();
    return c.pagesMin === preset.min && c.pagesMax === preset.max;
  }

  protected onPagePresetSelect(preset: PagePreset): void {
    if (this.isPagePresetActive(preset)) {
      this.criteriaChange.emit({ pagesMin: undefined, pagesMax: undefined });
      return;
    }
    this.criteriaChange.emit({ pagesMin: preset.min, pagesMax: preset.max });
  }

  protected getPagePresetLabel(preset: PagePreset): string {
    const m = this.i18n.t().catalog.advancedModal;
    switch (preset.key) {
      case 'under200':
        return m.pagesUnder200;
      case '200to400':
        return m.pages200To400;
      case '400to600':
        return m.pages400To600;
      case 'over600':
        return m.pagesOver600;
    }
  }

  protected onPublisherChange(value: string): void {
    this.criteriaChange.emit({ publisher: value || undefined });
  }

  private parseOptionalInt(raw: string): number | undefined {
    const trimmed = raw.trim();
    if (!trimmed) {
      return undefined;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return undefined;
    }
    return parsed;
  }
}
