import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideBookOpen,
  LucideCheck,
  LucideChevronDown,
  LucideChevronUp,
  LucideClock,
  LucideGlobe,
  LucideLayers,
  LucideLink2,
  LucideLoader2,
  LucidePencil,
  LucidePlay,
  LucidePlus,
  LucideRotateCcw,
  LucideSearch,
  LucideShare2,
  LucideSparkles,
  LucideStar,
  LucideUnlink,
  LucideWifiOff,
  LucideX,
  LucideDynamicIcon,
} from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { ConfirmDialogService } from '../../../../core/services/confirm-dialog.service';
import { UiStateService } from '../../../../core/services/ui-state.service';
import { ResolveCoverPipe } from '../../../../shared/pipes/resolve-cover.pipe';
import { getStatusBadgeClass } from '../../../../shared/utils/book-display.utils';
import { Book, BookStatus } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { SagaAggregation, SeriesPublicationStatus } from '@domain/series/models/series.model';
import { SeriesService } from '@domain/series/services/series.service';
import { normalizeTextForComparison } from '../../../books/utils/metadata-matching.utils';
import {
  SagaMetadataCandidate,
  SagaMetadataLookupStatus,
} from '../../models/series-metadata-lookup.model';
import { SeriesMetadataLookupService } from '../../services/series-metadata-lookup.service';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';
import { EntityShareModalComponent } from '@shared/components/entity-share-modal/entity-share-modal';

@Component({
  selector: 'app-saga-detail-modal',
  standalone: true,
  imports: [
    EntityShareModalComponent,
    FormsModule,
    LucideDynamicIcon,
    ResolveCoverPipe,
    UiSelectComponent,
  ],
  templateUrl: './saga-detail-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape()',
  },
})
export class SagaDetailModalComponent implements OnDestroy {
  private readonly uiState = inject(UiStateService);
  private readonly seriesService = inject(SeriesService);

