import { filterLinkableBooks, getPublicationStatusBadgeClass } from './saga-detail-modal.utils';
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
import {
  LucideDynamicIcon,
  LucideFileText,
  LucideLoader2,
  LucidePencil,
  LucidePlay,
  LucidePlus,
  LucideRotateCcw,
  LucideShare2,
  LucideSparkles,
  LucideWifiOff,
  LucideX,
} from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { ConfirmDialogService } from '../../../../core/services/confirm-dialog.service';
import { CoverBlobService } from '../../../../core/services/cover-blob.service';
import { SheetPresentationService } from '../../../../core/services/sheet-presentation.service';
import { ThemeService } from '../../../../core/services/theme.service';
import { UiStateService } from '../../../../core/services/ui-state.service';
import { extractIdbCoverBookId, isIdbCoverUrl } from '../../../../core/utils/cover-blob.utils';
import { createSheetCloseController } from '../../../../core/utils/sheet-close.utils';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { SagaAggregation, SeriesPublicationStatus } from '@domain/series/models/series.model';
import { SeriesService } from '@domain/series/services/series.service';
import { EntityShareModalComponent } from '@shared/components/entity-share-modal/entity-share-modal';
import { SagaDetailHeroComponent } from './sections/saga-detail-hero/saga-detail-hero';
import { SagaDetailMetadataPanelComponent } from './sections/saga-detail-metadata-panel/saga-detail-metadata-panel';
import { SagaDetailVolumesComponent } from './sections/saga-detail-volumes/saga-detail-volumes';
import { SagaDetailBulkLinkerComponent } from './sections/saga-detail-bulk-linker/saga-detail-bulk-linker';
import { SagaDetailStatusController } from './saga-detail-status.controller';
import { SagaDetailDiscontinueComponent } from './sections/saga-detail-discontinue/saga-detail-discontinue';
import { SagaDetailMetadataController } from './saga-detail-metadata.controller';
import { SagaDetailLookupComponent } from './sections/saga-detail-lookup/saga-detail-lookup';
import { SagaDetailSummaryComponent } from './sections/saga-detail-summary/saga-detail-summary';

@Component({
  selector: 'app-saga-detail-modal',
  standalone: true,
  imports: [
    EntityShareModalComponent,
    LucideDynamicIcon,
    SagaDetailLookupComponent,
    SagaDetailSummaryComponent,
    SagaDetailBulkLinkerComponent,
    SagaDetailVolumesComponent,
    SagaDetailMetadataPanelComponent,
    SagaDetailHeroComponent,
    SagaDetailDiscontinueComponent,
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
  private readonly coverBlobService = inject(CoverBlobService);
  private readonly themeService = inject(ThemeService);
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly i18n = inject(I18nService);

  readonly saga = input.required<SagaAggregation>();
  protected readonly metadata = new SagaDetailMetadataController(this.saga);
  protected readonly status = new SagaDetailStatusController(this.saga);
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
  protected readonly Share2 = LucideShare2;
  protected readonly Sparkles = LucideSparkles;
  protected readonly FileText = LucideFileText;
  protected readonly Loader2 = LucideLoader2;
  protected readonly WifiOff = LucideWifiOff;

  protected readonly isFeline = computed<boolean>(() => this.themeService.themePack() === 'feline');
  protected readonly isShareModalOpen = signal<boolean>(false);
  protected readonly showBulkLinker = signal<boolean>(false);
  protected readonly bulkLinkerQuery = signal<string>('');
  protected readonly isOrganizeMode = signal<boolean>(false);
  protected readonly showFullDescription = signal<boolean>(false);

  private lastSagaId: string | null = null;

  protected readonly linkableBooks = computed(() =>
    filterLinkableBooks(this.booksService.books(), this.bulkLinkerQuery())
  );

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
    });
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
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

  protected toggleBulkLinker(): void {
    this.showBulkLinker.update((v) => !v);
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

  protected readonly getPublicationStatusBadgeClass = getPublicationStatusBadgeClass;
}
