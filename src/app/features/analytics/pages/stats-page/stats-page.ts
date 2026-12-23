import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LucideDynamicIcon, LucidePlus } from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import {
  ANALYTICS_WIDGET_REGISTRY,
  AnalyticsWidgetId,
  AnalyticsWidgetSpan,
} from '../../../../core/models/analytics-layout.model';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { UiStateService } from '../../../../core/services/ui-state.service';
import { BookDetailModalComponent } from '@features/books/components/modals/book-detail-modal/book-detail-modal';
import { BookEditModalComponent } from '@features/books/components/modals/book-edit-modal/book-edit-modal';
import { ReadingLogEditorComponent } from '@features/books/components/modals/reading-log-editor/reading-log-editor';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { ReadingSessionsHistoryModalComponent } from '@shared/components/reading-sessions-history-modal/reading-sessions-history-modal';
import { BooksService } from '@domain/books/services/books.service';
import { ActivityHeatmapWidgetComponent } from '../../components/widgets/activity-heatmap-widget/activity-heatmap-widget';
import { AnalyticsDrilldownModalComponent } from '../../components/modals/analytics-drilldown-modal/analytics-drilldown-modal';
import { AnalyticsPresetsModalComponent } from '../../components/modals/analytics-presets-modal/analytics-presets-modal';
import { AnalyticsHeaderComponent } from '../../components/layout/analytics-header/analytics-header';
import { AnalyticsKpiGridComponent } from '../../components/widgets/analytics-kpi-grid/analytics-kpi-grid';
import { AnalyticsWidgetShellComponent } from '../../components/layout/analytics-widget-shell/analytics-widget-shell';
import { BacklogPublishersWidgetComponent } from '../../components/widgets/backlog-publishers-widget/backlog-publishers-widget';
import { OwnershipSpendingWidgetComponent } from '../../components/widgets/ownership-spending-widget/ownership-spending-widget';
import { GenreDistributionWidgetComponent } from '../../components/widgets/genre-distribution-widget/genre-distribution-widget';
import { GoalProjectionCardComponent } from '../../components/widgets/goal-projection-card/goal-projection-card';
import { LengthLongevityWidgetComponent } from '../../components/widgets/length-longevity-widget/length-longevity-widget';
import { LibraryCompositionSectionComponent } from '../../components/widgets/library-composition-section/library-composition-section';
import { PersonalRecordsWidgetComponent } from '../../components/widgets/personal-records-widget/personal-records-widget';
import { PublicationErasWidgetComponent } from '../../components/widgets/publication-eras-widget/publication-eras-widget';
import { RatingProfileWidgetComponent } from '../../components/widgets/rating-profile-widget/rating-profile-widget';
import { ReadingHabitsSectionComponent } from '../../components/widgets/reading-habits-section/reading-habits-section';
import { ReadingCardPreviewModalComponent } from '../../components/modals/reading-card-preview-modal/reading-card-preview-modal';
import { ReadingVelocityChartComponent } from '../../components/widgets/reading-velocity-chart/reading-velocity-chart';
import { SagaAnalyticsWidgetComponent } from '../../components/widgets/saga-analytics-widget/saga-analytics-widget';
import { TopAuthorsWidgetComponent } from '../../components/widgets/top-authors-widget/top-authors-widget';
import { TopBooksRankingWidgetComponent } from '../../components/widgets/top-books-ranking-widget/top-books-ranking-widget';
import { AnalyticsDrilldownFilter, AnalyticsHeatmapCell } from '../../models/analytics.model';
import { AnalyticsService } from '../../services/analytics.service';
import type { ReadingCardPayload, ReadingCardStyleId } from '../../utils/reading-card-export.utils';