  protected readonly publicationStatusOptions = computed<readonly UiSelectOption[]>(() => [
    { value: '', label: '—' },
    { value: 'ongoing', label: this.i18n.t().series.publicationStatus.ongoing },
    { value: 'completed', label: this.i18n.t().series.publicationStatus.completed },
    { value: 'hiatus', label: this.i18n.t().series.publicationStatus.hiatus },
  ]);
  private readonly booksService = inject(BooksService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly seriesMetadataLookup = inject(SeriesMetadataLookupService);
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly i18n = inject(I18nService);

  readonly saga = input.required<SagaAggregation>();
  readonly closed = output<void>();
  readonly openBook = output<string>();
  readonly addMissingVolume = output<{ seriesName: string; volumeNumber: number }>();

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  protected readonly X = LucideX;
  protected readonly Pencil = LucidePencil;
  protected readonly Play = LucidePlay;
  protected readonly Plus = LucidePlus;
  protected readonly RotateCcw = LucideRotateCcw;
  protected readonly Unlink = LucideUnlink;
  protected readonly Link2 = LucideLink2;
  protected readonly Search = LucideSearch;
  protected readonly Share2 = LucideShare2;
  protected readonly BookOpen = LucideBookOpen;
  protected readonly Star = LucideStar;
  protected readonly Clock = LucideClock;
  protected readonly Layers = LucideLayers;
  protected readonly ChevronDown = LucideChevronDown;
  protected readonly ChevronUp = LucideChevronUp;
  protected readonly Sparkles = LucideSparkles;
  protected readonly Globe = LucideGlobe;
  protected readonly Check = LucideCheck;
  protected readonly Loader2 = LucideLoader2;
  protected readonly WifiOff = LucideWifiOff;

  protected readonly isShareModalOpen = signal<boolean>(false);
  protected readonly showMetadataEditor = signal<boolean>(false);
  protected readonly showBulkLinker = signal<boolean>(false);
  protected readonly bulkLinkerQuery = signal<string>('');
  protected readonly isSavingMetadata = signal<boolean>(false);
  protected readonly showDiscontinuePanel = signal<boolean>(false);
  protected readonly cascadeDiscardPending = signal<boolean>(true);
  protected readonly showResumePanel = signal<boolean>(false);
  protected readonly cascadeRestoreDiscarded = signal<boolean>(true);
  protected readonly isUpdatingSagaStatus = signal<boolean>(false);

  protected readonly editName = signal<string>('');
  protected readonly editExpectedVolumes = signal<string | number | null>('');
  protected readonly editPublicationStatus = signal<SeriesPublicationStatus | ''>('');
  protected readonly editDescription = signal<string>('');
  protected readonly editNotes = signal<string>('');

  protected readonly isLookingUpMetadata = signal<boolean>(false);
  protected readonly lookupStatus = signal<SagaMetadataLookupStatus>('idle');
  protected readonly lookupCandidates = signal<SagaMetadataCandidate[]>([]);
  protected readonly lookupAppliedFeedback = signal<boolean>(false);

  private lastSyncedKey: string | null = null;
  private lookupAbortController: AbortController | null = null;

  constructor() {
    this.uiState.acquireScrollLock();

    queueMicrotask(() => {
      this.closeButton()?.nativeElement.focus();
    });

    effect(() => {
      const currentSaga = this.saga();
      const syncSignature = `${currentSaga.id}|${currentSaga.name}|${currentSaga.expectedVolumes ?? ''}|${currentSaga.metadata?.publicationStatus ?? ''}|${currentSaga.metadata?.description ?? ''}|${currentSaga.metadata?.notes ?? ''}`;
      if (this.lastSyncedKey !== syncSignature) {
        this.lastSyncedKey = syncSignature;
        this.editName.set(currentSaga.name);
        this.editExpectedVolumes.set(
          currentSaga.expectedVolumes !== undefined ? String(currentSaga.expectedVolumes) : ''
        );
        this.editPublicationStatus.set(currentSaga.metadata?.publicationStatus ?? '');
        this.editDescription.set(currentSaga.metadata?.description ?? '');
        this.editNotes.set(currentSaga.metadata?.notes ?? '');
      }
    });
  }

  ngOnDestroy(): void {
    this.lookupAbortController?.abort();
    this.lookupAbortController = null;
    this.uiState.releaseScrollLock();
  }

  protected readonly formattedHours = computed<string>(() => {
    const minutes = this.saga().totalReadingMinutes;
    if (minutes <= 0) {
      return '0h';
    }
    const hours = minutes / 60;
    return hours >= 10 ? `${Math.round(hours)}h` : `${hours.toFixed(1)}h`;
  });

  protected readonly linkableBooks = computed<Book[]>(() => {
    const query = this.bulkLinkerQuery().trim().toLowerCase();
    const standalone = this.booksService.books().filter((book) => !book.series?.name?.trim());

    if (!query) {
      return standalone;
    }

    return standalone.filter(
      (book) =>
        book.title.toLowerCase().includes(query) || book.author.toLowerCase().includes(query)
    );
  });

  protected onAuthorClick(authorName: string): void {
    this.uiState.openAuthorModal(authorName);
  }

  protected handleEscape(): void {
    if (this.confirmDialogService.activeDialog() !== null) {
      return;
    }
    this.closed.emit();
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closed.emit();
    }
  }

  protected toggleMetadataEditor(): void {
    this.showMetadataEditor.update((v) => !v);
  }

  protected toggleBulkLinker(): void {
    this.showBulkLinker.update((v) => !v);
  }

  protected openDiscontinuePanel(): void {
    this.cascadeDiscardPending.set(true);
    this.showDiscontinuePanel.set(true);
  }

  protected cancelDiscontinuePanel(): void {
    this.showDiscontinuePanel.set(false);
  }

  protected onCascadeDiscardChange(event: Event): void {
    this.cascadeDiscardPending.set((event.target as HTMLInputElement).checked);
  }

  protected openResumePanel(): void {
    this.cascadeRestoreDiscarded.set(true);
    this.showResumePanel.set(true);
  }

  protected cancelResumePanel(): void {
    this.showResumePanel.set(false);
  }

  protected onCascadeRestoreChange(event: Event): void {
    this.cascadeRestoreDiscarded.set((event.target as HTMLInputElement).checked);
  }

