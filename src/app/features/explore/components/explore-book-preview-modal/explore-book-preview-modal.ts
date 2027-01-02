import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideAlertCircle,
  LucideBookOpen,
  LucideCheck,
  LucideDynamicIcon,
  LucideEdit2,
  LucideExternalLink,
  LucideLoader2,
  LucidePlus,
  LucideRotateCcw,
  LucideWifiOff,
  LucideX,
} from '@core/icons/lucide-icons';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { NetworkStatusService } from '@core/services/network-status.service';
import { UiStateService } from '@core/services/ui-state.service';
import { UndoHistoryService } from '@core/services/undo-history.service';
import { createSheetCloseController } from '@core/utils/sheet-close.utils';
import { BOOK_STATUS_CONFIG, type Book, type BookStatus } from '@domain/books/models/book.model';
import { isSafeCoverUrl } from '@domain/books/schemas/book.schema';
import { BooksService } from '@domain/books/services/books.service';
import type { BookMetadataCandidate } from '@features/books/models/book-metadata.model';
import { BookMetadataService } from '@features/books/services/book-metadata.service';
import { ExploreBackgroundEnrichmentService } from '../../services/explore-background-enrichment.service';
import type { ExploreBookItem } from '../../models/explore.model';

const QUICK_ADD_STATUSES: readonly BookStatus[] = ['pending', 'reading', 'completed', 'discarded'];
const SYNOPSIS_PREVIEW_LIMIT = 360;

@Component({
  selector: 'app-explore-book-preview-modal',
  standalone: true,
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './explore-book-preview-modal.html',
})
export class ExploreBookPreviewModal implements OnDestroy {
  readonly book = input.required<ExploreBookItem>();
  readonly closed = output<void>();
  readonly selectAuthor = output<string>();

