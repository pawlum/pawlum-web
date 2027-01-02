import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  LucideDynamicIcon,
  LucideEdit2,
  LucideEye,
  LucidePlus,
  LucideRotateCcw,
  LucideSearch,
  LucideTrash2,
} from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import {
  formatRatingBadge,
  getStatusBadgeClass,
} from '../../../../shared/utils/book-display.utils';
import { BookCompactRowComponent } from '../../components/cards/book-compact-row/book-compact-row';
import { BookDetailModalComponent } from '../../components/modals/book-detail-modal/book-detail-modal';
import { BookDetailedCardComponent } from '../../components/cards/book-detailed-card/book-detailed-card';
import { BookEditModalComponent } from '../../components/modals/book-edit-modal/book-edit-modal';
import { BookGridCardComponent } from '../../components/cards/book-grid-card/book-grid-card';
import { CatalogAdvancedFiltersModalComponent } from '../../components/modals/catalog-advanced-filters-modal/catalog-advanced-filters-modal';
import {
  CustomShelvesModalComponent,
  ShelfRenamedEvent,
} from '../../components/modals/custom-shelves-modal/custom-shelves-modal';
import { CatalogBulkActionBarComponent } from '../../components/catalog/catalog-bulk-action-bar/catalog-bulk-action-bar';
import { CatalogShelvesStripComponent } from '../../components/catalog/catalog-shelves-strip/catalog-shelves-strip';
import { CatalogToolbarComponent } from '../../components/catalog/catalog-toolbar/catalog-toolbar';
import { ReadingLogEditorComponent } from '../../components/modals/reading-log-editor/reading-log-editor';
import {
  BOOK_STATUS_CONFIG,
  Book,
  BookFormat,
  BookStatus,
  ReadingLog,
} from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { CatalogFilterCriteria } from '../../models/catalog-filter.model';
import { BooksPageActionsService } from '../../services/books-page-actions.service';
import { CatalogFilterService } from '../../services/catalog-filter.service';
import { translateBookFormat } from '../../utils/book-form.utils';
import {
  applyCatalogQueryParamsToFilter,
  attachCatalogSentinelObserver,
  computeAvailableFormats,
  computePublicationYearBounds,
  groupLogsByBookId,
  removeShelfFromSelection,
  renameShelfInSelection,
  toggleIdInReadonlySet,
} from '../../utils/books-shelf-filter.utils';

export const INITIAL_VISIBLE_BOOKS = 36;
export const VISIBLE_BOOKS_STEP = 24;