  protected async confirmDiscontinueSaga(): Promise<void> {
    if (this.isUpdatingSagaStatus()) {
      return;
    }

    this.isUpdatingSagaStatus.set(true);
    try {
      const current = this.saga();
      await this.seriesService.upsertSeriesMetadata({
        id: current.id,
        normalizedKey: current.normalizedKey,
        name: current.name,
        userStatus: 'dropped',
      });

      if (this.cascadeDiscardPending()) {
        const pendingBooks = current.books.filter((book) => book.status === 'pending');
        if (pendingBooks.length > 0) {
          const nowIso = new Date().toISOString();
          const reason = this.i18n.t().bookForm.discardReasonPresets.discontinuedSaga;
          const updatedBooks: Book[] = pendingBooks.map((book) => ({
            ...book,
            status: 'discarded',
            discardReason: reason,
            updatedAt: nowIso,
          }));
          await this.booksService.updateMany(updatedBooks);
        }
      }

      this.showDiscontinuePanel.set(false);
      this.uiState.showToast(this.i18n.t().series.detail.discontinuedBadge);
    } finally {
      this.isUpdatingSagaStatus.set(false);
    }
  }

  protected async confirmResumeSaga(): Promise<void> {
    if (this.isUpdatingSagaStatus()) {
      return;
    }

    this.isUpdatingSagaStatus.set(true);
    try {
      const current = this.saga();
      await this.seriesService.upsertSeriesMetadata({
        id: current.id,
        normalizedKey: current.normalizedKey,
        name: current.name,
        userStatus: 'active',
      });

      if (this.cascadeRestoreDiscarded()) {
        const discardedBooks = current.books.filter((book) => book.status === 'discarded');
        if (discardedBooks.length > 0) {
          const nowIso = new Date().toISOString();
          const updatedBooks: Book[] = discardedBooks.map((book) => ({
            ...book,
            status: 'pending',
            discardReason: undefined,
            updatedAt: nowIso,
          }));
          await this.booksService.updateMany(updatedBooks);
        }
      }

      this.showResumePanel.set(false);
      this.uiState.showToast(this.i18n.t().series.detail.resumeSagaConfirm);
    } finally {
      this.isUpdatingSagaStatus.set(false);
    }
  }

  protected async saveMetadata(): Promise<void> {
    const trimmedName = this.editName().trim();
    if (!trimmedName || this.isSavingMetadata()) {
      return;
    }

    const rawExpected = String(this.editExpectedVolumes() ?? '').trim();
    const parsedExpected = rawExpected ? Number(rawExpected) : null;
    const expectedVolumes =
      parsedExpected !== null && Number.isInteger(parsedExpected) && parsedExpected > 0
        ? parsedExpected
        : null;

    const statusVal = this.editPublicationStatus();
    const publicationStatus = statusVal ? statusVal : null;
    const descriptionVal = this.editDescription().trim();
    const notesVal = this.editNotes().trim();

    this.isSavingMetadata.set(true);
    try {
      const current = this.saga();
      await this.seriesService.upsertSeriesMetadata({
        id: current.id,
        normalizedKey: current.normalizedKey,
        name: trimmedName,
        expectedVolumes,
        publicationStatus,
        description: descriptionVal || null,
        notes: notesVal || null,
      });
      this.showMetadataEditor.set(false);
    } finally {
      this.isSavingMetadata.set(false);
    }
  }

  protected async searchSagaMetadata(): Promise<void> {
    if (this.appPreferences.offlineMode()) {
      this.lookupStatus.set('offline');
      this.lookupCandidates.set([]);
      return;
    }

    this.lookupAbortController?.abort();
    const controller = new AbortController();
    this.lookupAbortController = controller;

    this.isLookingUpMetadata.set(true);
    this.lookupAppliedFeedback.set(false);

    try {
      const current = this.saga();
      const result = await this.seriesMetadataLookup.lookupSeries(
        current.name,
        current.authors[0],
        controller.signal
      );

      if (controller.signal.aborted) {
        return;
      }

      this.lookupStatus.set(result.status);
      this.lookupCandidates.set(result.candidates);
    } finally {
      if (this.lookupAbortController === controller) {
        this.lookupAbortController = null;
        this.isLookingUpMetadata.set(false);
      }
    }
  }

