import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import {
  LucideBookOpen,
  LucideCheck,
  LucideDynamicIcon,
  LucideEdit2,
  LucideEye,
  LucideHeadphones,
  LucidePlus,
  LucideTrash2,
} from '../../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { CoverBlobService } from '../../../../../core/services/cover-blob.service';
import { CoverColorService } from '../../../../../core/services/cover-color.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import {
  bindBookCoverRetention,
  formatRatingBadge,
  getStatusBadgeClass,
} from '../../../../../shared/utils/book-display.utils';
import { BOOK_STATUS_CONFIG, Book } from '@domain/books/models/book.model';
import { formatBookFormatsLabel } from '../../../utils/book-form.utils';

@Component({
  selector: 'app-book-detailed-card',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './book-detailed-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block catalog-card-contain',
  },
})
export class BookDetailedCardComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly appPreferences = inject(AppPreferencesService);
  private readonly coverBlob = inject(CoverBlobService);
  private readonly coverColorService = inject(CoverColorService);
  private readonly uiState = inject(UiStateService);

  readonly book = input.required<Book>();
  readonly selectionMode = input<boolean>(false);
  readonly isSelected = input<boolean>(false);

  constructor() {
    bindBookCoverRetention(this.book);
  }

  readonly viewDetails = output<string>();
  readonly toggleSelect = output<string>();
  readonly readBook = output<string>();
  readonly logReading = output<string>();
  readonly editBook = output<string>();
  readonly deleteBook = output<string>();

  protected readonly Check = LucideCheck;
  protected readonly BookOpen = LucideBookOpen;
  protected readonly Plus = LucidePlus;
  protected readonly Eye = LucideEye;
  protected readonly Headphones = LucideHeadphones;
  protected readonly Edit2 = LucideEdit2;
  protected readonly Trash2 = LucideTrash2;
  protected readonly BOOK_STATUS_CONFIG = BOOK_STATUS_CONFIG;

  protected readonly formatLabel = computed(() => {
    return formatBookFormatsLabel(this.book(), this.i18n.t().bookForm.formats);
  });

  protected readonly displayRating = computed(() => {
    const r = this.book().rating;
    return r !== undefined && r !== null && !Number.isNaN(r) && r > 0 ? r : null;
  });

  protected readonly progressPercent = computed(() => {
    const b = this.book();
    if (!b.totalPages || b.totalPages <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, (b.currentPage / b.totalPages) * 100));
  });

  protected readonly resolvedCover = computed(() => {
    const b = this.book();
    return this.coverBlob.getResolvedCover(b.coverUrl, b.id);
  });

  protected readonly bookTint = computed(() => {
    return this.coverColorService.getTint(this.book());
  });

  protected readonly getStatusBadgeClass = getStatusBadgeClass;
  protected readonly getRatingBadge = formatRatingBadge;

  protected onAuthorClick(event: Event): void {
    event.stopPropagation();
    this.uiState.openAuthorModal(this.book().author);
  }

  protected onPrimaryClick(event?: Event): void {
    if (this.selectionMode()) {
      event?.preventDefault();
      this.toggleSelect.emit(this.book().id);
      return;
    }
    this.viewDetails.emit(this.book().id);
  }
}
