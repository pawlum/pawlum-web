import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  OnDestroy,
  output,
  signal,
} from '@angular/core';
import { I18nService } from '../../../../core/i18n/i18n.service';
import {
  LucideDynamicIcon,
  LucideEye,
  LucideHeadphones,
} from '../../../../core/icons/lucide-icons';
import { UiStateService } from '../../../../core/services/ui-state.service';
import { ThemeService } from '../../../../core/services/theme.service';
import { ResolveCoverPipe } from '../../../../shared/pipes/resolve-cover.pipe';
import { Book, BOOK_STATUS_CONFIG } from '@domain/books/models/book.model';
import { formatBookFormatsLabel } from '../../../books/utils/book-form.utils';
import { YarnProgressBarComponent } from './yarn-progress-bar.component';

@Component({
  selector: 'app-currently-reading-hero',
  standalone: true,
  imports: [LucideDynamicIcon, ResolveCoverPipe, YarnProgressBarComponent],
  templateUrl: './currently-reading-hero.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full',
  },
})
export class CurrentlyReadingHeroComponent implements OnDestroy {
  protected readonly i18n = inject(I18nService);
  private readonly uiState = inject(UiStateService);
  private readonly themeService = inject(ThemeService);
  protected readonly isFelineTheme = computed<boolean>(
    () => this.themeService.themePack() === 'feline'
  );
  protected readonly BOOK_STATUS_CONFIG = BOOK_STATUS_CONFIG;
  protected readonly Eye = LucideEye;
  protected readonly Headphones = LucideHeadphones;

  readonly activeBook = input<Book | null>(null);
  readonly otherActiveBooks = input<Book[]>([]);
  readonly pendingBooks = input<Book[]>([]);
  readonly totalBooksCount = input<number>(0);

  readonly pageUpdated = output<{ bookId: string; newPage: number }>();
  readonly bookSelected = output<Book>();
  readonly startReading = output<Book>();
  readonly openFullLog = output<Book>();
  readonly openBookDetail = output<Book>();
  readonly readBook = output<Book>();
  readonly listenBook = output<Book>();
  readonly openCreateModal = output<void>();

  protected readonly pageInputValue = signal<number>(0);
  protected readonly pageInputTouched = signal<boolean>(false);
  protected readonly isCompletionModalOpen = signal<boolean>(false);

  constructor() {
    effect(() => {
      const book = this.activeBook();
      if (book) {
        this.pageInputValue.set(book.currentPage);
        this.pageInputTouched.set(false);
      }
    });
  }

  ngOnDestroy(): void {
    if (this.isCompletionModalOpen()) {
      this.uiState.releaseScrollLock();
    }
  }

  protected readonly progressPercentage = computed<number>(() => {
    const book = this.activeBook();
    if (!book || book.totalPages <= 0) {
      return 0;
    }
    return Math.min(100, Math.round((book.currentPage / book.totalPages) * 100));
  });

  protected readonly activeFormatLabel = computed<string>(() => {
    const book = this.activeBook();
    if (!book) {
      return '';
    }
    return formatBookFormatsLabel(book, this.i18n.t().bookForm.formats);
  });

  protected readonly isPageUpdateValid = computed<boolean>(() => {
    const book = this.activeBook();
    if (!book) {
      return false;
    }
    const val = this.pageInputValue();
    return val > book.currentPage && val <= book.totalPages;
  });

  protected getFormatLabel(book: Book): string {
    return formatBookFormatsLabel(book, this.i18n.t().bookForm.formats);
  }

  protected calculateBookProgress(book: Book): number {
    if (book.totalPages <= 0) {
      return 0;
    }
    return Math.min(100, Math.round((book.currentPage / book.totalPages) * 100));
  }

  protected viewDetailsAria(book: Book): string {
    return `${this.i18n.t().dashboard.viewBookDetailAriaPrefix} ${book.title}`;
  }

  protected onPageInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    const value = parseInt(target.value, 10);
    this.pageInputValue.set(Number.isNaN(value) ? 0 : value);
    this.pageInputTouched.set(true);
  }

  protected submitPageUpdate(): void {
    const book = this.activeBook();
    if (!book) {
      return;
    }

    this.pageInputTouched.set(true);

    if (!this.isPageUpdateValid()) {
      return;
    }

    const val = this.pageInputValue();
    if (val >= book.totalPages) {
      this.uiState.acquireScrollLock();
      this.isCompletionModalOpen.set(true);
      return;
    }

    this.pageUpdated.emit({ bookId: book.id, newPage: val });
  }

  protected confirmCompletion(): void {
    const book = this.activeBook();
    if (!book) {
      return;
    }

    this.uiState.releaseScrollLock();
    this.isCompletionModalOpen.set(false);
    this.pageUpdated.emit({ bookId: book.id, newPage: book.totalPages });
  }

  protected cancelCompletion(): void {
    if (this.isCompletionModalOpen()) {
      this.uiState.releaseScrollLock();
      this.isCompletionModalOpen.set(false);
    }
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.cancelCompletion();
    }
  }
}