  protected applyMetadataCandidate(candidate: SagaMetadataCandidate): void {
    if (!this.editDescription().trim() && candidate.description) {
      this.editDescription.set(candidate.description);
    }

    if (!String(this.editExpectedVolumes() ?? '').trim() && candidate.expectedVolumes) {
      this.editExpectedVolumes.set(String(candidate.expectedVolumes));
    }

    if (!this.editPublicationStatus() && candidate.publicationStatus) {
      this.editPublicationStatus.set(candidate.publicationStatus);
    }

    if (candidate.volumes.length > 0) {
      const volumeByNormalizedTitle = new Map<string, number>();
      for (const vol of candidate.volumes) {
        if (vol.volumeNumber === undefined) continue;
        const normTitle = normalizeTextForComparison(vol.title);
        if (normTitle && !volumeByNormalizedTitle.has(normTitle)) {
          volumeByNormalizedTitle.set(normTitle, vol.volumeNumber);
        }
      }

      if (volumeByNormalizedTitle.size > 0) {
        const currentSaga = this.saga();
        const now = new Date().toISOString();
        const booksToUpdate: Book[] = [];

        for (const book of currentSaga.books) {
          if (book.series?.volumeNumber != null) continue;
          const matchedVolume = volumeByNormalizedTitle.get(normalizeTextForComparison(book.title));
          if (matchedVolume === undefined) continue;

          booksToUpdate.push({
            ...book,
            series: {
              id: book.series?.id ?? currentSaga.id,
              name: book.series?.name ?? currentSaga.name,
              volumeNumber: matchedVolume,
            },
            updatedAt: now,
          });
        }

        if (booksToUpdate.length > 0) {
          void this.booksService.updateMany(booksToUpdate);
        }
      }
    }

    this.showMetadataEditor.set(true);
    this.lookupAppliedFeedback.set(true);
  }

  protected dismissLookupResults(): void {
    this.lookupStatus.set('idle');
    this.lookupCandidates.set([]);
    this.lookupAppliedFeedback.set(false);
  }

  protected async onVolumeNumberCommit(bookId: string, rawValue: string): Promise<void> {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      await this.seriesService.updateBookVolumeNumber(bookId, null);
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isInteger(parsed) && parsed > 0) {
      await this.seriesService.updateBookVolumeNumber(bookId, parsed);
    }
  }

  protected async unlinkBook(bookId: string): Promise<void> {
    const book = this.booksService.books().find((b) => b.id === bookId);
    const t = this.i18n.t();
    const confirmed = await this.confirmDialogService.confirm({
      title: t.series.detail.confirmUnlinkTitle,
      message: t.series.detail.confirmUnlinkMessage,
      confirmLabel: t.series.detail.confirmUnlinkAction,
      cancelLabel: t.confirmDialog.cancel,
      severity: 'warning',
      suppressibleKey: 'unlinkSagaBook',
      suppressCheckboxLabel: t.confirmDialog.dontAskAgainMinor,
      entityPreview: book
        ? {
            title: book.title,
            subtitle: book.author,
            badge: book.series?.volumeNumber != null ? `#${book.series.volumeNumber}` : undefined,
            coverUrl: book.coverUrl,
          }
        : undefined,
    });
    if (!confirmed) {
      return;
    }

    await this.seriesService.unlinkBookFromSeries(bookId);
  }

  protected async linkStandaloneBook(bookId: string): Promise<void> {
    await this.seriesService.linkBooksToSeries(this.saga().name, [bookId]);
  }

  protected onAddMissingVolume(volumeNumber: number): void {
    this.addMissingVolume.emit({
      seriesName: this.saga().name,
      volumeNumber,
    });
  }

  protected openShareModal(): void {
    this.isShareModalOpen.set(true);
  }

  protected closeShareModal(): void {
    this.isShareModalOpen.set(false);
  }

  protected getPublicationStatusLabel(status: SeriesPublicationStatus): string {
    return this.i18n.t().series.publicationStatus[status];
  }

  protected getPublicationStatusBadgeClass(status: SeriesPublicationStatus): string {
    switch (status) {
      case 'completed':
        return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300';
      case 'hiatus':
        return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300';
      case 'ongoing':
        return 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-300';
    }
  }

  protected getBookStatusLabel(status: BookStatus): string {
    return this.i18n.t().status[status];
  }

  protected readonly getBookStatusClass = getStatusBadgeClass;
}