@Component({
  selector: 'app-books-page',
  standalone: true,
  imports: [
    LucideDynamicIcon,
    BookEditModalComponent,
    BookDetailModalComponent,
    ReadingLogEditorComponent,
    CatalogToolbarComponent,
    CatalogShelvesStripComponent,
    CatalogBulkActionBarComponent,
    CatalogAdvancedFiltersModalComponent,
    CustomShelvesModalComponent,
    BookGridCardComponent,
    BookDetailedCardComponent,
    BookCompactRowComponent,
  ],
  templateUrl: './books-page.html',
  styleUrl: './books-page.css',
  providers: [BooksPageActionsService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onDocumentEscape()' },
})
export class BooksPage {
  private readonly booksService = inject(BooksService);
  private readonly readingLogService = inject(ReadingLogService);
  private readonly actions = inject(BooksPageActionsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly catalogFilterService = inject(CatalogFilterService);
  protected readonly i18n = inject(I18nService);

  private readonly catalogSentinel = viewChild<ElementRef<HTMLElement>>('catalogSentinel');
  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  protected readonly BOOK_STATUS_CONFIG = BOOK_STATUS_CONFIG;
  protected readonly Plus = LucidePlus;
  protected readonly Eye = LucideEye;
  protected readonly Edit2 = LucideEdit2;
  protected readonly Trash2 = LucideTrash2;
  protected readonly Search = LucideSearch;
  protected readonly RotateCcw = LucideRotateCcw;
  protected readonly getStatusBadgeClass = getStatusBadgeClass;

  protected readonly books = this.catalogFilterService.filteredBooks;
  protected readonly visibleLimit = signal<number>(INITIAL_VISIBLE_BOOKS);
  protected readonly visibleBooks = computed(() => this.books().slice(0, this.visibleLimit()));
  protected readonly hasMoreBooks = computed(
    () => this.visibleBooks().length < this.books().length
  );
  protected readonly allBooks = this.booksService.books;
  protected readonly readingLogs = this.readingLogService.readingLogs;
  protected readonly availableFormats = computed(() =>
    computeAvailableFormats(this.booksService.books())
  );
  protected readonly publicationYearBounds = computed(
    () => computePublicationYearBounds(this.booksService.books()),
    { equal: (a, b) => a.min === b.min && a.max === b.max }
  );

  protected readonly isAdvancedFiltersOpen = signal<boolean>(false);
  protected readonly isShelvesModalOpen = signal<boolean>(false);
  protected readonly selectedBookForDetailId = signal<string | null>(null);
  protected readonly selectedBookForEditId = signal<string | null>(null);
  protected readonly isSelectionMode = signal<boolean>(false);
  protected readonly selectedBookIds = signal<ReadonlySet<string>>(new Set());
  protected readonly selectedCount = computed(() => this.selectedBookIds().size);
  protected readonly areAllVisibleSelected = computed(() => {
    const visible = this.visibleBooks();
    const selected = this.selectedBookIds();
    return visible.length > 0 && visible.every((book) => selected.has(book.id));
  });
  protected readonly availableGenres = computed(() =>
    this.catalogFilterService.genreFrequencyList().map((entry) => entry.tag)
  );
  protected readonly availableShelves = computed(() =>
    this.catalogFilterService.shelfFrequencyList().map((entry) => entry.tag)
  );
  protected readonly showReadingLogEditor = signal<boolean>(false);
  protected readonly readingLogBookId = signal<string | undefined>(undefined);
  protected readonly editingReadingLog = signal<ReadingLog | undefined>(undefined);
  protected readonly expandedBookIds = signal<Set<string>>(new Set());
  protected readonly logsByBookMap = computed(() => groupLogsByBookId(this.readingLogs()));

  constructor() {
    effect(() => {
      const params = this.queryParams();
      untracked(() => {
        applyCatalogQueryParamsToFilter(params, this.catalogFilterService, (action) => {
          this.booksService.openCreateModal(
            action === 'import-ebook' ? { openEbookImport: true } : undefined
          );
          this.mergeQueryParams({ action: null });
        });
      });
    });
    effect(() => {
      const bookIdParam = this.queryParams().get('bookId')?.trim();
      if (!bookIdParam) {
        return;
      }
      const matched = this.booksService.books().some((book) => book.id === bookIdParam);
      if (matched && untracked(() => this.selectedBookForDetailId()) !== bookIdParam) {
        this.selectedBookForDetailId.set(bookIdParam);
      }
    });
    effect(() => {
      this.catalogFilterService.criteria();
      this.catalogFilterService.sortOption();
      this.catalogFilterService.viewMode();
      untracked(() => {
        if (this.visibleLimit() !== INITIAL_VISIBLE_BOOKS) {
          this.visibleLimit.set(INITIAL_VISIBLE_BOOKS);
        }
      });
    });

    let sentinelObserver: IntersectionObserver | null = null;
    this.destroyRef.onDestroy(() => sentinelObserver?.disconnect());
    effect(() => {
      // Reobserve after each batch in case the sentinel is still inside the prefetch margin.
      this.visibleLimit();
      sentinelObserver?.disconnect();
      sentinelObserver = attachCatalogSentinelObserver(
        this.catalogSentinel()?.nativeElement ?? null,
        this.hasMoreBooks(),
        () => this.loadMoreBooks(),
        () => untracked(() => this.visibleLimit.set(this.books().length))
      );
    });
  }

  protected onCriteriaChange(partial: Partial<CatalogFilterCriteria>): void {
    this.catalogFilterService.setCriteria(partial);
    if ('genres' in partial) {
      const singleGenre = partial.genres && partial.genres.length === 1 ? partial.genres[0] : null;
      this.mergeQueryParams({ genre: singleGenre });
    }
    if ('shelves' in partial) {
      this.syncShelfQueryParam(partial.shelves ?? []);
    }
  }
  protected handleToggleShelf(shelf: string): void {
    this.catalogFilterService.toggleShelf(shelf);
    this.syncShelfQueryParam(this.catalogFilterService.criteria().shelves);
  }
  protected handleClearShelves(): void {
    this.catalogFilterService.setShelves([]);
    this.syncShelfQueryParam([]);
  }
  protected onResetFilters(): void {
    this.catalogFilterService.resetFilters();
    const p = this.queryParams();
    if (p.has('genre') || p.has('shelf') || p.has('q') || p.has('status')) {
      this.mergeQueryParams({ genre: null, shelf: null, q: null, status: null });
    }
  }
  protected readonly loadMoreBooks = (): void => {
    const total = this.books().length;
    this.visibleLimit.update((current) => Math.min(total, current + VISIBLE_BOOKS_STEP));
  };
  protected readonly getVisibleLogs = (bookId: string): ReadingLog[] => {
    const allLogs = this.logsByBookMap().get(bookId) ?? [];
    return this.expandedBookIds().has(bookId) ? allLogs : allLogs.slice(0, 2);
  };
  protected readonly hasMoreLogs = (bookId: string): boolean =>
    (this.logsByBookMap().get(bookId) ?? []).length > 2;
  protected readonly getHiddenLogsCount = (bookId: string): number => {
    const allLogs = this.logsByBookMap().get(bookId) ?? [];
    return this.expandedBookIds().has(bookId) || allLogs.length <= 2 ? 0 : allLogs.length - 2;
  };
  protected readonly toggleLogsExpanded = (bookId: string): void =>
    this.expandedBookIds.update((set) => toggleIdInReadonlySet(set, bookId));
  protected readonly openDetailModal = (bookId: string): void =>
    this.selectedBookForDetailId.set(bookId);
  protected readonly openReader = (bookId: string): void =>
    void this.router.navigate(['/reader', bookId]);
  protected readonly openEditModal = (bookId: string): void =>
    this.selectedBookForEditId.set(bookId);
  protected readonly closeEditModal = (): void => this.selectedBookForEditId.set(null);
  protected readonly openShelvesModal = (): void => this.isShelvesModalOpen.set(true);
  protected readonly closeShelvesModal = (): void => this.isShelvesModalOpen.set(false);
  protected readonly clearSelection = (): void => this.selectedBookIds.set(new Set());
  protected readonly toggleBookSelection = (bookId: string): void =>
    this.selectedBookIds.update((current) => toggleIdInReadonlySet(current, bookId));
  protected readonly getRatingBadge = (rating?: number): string =>
    formatRatingBadge(rating, this.i18n.t().books.noRating);
  protected readonly getStatusBarColor = (status: BookStatus): string =>
    BOOK_STATUS_CONFIG[status].dotClass.replace('bg-', '');
  protected readonly getFormatLabel = (format?: BookFormat | string): string =>
    translateBookFormat(format, this.i18n.t().bookForm.formats) || this.i18n.t().books.noFormat;
  protected readonly deleteBook = (bookId: string): Promise<void> =>
    this.actions.deleteBook(bookId);
  protected readonly deleteReadingLog = (logId: string): Promise<void> =>
    this.actions.deleteReadingLog(logId);
  protected readonly applyBulkStatus = (status: BookStatus): Promise<void> =>
    this.actions.applyBulkStatus(this.selectedBookIds(), status);
  protected readonly applyBulkGenre = (rawGenre: string): Promise<void> =>
    this.actions.applyBulkGenre(this.selectedBookIds(), rawGenre);
  protected readonly applyBulkShelf = (rawShelf: string): Promise<void> =>
    this.actions.applyBulkShelf(this.selectedBookIds(), rawShelf);
  protected readonly applyBulkSaga = (rawSeriesName: string | null): Promise<void> =>
    this.actions.applyBulkSaga(
      this.selectedBookIds(),
      rawSeriesName,
      this.catalogFilterService.availableSeriesOptions()
    );
  protected async deleteSelectedBooks(): Promise<void> {
    if (await this.actions.deleteSelectedBooks(this.selectedBookIds())) {
      this.exitSelectionMode();
    }
  }
  protected closeDetailModal(): void {
    this.selectedBookForDetailId.set(null);
    if (this.queryParams().has('bookId')) {
      this.mergeQueryParams({ bookId: null });
    }
  }
  protected handleEditRequestedFromDetail(bookId: string): void {
    this.closeDetailModal();
    this.openEditModal(bookId);
  }
  protected openReadingLogEditor(book: Book, existingLog?: ReadingLog): void {
    this.readingLogBookId.set(book.id);
    this.editingReadingLog.set(existingLog);
    this.showReadingLogEditor.set(true);
  }
  protected openReadingLogEditorForId(bookId: string): void {
    const found = this.allBooks().find((b) => b.id === bookId);
    if (found) {
      this.openReadingLogEditor(found);
    }
  }
  protected closeReadingLogEditor(): void {
    this.showReadingLogEditor.set(false);
    this.readingLogBookId.set(undefined);
    this.editingReadingLog.set(undefined);
  }
  protected toggleSelectionMode(): void {
    if (this.isSelectionMode()) {
      this.exitSelectionMode();
    } else {
      this.isSelectionMode.set(true);
    }
  }
  protected exitSelectionMode(): void {
    this.isSelectionMode.set(false);
    this.selectedBookIds.set(new Set());
  }
  protected onDocumentEscape(): void {
    const noModalOpen =
      !this.isAdvancedFiltersOpen() &&
      !this.isShelvesModalOpen() &&
      !this.selectedBookForDetailId() &&
      !this.selectedBookForEditId() &&
      !this.showReadingLogEditor();
    if (this.isSelectionMode() && noModalOpen) {
      this.exitSelectionMode();
    }
  }
  protected handleShelfSelectedFromModal(shelf: string): void {
    this.catalogFilterService.setShelves([shelf]);
    this.syncShelfQueryParam([shelf]);
    this.isShelvesModalOpen.set(false);
  }
  protected handleShelfRenamedFromModal(event: ShelfRenamedEvent): void {
    const next = renameShelfInSelection(
      this.catalogFilterService.criteria().shelves,
      event.oldName,
      event.newName
    );
    if (next) {
      this.catalogFilterService.setShelves(next);
      this.syncShelfQueryParam(next);
    }
  }
  protected handleShelfRemovedFromModal(shelf: string): void {
    const next = removeShelfFromSelection(this.catalogFilterService.criteria().shelves, shelf);
    if (next) {
      this.catalogFilterService.setShelves(next);
      this.syncShelfQueryParam(next);
    }
  }
  protected selectAllVisible(): void {
    this.selectedBookIds.update((current) => {
      const next = new Set(current);
      for (const book of this.visibleBooks()) {
        next.add(book.id);
      }
      return next;
    });
  }

  private syncShelfQueryParam(shelves: readonly string[]): void {
    this.mergeQueryParams({ shelf: shelves.length === 1 ? shelves[0] : null });
  }

  private mergeQueryParams(queryParams: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
