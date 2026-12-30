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
  LucideCheckCircle2,
  LucideChevronDown,
  LucideChevronUp,
  LucideClock,
  LucideDynamicIcon,
  LucideFileText,
  LucideGlobe,
  LucideLayers,
  LucideLibrary,
  LucideLink2,
  LucideLoader2,
  LucidePencil,
  LucidePlay,
  LucidePlus,
  LucideRotateCcw,
  LucideSearch,
  LucideShare2,
  LucideSlidersHorizontal,
  LucideSparkles,
  LucideStar,
  LucideUnlink,
  LucideWifiOff,
  LucideX,
} from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { ConfirmDialogService } from '../../../../core/services/confirm-dialog.service';
import { CoverBlobService } from '../../../../core/services/cover-blob.service';
import { CoverColorService } from '../../../../core/services/cover-color.service';
import { SheetPresentationService } from '../../../../core/services/sheet-presentation.service';
import { ThemeService } from '../../../../core/services/theme.service';
import { UiStateService } from '../../../../core/services/ui-state.service';
import { extractIdbCoverBookId, isIdbCoverUrl } from '../../../../core/utils/cover-blob.utils';
import { createSheetCloseController } from '../../../../core/utils/sheet-close.utils';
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
import { SagaSegmentedProgressComponent } from '../saga-segmented-progress/saga-segmented-progress';

interface HeroFannedCover {
  readonly book: Book;
  readonly zIndex: number;
  readonly fanX: string;
  readonly fanY: string;
  readonly fanRot: string;
  readonly fanHoverX: string;
  readonly fanHoverY: string;
  readonly fanHoverRot: string;
}

interface FanOffset {
  readonly x: number;
  readonly y: number;
  readonly rot: number;
  readonly hx: number;
  readonly hy: number;
  readonly hrot: number;
  readonly z: number;
}

const HERO_FAN_LAYOUTS: Readonly<Record<number, readonly FanOffset[]>> = {
  1: [{ x: 0, y: 0, rot: 0, hx: 0, hy: -4, hrot: 0, z: 4 }],
  2: [
    { x: -24, y: 2, rot: -5, hx: -32, hy: -3, hrot: -8, z: 4 },
    { x: 24, y: 4, rot: 5, hx: 32, hy: -1, hrot: 8, z: 3 },
  ],
  3: [
    { x: -38, y: 5, rot: -7, hx: -48, hy: -1, hrot: -10, z: 3 },
    { x: 0, y: 0, rot: 0, hx: 0, hy: -6, hrot: 0, z: 5 },
    { x: 38, y: 5, rot: 7, hx: 48, hy: -1, hrot: 10, z: 2 },
  ],
  4: [
    { x: -48, y: 7, rot: -9, hx: -60, hy: 1, hrot: -11, z: 2 },
    { x: -16, y: 1, rot: -3, hx: -21, hy: -5, hrot: -4, z: 5 },
    { x: 18, y: 2, rot: 3, hx: 23, hy: -4, hrot: 4, z: 4 },
    { x: 48, y: 8, rot: 9, hx: 60, hy: 2, hrot: 11, z: 1 },
  ],
};

const LONG_DESCRIPTION_THRESHOLD = 240;

