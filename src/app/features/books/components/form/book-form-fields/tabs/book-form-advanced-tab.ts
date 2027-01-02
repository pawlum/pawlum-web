import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { I18nService } from '@core/i18n/i18n.service';
import { BookFormGroup } from '../../../../utils/book-form.utils';
import {
  BookOwnershipStatus,
  LiteraryCategory,
  SUPPORTED_PURCHASE_CURRENCIES,
} from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { normalizeShelfList } from '@domain/books/utils/tag-normalization.utils';
import { BOOK_OWNERSHIP_STATUS_VALUES } from '../../../../utils/book-form.utils';
import { TagChipsInputComponent } from '../../tag-chips-input/tag-chips-input';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';
@Component({
  selector: 'app-book-form-advanced-tab',
  standalone: true,
  imports: [ReactiveFormsModule, TagChipsInputComponent, UiSelectComponent],
  templateUrl: './book-form-advanced-tab.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BookFormAdvancedTabComponent {
  protected readonly i18n = inject(I18nService);
  private readonly booksService = inject(BooksService);
  readonly form = input.required<BookFormGroup>();
  readonly idPrefix = input.required<'create' | 'edit'>();
  readonly maxAllowedYear = input.required<number>();
  readonly maxAllowedIsoDate = input.required<string>();
  readonly selectedShelves = model<string[]>([]);
  protected readonly ownershipValues = BOOK_OWNERSHIP_STATUS_VALUES;
  protected readonly currencyOptions: readonly UiSelectOption[] = SUPPORTED_PURCHASE_CURRENCIES.map(
    (code) => ({ value: code, label: code })
  );
  protected readonly existingShelfSuggestions = computed(() => {
    const raw: string[] = [];
    for (const book of this.booksService.books()) {
      if (book.shelves?.length) {
        raw.push(...book.shelves);
      }
    }
    return normalizeShelfList(raw);
  });

  protected readonly ownershipSelectOptions = computed<readonly UiSelectOption[]>(() => {
    const labels = this.i18n.t().bookForm.ownershipStatuses;
    return [
      { value: '', label: labels.unspecified },
      ...this.ownershipValues.map((status) => ({
        value: status,
        label: labels[status],
      })),
    ];
  });

  protected onLiteraryCategoryChange(category: LiteraryCategory | ''): void {
    const control = this.form().controls.literaryCategory;
    control.setValue(category);
    control.markAsDirty();
    control.markAsTouched();
  }

  protected onOwnershipSelectChange(value: string): void {
    const control = this.form().controls.ownershipStatus;
    control.setValue(value as BookOwnershipStatus | '');
    control.markAsDirty();
    control.markAsTouched();
  }

  protected onCurrencySelectChange(value: string): void {
    const control = this.form().controls.purchaseCurrency;
    control.setValue(value.trim().toUpperCase());
    control.markAsDirty();
    control.markAsTouched();
  }
}