  protected readonly i18n = inject(I18nService);
  private readonly booksService = inject(BooksService);
  private readonly bookMetadata = inject(BookMetadataService);
  private readonly backgroundEnrichment = inject(ExploreBackgroundEnrichmentService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly uiState = inject(UiStateService);
  private readonly undoHistory = inject(UndoHistoryService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  protected readonly CloseIcon = LucideX;
  protected readonly BookOpen = LucideBookOpen;
  protected readonly Plus = LucidePlus;
  protected readonly Check = LucideCheck;
  protected readonly Edit2 = LucideEdit2;
  protected readonly ExternalLink = LucideExternalLink;
  protected readonly Loader = LucideLoader2;
  protected readonly RotateCcw = LucideRotateCcw;
  protected readonly WifiOff = LucideWifiOff;
  protected readonly AlertCircle = LucideAlertCircle;

  protected readonly quickAddStatuses = QUICK_ADD_STATUSES;
  protected readonly displayBook = signal<ExploreBookItem | null>(null);
  protected readonly isEnriching = signal(false);
  protected readonly isAdding = signal(false);
  protected readonly addingStatus = signal<BookStatus | null>(null);
  protected readonly isReconsidering = signal(false);
  protected readonly actionError = signal<string | null>(null);
  protected readonly coverError = signal(false);
  protected readonly isSynopsisExpanded = signal(false);

  private enrichAbortController: AbortController | null = null;

  protected readonly activeBook = computed<ExploreBookItem>(
    () => this.displayBook() ?? this.book()
  );

  protected readonly isOfflineEffective = computed(
    () => this.appPreferences.offlineMode() || this.networkStatus.isOffline()
  );

  protected readonly duplicateMatch = computed(() => {
    const current = this.activeBook();
    return this.bookMetadata.findDuplicateInLibrary({
      isbn: current.isbn,
      title: current.title,
      author: current.author,
    });
  });

  protected readonly existingBook = computed<Book | null>(() => {
    const match = this.duplicateMatch();
    if (!match) return null;
    return this.booksService.books().find((item) => item.id === match.bookId) ?? null;
  });

  protected readonly existingStatusConfig = computed(() => {
    const existing = this.existingBook();
    if (!existing) return null;
    return {
      status: existing.status,
      label: this.i18n.t().status[existing.status],
      badgeClass: BOOK_STATUS_CONFIG[existing.status].badgeClass,
      dotClass: BOOK_STATUS_CONFIG[existing.status].dotClass,
    };
  });

  protected readonly isSynopsisCollapsible = computed(() => {
    const synopsis = this.activeBook().synopsis?.trim() ?? '';
    return synopsis.length > SYNOPSIS_PREVIEW_LIMIT;
  });

  protected readonly visibleSynopsis = computed(() => {
    const synopsis = this.activeBook().synopsis?.trim() ?? '';
    if (!synopsis) return '';
    if (this.isSynopsisExpanded() || synopsis.length <= SYNOPSIS_PREVIEW_LIMIT) {
      return synopsis;
    }
    return `${synopsis.slice(0, SYNOPSIS_PREVIEW_LIMIT).trimEnd()}…`;
  });

  constructor() {
    this.uiState.acquireScrollLock();

    afterNextRender(() => {
      this.closeButton()?.nativeElement.focus();
    });

    effect(() => {
      const incoming = this.book();
      this.enrichAbortController?.abort();
      this.enrichAbortController = null;

      this.displayBook.set(incoming);
      this.coverError.set(false);
      this.isSynopsisExpanded.set(false);
      this.actionError.set(null);
      this.isAdding.set(false);
      this.addingStatus.set(null);

      const needsEnrichment =
        Boolean(incoming.workKey) && (!incoming.synopsis?.trim() || !incoming.totalPages);

      if (needsEnrichment && !this.isOfflineEffective()) {
        void this.enrichBook(incoming);
      } else {
        this.isEnriching.set(false);
      }
    });

    this.destroyRef.onDestroy(() => {
      this.enrichAbortController?.abort();
      this.enrichAbortController = null;
    });
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected statusLabel(status: BookStatus): string {
    return this.i18n.t().status[status];
  }

  protected onEscape(): void {
    if (this.isAdding() || this.isReconsidering()) return;
    this.close();
  }

  protected onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget && !this.isAdding() && !this.isReconsidering()) {
      this.close();
    }
  }

  protected close(): void {
    this.closeController.close(() => {
      this.closed.emit();
    });
  }

  protected onCoverError(): void {
    this.coverError.set(true);
  }

  protected onAuthorClick(): void {
    const author = this.activeBook().author.trim();
    if (!author) return;
    this.closed.emit();
    this.selectAuthor.emit(author);
  }

  protected toggleSynopsis(): void {
    this.isSynopsisExpanded.update((value) => !value);
  }

  protected async onQuickAdd(status: BookStatus): Promise<void> {
    if (this.isAdding() || this.duplicateMatch()) return;

    const current = this.activeBook();
    this.isAdding.set(true);
    this.addingStatus.set(status);
    this.actionError.set(null);

    try {
      const rawCoverUrl = current.coverUrl?.trim() || undefined;
      const immediateCoverUrl =
        rawCoverUrl &&
        (!rawCoverUrl.startsWith('https://') ||
          (!this.isOfflineEffective() && isSafeCoverUrl(rawCoverUrl)))
          ? rawCoverUrl
          : undefined;

      const now = new Date().toISOString();
      const totalPages = Math.max(1, Math.round(current.totalPages ?? 0));
      const newBook: Book = {
        id: crypto.randomUUID(),
        title: current.title.trim(),
        author: current.author.trim(),
        ...(current.isbn ? { isbn: current.isbn } : {}),
        ...(current.publisher ? { publisher: current.publisher } : {}),
        ...(current.publicationYear ? { publicationYear: current.publicationYear } : {}),
        totalPages,
        currentPage: status === 'completed' ? totalPages : 0,
        status,
        ...(immediateCoverUrl ? { coverUrl: immediateCoverUrl } : {}),
        ...(current.genres?.length ? { genre: [...current.genres] } : {}),
        ...(current.synopsis?.trim() ? { synopsis: current.synopsis.trim() } : {}),
        ...(status === 'reading' || status === 'completed' ? { startDate: now } : {}),
        ...(status === 'completed' ? { endDate: now } : {}),
        createdAt: now,
        updatedAt: now,
      };

      await this.booksService.add(newBook);
      this.backgroundEnrichment.enqueueBookHydration(newBook.id, current);

      const undoEntry = this.undoHistory.undoStack().at(-1);
      const toastText = this.i18n
        .t()
        .explore.preview.addedToast.replace('{title}', newBook.title)
        .replace('{status}', this.statusLabel(status));

      this.uiState.showToast(toastText, {
        actionLabel: this.i18n.t().toast.undoAction,
        onAction: () => {
          if (undoEntry) {
            return this.undoHistory.undoById(undoEntry.id).then(() => undefined);
          }
          return this.booksService.remove(newBook.id);
        },
        durationMs: 5000,
      });
    } catch {
      this.actionError.set(this.i18n.t().explore.preview.addError);
    } finally {
      this.isAdding.set(false);
      this.addingStatus.set(null);
    }
  }

  protected onEditDetailsBeforeAdding(): void {
    const current = this.activeBook();
    this.booksService.openCreateModal({
      title: current.title,
      author: current.author,
      ...(current.isbn ? { isbn: current.isbn } : {}),
      ...(current.publisher ? { publisher: current.publisher } : {}),
      ...(current.publicationYear ? { publicationYear: current.publicationYear } : {}),
      ...(current.totalPages ? { totalPages: current.totalPages } : {}),
      ...(current.synopsis ? { synopsis: current.synopsis } : {}),
      ...(current.genres?.length ? { genres: [...current.genres] } : {}),
      ...(current.coverUrl && !this.isOfflineEffective() ? { coverUrl: current.coverUrl } : {}),
      status: 'pending',
    });
    this.closed.emit();
  }

  protected onOpenInLibrary(): void {
    const existing = this.existingBook();
    if (!existing) return;
    this.closed.emit();
    void this.router.navigate(['/books'], { queryParams: { bookId: existing.id } });
  }

  protected async onReconsiderAndOpen(): Promise<void> {
    const existing = this.existingBook();
    if (!existing || this.isReconsidering()) return;

    this.isReconsidering.set(true);
    this.actionError.set(null);
    try {
      await this.booksService.update(existing.id, {
        ...existing,
        status: 'pending',
        discardReason: undefined,
        updatedAt: new Date().toISOString(),
      });
      this.uiState.showToast(this.i18n.t().bookDetail.reconsiderToPendingAction);
      this.closed.emit();
      void this.router.navigate(['/books'], { queryParams: { bookId: existing.id } });
    } catch {
      this.actionError.set(this.i18n.t().explore.preview.addError);
    } finally {
      this.isReconsidering.set(false);
    }
  }

  private async enrichBook(item: ExploreBookItem): Promise<void> {
    const controller = new AbortController();
    this.enrichAbortController = controller;
    this.isEnriching.set(true);

    const candidate: BookMetadataCandidate = {
      id: item.id,
      title: item.title,
      author: item.author,
      isbn: item.isbn,
      workKey: item.workKey,
      publisher: item.publisher,
      publicationYear: item.publicationYear,
      totalPages: item.totalPages,
      coverUrl: item.coverUrl,
      synopsis: item.synopsis,
      genre: item.genres ? [...item.genres] : undefined,
      source: item.source,
    };

    try {
      const enriched = await this.bookMetadata.enrichCandidateOnApply(candidate, controller.signal);
      if (controller.signal.aborted) return;

      this.displayBook.set({
        ...item,
        isbn: enriched.isbn ?? item.isbn,
        publisher: enriched.publisher ?? item.publisher,
        publicationYear: enriched.publicationYear ?? item.publicationYear,
        totalPages: enriched.totalPages ?? item.totalPages,
        coverUrl: enriched.coverUrl ?? item.coverUrl,
        synopsis: enriched.synopsis ?? item.synopsis,
        genres: enriched.genre?.length ? enriched.genre : item.genres,
      });
    } catch {
      // Enrichment is optional; keep the initial discovery payload.
    } finally {
      if (!controller.signal.aborted) {
        this.isEnriching.set(false);
      }
    }
  }
}
