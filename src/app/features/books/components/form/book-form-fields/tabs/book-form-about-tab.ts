import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  viewChild,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { I18nService } from '@core/i18n/i18n.service';
import { BookFormGroup } from '../../../../utils/book-form.utils';
import { BookStatus } from '@domain/books/models/book.model';
import {
  canonicalizeBookFormat,
  deduplicateBookFormats,
} from '@domain/books/utils/book-format.utils';
import {
  BOOK_STATUS_VALUES,
  applyStatusAutofillToForm,
  extractFormFormats,
} from '../../../../utils/book-form.utils';
import { CoverPickerComponent } from '../../cover-picker/cover-picker';
import { TagChipsInputComponent } from '../../tag-chips-input/tag-chips-input';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';
import { BookFormEditorialComponent } from './book-form-editorial';
@Component({
  selector: 'app-book-form-about-tab',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    CoverPickerComponent,
    TagChipsInputComponent,
    UiSelectComponent,
    BookFormEditorialComponent,
  ],
  templateUrl: './book-form-about-tab.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BookFormAboutTabComponent {
  protected readonly i18n = inject(I18nService);
  readonly form = input.required<BookFormGroup>();
  readonly idPrefix = input.required<'create' | 'edit'>();
  readonly mode = input.required<'create' | 'edit'>();
  readonly maxAllowedYear = input.required<number>();
  readonly maxAllowedIsoDate = input.required<string>();
  readonly selectedGenres = model<string[]>([]);
  readonly titleInput = viewChild<ElementRef<HTMLInputElement>>('titleInput');
  readonly startDateInput = viewChild<ElementRef<HTMLInputElement>>('startDateInput');
  readonly endDateInput = viewChild<ElementRef<HTMLInputElement>>('endDateInput');
  protected readonly statusValues = BOOK_STATUS_VALUES;
  protected readonly formatOptions = ['Físico', 'Ebook', 'Audiolibro'] as const;
  protected readonly statusSelectOptions = computed<readonly UiSelectOption[]>(() =>
    this.statusValues.map((statusValue) => ({
      value: statusValue,
      label: this.i18n.t().status[statusValue],
    }))
  );

  protected onStatusSelectChange(value: string): void {
    const status = value as BookStatus;
    this.form().controls.status.setValue(status);
    this.onStatusChange(status);
  }

  protected onStatusChange(status: BookStatus): void {
    applyStatusAutofillToForm(this.form(), status, this.mode() === 'edit');
  }

  protected get discardReasonPresets(): readonly string[] {
    const presets = this.i18n.t().bookForm.discardReasonPresets;
    return [presets.discontinuedSaga, presets.noLongerInterested, presets.notForMe];
  }

  protected applyDiscardReasonPreset(preset: string): void {
    const control = this.form().controls.discardReason;
    const current = (control.value ?? '').trim();
    if (!current || this.discardReasonPresets.includes(current)) {
      control.setValue(preset);
      control.markAsDirty();
      control.markAsTouched();
    }
  }

  protected onCoverUrlChange(coverUrl: string): void {
    this.form().controls.coverUrl.setValue(coverUrl);
  }

  protected isFormatSelected(canonicalFormat: string): boolean {
    const { formats } = extractFormFormats(
      this.form().controls.formats.value,
      this.form().controls.format.value
    );
    return formats.some(
      (fmt) => canonicalizeBookFormat(fmt).toLowerCase() === canonicalFormat.toLowerCase()
    );
  }

  protected toggleFormat(canonicalFormat: string): void {
    const { formats } = extractFormFormats(
      this.form().controls.formats.value,
      this.form().controls.format.value
    );
    const key = canonicalFormat.toLowerCase();
    const exists = formats.some((fmt) => canonicalizeBookFormat(fmt).toLowerCase() === key);

    let nextFormats: string[];
    if (exists) {
      if (formats.length <= 1) {
        return;
      }
      nextFormats = formats.filter((fmt) => canonicalizeBookFormat(fmt).toLowerCase() !== key);
    } else {
      nextFormats = deduplicateBookFormats([...formats, canonicalFormat]);
    }

    const primary = nextFormats[0] ?? 'Físico';
    this.form().patchValue({
      formats: nextFormats,
      format: primary,
    });
    this.form().controls.formats.markAsDirty();
    this.form().controls.formats.markAsTouched();
    this.form().controls.format.markAsDirty();
  }

  protected getFormatOptionLabel(canonicalFormat: 'Físico' | 'Ebook' | 'Audiolibro'): string {
    const formats = this.i18n.t().bookForm.formats;
    switch (canonicalFormat) {
      case 'Físico':
        return formats.physical;
      case 'Ebook':
        return formats.ebook;
      case 'Audiolibro':
        return formats.audiobook;
    }
  }
}
