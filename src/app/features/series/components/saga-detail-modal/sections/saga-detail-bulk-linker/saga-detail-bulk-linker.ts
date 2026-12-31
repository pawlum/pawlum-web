import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideBookOpen,
  LucideChevronDown,
  LucideChevronUp,
  LucideDynamicIcon,
  LucideLink2,
  LucidePlus,
  LucideSearch,
} from '../../../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../../../core/i18n/i18n.service';
import { Book } from '@domain/books/models/book.model';
import { ResolveCoverPipe } from '@shared/pipes/resolve-cover.pipe';

@Component({
  selector: 'app-saga-detail-bulk-linker',
  standalone: true,
  imports: [FormsModule, LucideDynamicIcon, ResolveCoverPipe],
  templateUrl: './saga-detail-bulk-linker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SagaDetailBulkLinkerComponent {
  readonly showBulkLinker = input.required<boolean>();
  readonly bulkLinkerQuery = input.required<string>();
  readonly linkableBooks = input.required<readonly Book[]>();
  readonly toggled = output<void>();
  readonly queryChanged = output<string>();
  readonly bookLinked = output<string>();
  protected readonly i18n = inject(I18nService);
  protected readonly BookOpen = LucideBookOpen;
  protected readonly ChevronDown = LucideChevronDown;
  protected readonly ChevronUp = LucideChevronUp;
  protected readonly Link2 = LucideLink2;
  protected readonly Plus = LucidePlus;
  protected readonly Search = LucideSearch;
}