@Component({
  selector: 'app-saga-detail-modal',
  standalone: true,
  imports: [
    EntityShareModalComponent,
    FormsModule,
    LucideDynamicIcon,
    ResolveCoverPipe,
    SagaSegmentedProgressComponent,
    UiSelectComponent,
  ],
  templateUrl: './saga-detail-modal.html',
  styleUrl: '../../styles/saga-showcase.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape()',
  },
})
export class SagaDetailModalComponent implements OnDestroy {
  private readonly uiState = inject(UiStateService);
  protected readonly sheetPresentation = inject(SheetPresentationService);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;
  private readonly seriesService = inject(SeriesService);
  private readonly booksService = inject(BooksService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly seriesMetadataLookup = inject(SeriesMetadataLookupService);
  private readonly coverColorService = inject(CoverColorService);
  private readonly coverBlobService = inject(CoverBlobService);
  private readonly themeService = inject(ThemeService);
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly i18n = inject(I18nService);

  protected readonly publicationStatusOptions = computed<readonly UiSelectOption[]>(() => [
    { value: '', label: '—' },
    { value: 'ongoing', label: this.i18n.t().crossFeature.publicationStatus.ongoing },
    { value: 'completed', label: this.i18n.t().crossFeature.publicationStatus.completed },
    { value: 'hiatus', label: this.i18n.t().crossFeature.publicationStatus.hiatus },
  ]);

  readonly saga = input.required<SagaAggregation>();
  readonly closed = output<void>();
  readonly openBook = output<string>();
  readonly continueBook = output<Book>();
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
  protected readonly Library = LucideLibrary;
  protected readonly ChevronDown = LucideChevronDown;
  protected readonly ChevronUp = LucideChevronUp;
  protected readonly Sparkles = LucideSparkles;
  protected readonly Globe = LucideGlobe;
  protected readonly Check = LucideCheck;
  protected readonly CheckCircle2 = LucideCheckCircle2;
  protected readonly FileText = LucideFileText;
  protected readonly Loader2 = LucideLoader2;
  protected readonly WifiOff = LucideWifiOff;
  protected readonly SlidersHorizontal = LucideSlidersHorizontal;

  protected readonly isFeline = computed<boolean>(() => this.themeService.themePack() === 'feline');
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
  protected readonly isOrganizeMode = signal<boolean>(false);
  protected readonly showFullDescription = signal<boolean>(false);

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
  private lastSagaId: string | null = null;
  private lookupAbortController: AbortController | null = null;

  protected readonly heroCovers = computed<readonly Book[]>(() => this.saga().books.slice(0, 4));

  protected readonly fannedCovers = computed<readonly HeroFannedCover[]>(() => {
    const books = this.heroCovers();
    const layout = HERO_FAN_LAYOUTS[books.length] ?? HERO_FAN_LAYOUTS[4];
    return books.map((book, index) => {
      const offset = layout[index] ?? layout[layout.length - 1];
      return {
        book,
        zIndex: offset.z,
        fanX: `${offset.x}px`,
        fanY: `${offset.y}px`,
        fanRot: `${offset.rot}deg`,
        fanHoverX: `${offset.hx}px`,
        fanHoverY: `${offset.hy}px`,
        fanHoverRot: `${offset.hrot}deg`,
      };
    });
  });

  protected readonly extraCoversCount = computed<number>(() =>
    Math.max(0, this.saga().ownedCount - this.heroCovers().length)
  );

  protected readonly moreVolumesLabel = computed<string>(() =>
    this.i18n.t().series.card.moreVolumes.replace('{count}', String(this.extraCoversCount()))
  );

  protected readonly segmentedProgressAriaLabel = computed<string>(() =>
    this.i18n
      .t()
      .series.card.segmentedProgressAria.replace('{percent}', String(this.saga().progressPercent))
  );

  protected readonly sagaTint = computed<string | null>(() => {
    if (!this.appPreferences.adaptiveCoverTint()) {
      return null;
    }
    const firstBook = this.saga().books[0];
    if (firstBook) {
      return this.coverColorService.getTint(firstBook);
    }
    return this.coverColorService.getFallbackTint(this.saga().name, this.saga().authors[0] ?? '');
  });

  protected readonly isLongDescription = computed<boolean>(
    () => (this.saga().metadata?.description?.length ?? 0) > LONG_DESCRIPTION_THRESHOLD
  );

  protected readonly nextBookCtaLabel = computed<string>(() => {
    const next = this.saga().nextBookToRead;
    if (!next) {
      return this.i18n.t().series.card.upToDate;
    }
    const t = this.i18n.t().series.card;
    const vol = next.series?.volumeNumber;
    const volSuffix = vol != null ? ` · ${t.volumeShort} ${vol}` : '';

    if (next.status === 'reading') {
      const pct = this.getBookProgressPercent(next);
      return pct > 0 ? `${t.continueSaga}${volSuffix} · ${pct}%` : `${t.continueSaga}${volSuffix}`;
    }

    return vol != null ? `${t.startSaga} · ${t.volumeShort} ${vol}` : t.startSaga;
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

  private readonly retainedCoverIds = computed<readonly string[]>(() => {
    const ids = new Set<string>();
    for (const book of this.saga().books) {
      if (isIdbCoverUrl(book.coverUrl)) {
        ids.add(extractIdbCoverBookId(book.coverUrl) ?? book.id);
      }
    }
    if (this.showBulkLinker()) {
      for (const book of this.linkableBooks()) {
        if (isIdbCoverUrl(book.coverUrl)) {
          ids.add(extractIdbCoverBookId(book.coverUrl) ?? book.id);
        }
      }
    }
    return Array.from(ids);
  });

  constructor() {
    this.uiState.acquireScrollLock();

    queueMicrotask(() => {
      this.closeButton()?.nativeElement.focus();
    });

    effect((onCleanup) => {
      const ids = this.retainedCoverIds();
      for (const id of ids) {
        this.coverBlobService.retainCover(id);
      }
      onCleanup(() => {
        for (const id of ids) {
          this.coverBlobService.releaseCover(id);
        }
      });
    });

    effect(() => {
      const currentSaga = this.saga();
      if (this.lastSagaId !== null && this.lastSagaId !== currentSaga.id) {
        this.isOrganizeMode.set(false);
        this.showFullDescription.set(false);
      }
      this.lastSagaId = currentSaga.id;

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

  protected getBookProgressPercent(book: Book): number {
    if (book.status === 'completed') {
      return 100;
    }
    if (!book.totalPages || book.totalPages <= 0) {
      return 0;
    }
    return Math.min(100, Math.round((Math.max(0, book.currentPage) / book.totalPages) * 100));
  }

  protected onAuthorClick(authorName: string): void {
    this.uiState.openAuthorModal(authorName);
  }

  protected onContinueBook(book: Book): void {
    this.continueBook.emit(book);
  }

  protected requestClose(): void {
    this.closeController.close(() => this.closed.emit());
  }

  protected handleEscape(): void {
    if (
      this.confirmDialogService.activeDialog() !== null ||
      this.uiState.isCreateModalOpen() ||
      this.isShareModalOpen()
    ) {
      return;
    }
    this.requestClose();
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.requestClose();
    }
  }

  protected toggleOrganizeMode(): void {
    this.isOrganizeMode.update((v) => !v);
  }

  protected toggleDescription(): void {
    this.showFullDescription.update((v) => !v);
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
    return this.i18n.t().crossFeature.publicationStatus[status];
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
