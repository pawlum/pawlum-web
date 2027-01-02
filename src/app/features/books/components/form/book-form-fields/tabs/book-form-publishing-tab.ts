import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { I18nService } from '@core/i18n/i18n.service';
import { BookFormGroup } from '../../../../utils/book-form.utils';
import { ExistingSeriesOption, SeriesService } from '@domain/series/services/series.service';
import { BooksService } from '@domain/books/services/books.service';
import {
  MAX_BOOK_TRANSLATORS_COUNT,
  applySeriesInputToForm,
  applySeriesOptionToForm,
  normalizeTranslatorList,
} from '../../../../utils/book-form.utils';
import { TagChipsInputComponent } from '../../tag-chips-input/tag-chips-input';
@Component({
  selector: 'app-book-form-publishing-tab',
  standalone: true,
  imports: [ReactiveFormsModule, TagChipsInputComponent],
  templateUrl: './book-form-publishing-tab.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BookFormPublishingTabComponent {
  protected readonly i18n = inject(I18nService);
  private readonly seriesService = inject(SeriesService);
  private readonly booksService = inject(BooksService);
  readonly form = input.required<BookFormGroup>();
  readonly idPrefix = input.required<'create' | 'edit'>();
  readonly maxAllowedYear = input.required<number>();
  readonly selectedTranslators = model<string[]>([]);
  readonly isbnLookupRequested = output<void>();
  readonly publicationYearInput = viewChild<ElementRef<HTMLInputElement>>('publicationYearInput');
  protected readonly maxTranslatorsCount = MAX_BOOK_TRANSLATORS_COUNT;
  protected readonly existingSeriesOptions = this.seriesService.existingSeriesOptions;
  protected readonly existingTranslatorSuggestions = computed(() => {
    const raw: string[] = [];
    for (const book of this.booksService.books()) {
      if (book.translators?.length) {
        raw.push(...book.translators);
      }
    }
    return normalizeTranslatorList(raw);
  });

  protected readonly quickPickSeriesOptions = computed(() =>
    this.existingSeriesOptions().slice(0, 5)
  );

  protected onSeriesNameInput(rawName: string): void {
    applySeriesInputToForm(this.form(), rawName, this.existingSeriesOptions());
  }

  protected selectSeriesOption(option: ExistingSeriesOption): void {
    applySeriesOptionToForm(this.form(), option);
  }

  protected triggerInlineIsbnLookup(): void {
    this.isbnLookupRequested.emit();
  }
}
