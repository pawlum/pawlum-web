import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { I18nService } from '@core/i18n/i18n.service';
import { BookFormGroup } from '../../../../utils/book-form.utils';
@Component({
  selector: 'app-book-form-editorial',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './book-form-editorial.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BookFormEditorialComponent {
  protected readonly i18n = inject(I18nService);
  readonly form = input.required<BookFormGroup>();
  readonly idPrefix = input.required<'create' | 'edit'>();
}