@Component({
  selector: 'app-stats-page',
  standalone: true,
  imports: [
    LucideDynamicIcon,
    AnalyticsHeaderComponent,
    AnalyticsWidgetShellComponent,
    AnalyticsKpiGridComponent,
    GoalProjectionCardComponent,
    ActivityHeatmapWidgetComponent,
    ReadingVelocityChartComponent,
    GenreDistributionWidgetComponent,
    TopAuthorsWidgetComponent,
    TopBooksRankingWidgetComponent,
    LibraryCompositionSectionComponent,
    RatingProfileWidgetComponent,
    ReadingHabitsSectionComponent,
    LengthLongevityWidgetComponent,
    PublicationErasWidgetComponent,
    SagaAnalyticsWidgetComponent,
    BacklogPublishersWidgetComponent,
    OwnershipSpendingWidgetComponent,
    PersonalRecordsWidgetComponent,
    AnalyticsDrilldownModalComponent,
    AnalyticsPresetsModalComponent,
    ReadingCardPreviewModalComponent,
    BookDetailModalComponent,
    BookEditModalComponent,
    ReadingLogEditorComponent,
    ReadingSessionsHistoryModalComponent,
  ],
  templateUrl: './stats-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatsPage {
  private readonly booksService = inject(BooksService);
  private readonly uiState = inject(UiStateService);
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly i18n = inject(I18nService);

  protected readonly Plus = LucidePlus;

  protected readonly hasBooks = computed(() => this.booksService.books().length > 0);
  protected readonly editMode = signal(false);
  protected readonly draggedWidgetId = signal<AnalyticsWidgetId | null>(null);
  protected readonly dragOverWidgetId = signal<AnalyticsWidgetId | null>(null);

  protected readonly layoutSlots = computed(() => this.appPreferences.analyticsLayout().widgets);
  protected readonly visibleWidgets = computed(() =>
    this.layoutSlots().filter((slot) => slot.visible)
  );
  protected readonly hiddenWidgets = computed(() =>
    this.layoutSlots().filter((slot) => !slot.visible)
  );
  protected readonly widgetRegistry = ANALYTICS_WIDGET_REGISTRY;

  protected readonly selectedHeatmapDay = signal<AnalyticsHeatmapCell | null>(null);
  protected readonly activeDrilldown = signal<AnalyticsDrilldownFilter | null>(null);
  protected readonly selectedDetailBookId = signal<string | null>(null);
  protected readonly selectedEditBookId = signal<string | null>(null);
  protected readonly selectedDetailBook = computed<Book | null>(() => {
    const bookId = this.selectedDetailBookId();
    if (!bookId) {
      return null;
    }
    return this.booksService.books().find((item) => item.id === bookId) ?? null;
  });
  protected readonly readingCardPreview = signal<{
    payload: ReadingCardPayload;
    initialStyle: ReadingCardStyleId;
  } | null>(null);
  protected readonly showSessionsHistory = signal(false);
  protected readonly isPresetsModalOpen = signal(false);
  protected readonly editingSessionLog = signal<ReadingLog | null>(null);
  protected readonly sessionsHistoryInitialYear = computed(() => {
    const mode = this.analyticsService.periodMode();
    return mode === 'current-year' || mode === 'specific-year'
      ? String(this.analyticsService.selectedYear())
      : '';
  });

  private readonly analyticsService = inject(AnalyticsService);
  private readonly document = inject(DOCUMENT);

  protected handleOpenCreateModal(): void {
    this.uiState.openCreateModal();
  }

  protected onDrilldownSelected(filter: AnalyticsDrilldownFilter): void {
    this.activeDrilldown.set(filter);
  }

  protected onHeatmapDaySelected(cell: AnalyticsHeatmapCell): void {
    this.selectedHeatmapDay.set(cell);
    if (cell.pages > 0 || cell.booksCount > 0) {
      this.activeDrilldown.set({ kind: 'date', date: cell.date });
    }
  }

  protected closeDrilldown(): void {
    this.activeDrilldown.set(null);
  }

  protected openBookDetail(bookId: string): void {
    const exists = this.booksService.books().some((item) => item.id === bookId);
    if (exists) {
      this.selectedDetailBookId.set(bookId);
    }
  }

  protected closeBookDetail(): void {
    this.selectedDetailBookId.set(null);
  }

  protected handleEditRequestedFromDetail(bookId: string): void {
    this.selectedDetailBookId.set(null);
    this.selectedEditBookId.set(bookId);
  }

  protected closeBookEdit(): void {
    this.selectedEditBookId.set(null);
  }

  protected handlePersonalRecordBookSelected(bookId: string): void {
    this.openBookDetail(bookId);
  }

  protected handleDrilldownBookSelected(book: Book): void {
    this.activeDrilldown.set(null);
    this.openBookDetail(book.id);
  }

  protected handleSelectBookFromHistory(bookId: string): void {
    this.showSessionsHistory.set(false);
    this.openBookDetail(bookId);
  }

  protected handleExportReadingCard(): void {
    const t = this.i18n.t();
    const kpis = this.analyticsService.kpiSummary();
    const heatmap = this.analyticsService.heatmapData();
    const topGenre = this.analyticsService.genreDistribution()[0]?.genre ?? null;
    const topAuthor = this.analyticsService.topAuthors()[0]?.author ?? null;
    const mode = this.analyticsService.periodMode();

    const periodLabel =
      mode === 'all-time'
        ? t.stats.periods.allTime
        : mode === 'last-12-months'
          ? t.stats.periods.last12Months
          : String(this.analyticsService.selectedYear());

    const styles =
      typeof getComputedStyle === 'function'
        ? getComputedStyle(this.document.documentElement)
        : null;

    const accentColor = styles?.getPropertyValue('--accent-primary').trim() || '#8b5e3c';
    const surfaceColor = styles?.getPropertyValue('--surface-card').trim() || '#fcfbf8';
    const inkColor = styles?.getPropertyValue('--text-primary').trim() || '#1c1917';
    const mutedColor = styles?.getPropertyValue('--text-muted').trim() || '#57534e';
    const isDark = this.document.documentElement.classList.contains('dark');
    const initialStyle: ReadingCardStyleId = isDark ? 'editorial-dark' : 'editorial-light';

    this.readingCardPreview.set({
      initialStyle,
      payload: {
        title: t.stats.readingCard.title,
        periodLabel,
        completedBooks: kpis.completedBooks,
        pagesRead: kpis.pagesRead,
        activeDays: heatmap.activeDays,
        longestStreak: kpis.longestStreak,
        topGenre,
        topAuthor,
        accentColor,
        surfaceColor,
        inkColor,
        mutedColor,
        locale: this.i18n.intlLocale(),
        labels: {
          booksRead: t.stats.readingCard.booksRead,
          pagesRead: t.stats.readingCard.pagesRead,
          activeDays: t.stats.readingCard.activeDays,
          streak: t.stats.readingCard.streak,
          topGenre: t.stats.readingCard.topGenre,
          topAuthor: t.stats.widgets['top-authors'],
        },
      },
    });
  }

  protected closeReadingCardPreview(): void {
    this.readingCardPreview.set(null);
  }

  protected toggleEditMode(): void {
    this.editMode.update((current) => !current);
    this.clearDragState();
  }

  protected moveWidget(id: AnalyticsWidgetId, direction: 'up' | 'down'): void {
    this.appPreferences.moveAnalyticsWidget(id, direction);
  }

  protected toggleWidgetSpan(id: AnalyticsWidgetId, currentSpan: AnalyticsWidgetSpan): void {
    const nextSpan: AnalyticsWidgetSpan = currentSpan === 'full' ? 'compact' : 'full';
    this.appPreferences.setAnalyticsWidgetSpan(id, nextSpan);
  }

  protected hideWidget(id: AnalyticsWidgetId): void {
    this.appPreferences.setAnalyticsWidgetVisible(id, false);
  }

  protected restoreWidget(id: AnalyticsWidgetId): void {
    this.appPreferences.setAnalyticsWidgetVisible(id, true);
  }

  protected onDragStartWidget(id: AnalyticsWidgetId): void {
    this.draggedWidgetId.set(id);
  }

  protected onDragEnterWidget(id: AnalyticsWidgetId): void {
    if (this.draggedWidgetId() && this.draggedWidgetId() !== id) {
      this.dragOverWidgetId.set(id);
    }
  }

  protected onDragOverWidget(id: AnalyticsWidgetId): void {
    if (this.draggedWidgetId() && this.draggedWidgetId() !== id) {
      this.dragOverWidgetId.set(id);
    }
  }

  protected onDropOnWidget(targetId: AnalyticsWidgetId): void {
    const sourceId = this.draggedWidgetId();
    this.clearDragState();
    if (!sourceId || sourceId === targetId) {
      return;
    }

    const orderedIds = this.layoutSlots().map((slot) => slot.id);
    const fromIndex = orderedIds.indexOf(sourceId);
    const toIndex = orderedIds.indexOf(targetId);
    if (fromIndex === -1 || toIndex === -1) {
      return;
    }

    const nextOrder = [...orderedIds];
    const [moved] = nextOrder.splice(fromIndex, 1);
    nextOrder.splice(toIndex, 0, moved);
    this.appPreferences.reorderAnalyticsWidgets(nextOrder);
  }

  protected onDragEndWidget(): void {
    this.clearDragState();
  }

  private clearDragState(): void {
    this.draggedWidgetId.set(null);
    this.dragOverWidgetId.set(null);
  }
}
