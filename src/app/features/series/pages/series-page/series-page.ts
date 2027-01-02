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
  LucideLibrary,
  LucidePlus,
  LucideRotateCcw,
  LucideSearch,
} from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { BookDetailModalComponent } from '@features/books/components/modals/book-detail-modal/book-detail-modal';
import { BookEditModalComponent } from '@features/books/components/modals/book-edit-modal/book-edit-modal';
import { ReadingLogEditorComponent } from '@features/books/components/modals/reading-log-editor/reading-log-editor';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { SagaBentoCardComponent } from '../../components/saga-bento-card/saga-bento-card';
import { SagaDetailModalComponent } from '../../components/saga-detail-modal/saga-detail-modal';
import { SeriesAdvancedFiltersModalComponent } from '../../components/series-advanced-filters-modal/series-advanced-filters-modal';
import { SeriesToolbarComponent } from '../../components/series-toolbar/series-toolbar';
import { SagaAggregation } from '@domain/series/models/series.model';
import { SeriesService } from '@domain/series/services/series.service';

export const INITIAL_VISIBLE_SAGAS = 16;
export const VISIBLE_SAGAS_STEP = 16;

@Component({
  selector: 'app-series-page',
  standalone: true,
  imports: [
    LucideDynamicIcon,
    SeriesToolbarComponent,
    SeriesAdvancedFiltersModalComponent,
    SagaBentoCardComponent,
    SagaDetailModalComponent,
    BookDetailModalComponent,
    BookEditModalComponent,
    ReadingLogEditorComponent,
  ],
  templateUrl: './series-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeriesPage {
  protected readonly seriesService = inject(SeriesService);
  protected readonly booksService = inject(BooksService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  private readonly seriesSentinel = viewChild<ElementRef<HTMLElement>>('seriesSentinel');

  protected readonly Library = LucideLibrary;
  protected readonly Plus = LucidePlus;
  protected readonly Search = LucideSearch;
  protected readonly RotateCcw = LucideRotateCcw;

  protected readonly sagas = this.seriesService.sagas;
  protected readonly filteredSagas = this.seriesService.filteredSagas;
  protected readonly visibleLimit = signal<number>(INITIAL_VISIBLE_SAGAS);
  protected readonly visibleSagas = computed(() =>
    this.filteredSagas().slice(0, this.visibleLimit())
  );
  protected readonly hasMoreSagas = computed(
    () => this.visibleSagas().length < this.filteredSagas().length
  );

  constructor() {
    effect(() => {
      this.seriesService.filterState();
      this.seriesService.sortOption();
      untracked(() => {
        if (this.visibleLimit() !== INITIAL_VISIBLE_SAGAS) {
          this.visibleLimit.set(INITIAL_VISIBLE_SAGAS);
        }
      });
    });

    let sentinelObserver: IntersectionObserver | null = null;
    this.destroyRef.onDestroy(() => {
      sentinelObserver?.disconnect();
      sentinelObserver = null;
    });

    effect(() => {
      // Reobserve after each batch in case the sentinel is still inside the prefetch margin.
      this.visibleLimit();
      const sentinelEl = this.seriesSentinel()?.nativeElement ?? null;
      sentinelObserver?.disconnect();
      sentinelObserver = null;

      if (!sentinelEl || !this.hasMoreSagas()) {
        return;
      }

      if (typeof IntersectionObserver !== 'function') {
        untracked(() => {
          this.visibleLimit.set(this.filteredSagas().length);
        });
        return;
      }

      sentinelObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            this.loadMoreSagas();
          }
        },
        { rootMargin: '700px 0px' }
      );
      sentinelObserver.observe(sentinelEl);
    });

    effect(() => {
      const sagaParam = this.queryParams().get('saga')?.trim();
      if (!sagaParam) {
        return;
      }
      const lowerParam = sagaParam.toLowerCase();
      const matchedSaga = this.sagas().find(
        (s) =>
          s.id === sagaParam ||
          s.normalizedKey === sagaParam ||
          s.name.trim().toLowerCase() === lowerParam
      );
      if (matchedSaga) {
        untracked(() => {
          this.openSagaModal(matchedSaga);
        });
      }
    });
  }

  protected loadMoreSagas(): void {
    const total = this.filteredSagas().length;
    this.visibleLimit.update((current) => Math.min(total, current + VISIBLE_SAGAS_STEP));
  }

  protected readonly selectedSagaNormalizedKey = signal<string | null>(null);
  private readonly selectedSagaId = signal<string | null>(null);
  protected readonly selectedSaga = computed<SagaAggregation | null>(() => {
    const key = this.selectedSagaNormalizedKey();
    const id = this.selectedSagaId();
    if (!key && !id) {
      return null;
    }
    return (
      this.sagas().find(
        (s) => (key !== null && s.normalizedKey === key) || (id !== null && s.id === id)
      ) ?? null
    );
  });
  protected readonly selectedBookForDetailId = signal<string | null>(null);
  protected readonly selectedBookForEditId = signal<string | null>(null);

  protected readonly showReadingLogEditor = signal<boolean>(false);
  protected readonly readingLogBookId = signal<string | undefined>(undefined);
  protected readonly showAdvancedFilters = signal<boolean>(false);

  protected openAdvancedFiltersModal(): void {
    this.showAdvancedFilters.set(true);
  }

  protected closeAdvancedFiltersModal(): void {
    this.showAdvancedFilters.set(false);
  }

  protected openSagaModal(saga: SagaAggregation): void {
    this.selectedSagaNormalizedKey.set(saga.normalizedKey);
    this.selectedSagaId.set(saga.id);
  }

  protected closeSagaModal(): void {
    this.selectedSagaNormalizedKey.set(null);
    this.selectedSagaId.set(null);
    if (this.queryParams().has('saga')) {
      void this.router.navigate([], {
        queryParams: { saga: null },
        queryParamsHandling: 'merge',
      });
    }
  }

  protected openDetailModal(bookId: string): void {
    this.selectedBookForDetailId.set(bookId);
  }

  protected closeDetailModal(): void {
    this.selectedBookForDetailId.set(null);
  }

  protected openEditModal(bookId: string): void {
    this.selectedBookForEditId.set(bookId);
  }

  protected closeEditModal(): void {
    this.selectedBookForEditId.set(null);
  }

  protected handleEditRequestedFromDetail(bookId: string): void {
    this.closeDetailModal();
    this.openEditModal(bookId);
  }

  protected openReadingLogForBook(book: Book): void {
    this.readingLogBookId.set(book.id);
    this.showReadingLogEditor.set(true);
  }

  protected closeReadingLogEditor(): void {
    this.showReadingLogEditor.set(false);
    this.readingLogBookId.set(undefined);
  }

  protected handleAddMissingVolume(payload: { seriesName: string; volumeNumber: number }): void {
    this.booksService.openCreateModal({
      seriesName: payload.seriesName,
      seriesVolumeNumber: payload.volumeNumber,
    });
  }

  protected openAddBookToSeries(): void {
    this.booksService.openCreateModal();
  }
}
