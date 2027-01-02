import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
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
  LucideBookOpen,
  LucideChevronDown,
  LucideDynamicIcon,
  LucideGlobe,
  LucideLayers,
  LucideLoader2,
  LucideUser,
  LucideWifiOff,
  LucideX,
} from '@core/icons/lucide-icons';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { NetworkStatusService } from '@core/services/network-status.service';
import { UiStateService } from '@core/services/ui-state.service';
import { createSheetCloseController } from '@core/utils/sheet-close.utils';
import type { Book, BookStatus } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import type { ExploreSagaItem } from '../../models/explore-saga.model';
import type {
  ExploreAuthorWorksResult,
  ExploreBookItem,
  ExploreResolvedLanguage,
} from '../../models/explore.model';
import { AuthorProfileService } from '../../services/author-profile.service';
import { ExploreSagaService } from '../../services/explore-saga.service';
import { lookupExploreBookStatus } from '../../utils/explore-library-lookup.utils';
import { matchSagaVolumesWithLibrary } from '../../utils/explore-saga-providers.utils';
import { ExploreBookCard } from '../explore-book-card/explore-book-card';
import { ExploreBookPreviewModal } from '../explore-book-preview-modal/explore-book-preview-modal';
import { ExploreSagaCard } from '../explore-saga-card/explore-saga-card';
import { ExploreSagaPreviewModal } from '../explore-saga-preview-modal/explore-saga-preview-modal';
import { AuthorDetailViewModel } from './author-detail-modal.utils';

@Component({
  selector: 'app-author-detail-modal',
  standalone: true,
  imports: [
    LucideDynamicIcon,
    ExploreBookCard,
    ExploreBookPreviewModal,
    ExploreSagaCard,
    ExploreSagaPreviewModal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './author-detail-modal.html',
})
export class AuthorDetailModal implements OnDestroy {
  readonly authorName = input.required<string>();
  readonly closed = output<void>();

  public readonly i18n = inject(I18nService);
  private readonly authorProfileService = inject(AuthorProfileService);
  private readonly exploreSagaService = inject(ExploreSagaService);
  public readonly booksService = inject(BooksService);
  public readonly appPreferences = inject(AppPreferencesService);
  public readonly networkStatus = inject(NetworkStatusService);
  private readonly uiState = inject(UiStateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly closeController = createSheetCloseController();
  public readonly isClosing = this.closeController.isClosing;

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  public readonly CloseIcon = LucideX;
  public readonly ChevronDownIcon = LucideChevronDown;
  public readonly UserIcon = LucideUser;
  public readonly GlobeIcon = LucideGlobe;
  public readonly BookOpen = LucideBookOpen;
  public readonly LayersIcon = LucideLayers;
  public readonly Loader = LucideLoader2;
  public readonly WifiOff = LucideWifiOff;

  public readonly state: AuthorDetailViewModel = new AuthorDetailViewModel(this);
  public readonly profileResult = signal<ExploreAuthorWorksResult | null>(null);
  public readonly isLoading = signal(false);
  public readonly photoError = signal(false);
  public readonly isBioExpanded = signal(false);
  public readonly originalEditionsOverride = signal<boolean | null>(null);
  public readonly selectedPreviewBook = signal<ExploreBookItem | null>(null);
  public readonly authorSagas = signal<readonly ExploreSagaItem[]>([]);
  public readonly isLoadingSagas = signal(false);
  public readonly selectedSaga = signal<ExploreSagaItem | null>(null);

  private abortController: AbortController | null = null;
  private sagasAbortController: AbortController | null = null;

  constructor() {
    void this.i18n.ensureDomain('explore');
    this.uiState.acquireScrollLock();

    effect(() => {
      if (this.i18n.isDomainReady('explore')) {
        this.closeButton()?.nativeElement.focus();
      }
    });

    effect(() => {
      const name = this.authorName().trim();
      const language = this.state.activeLanguage();
      this.abortController?.abort();
      this.abortController = null;
      this.sagasAbortController?.abort();
      this.sagasAbortController = null;

      this.photoError.set(false);
      this.isBioExpanded.set(false);
      this.originalEditionsOverride.set(null);
      this.selectedPreviewBook.set(null);
      this.selectedSaga.set(null);
      this.profileResult.set(null);
      this.authorSagas.set([]);

      if (!name) {
        this.isLoading.set(false);
        this.isLoadingSagas.set(false);
        return;
      }

      void this.loadAuthor(name, language);
      void this.loadAuthorSagas(name);
    });

    this.destroyRef.onDestroy(() => {
      this.abortController?.abort();
      this.abortController = null;
      this.sagasAbortController?.abort();
      this.sagasAbortController = null;
    });
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  public getLibraryStatus(book: ExploreBookItem): BookStatus | null {
    return lookupExploreBookStatus(book, this.state.libraryIndex());
  }

  public getSagaOwnedCount(saga: ExploreSagaItem): number {
    return matchSagaVolumesWithLibrary(saga, this.booksService.books()).filter((m) =>
      Boolean(m.existingBook)
    ).length;
  }

  public onSelectSaga(saga: ExploreSagaItem): void {
    this.selectedSaga.set(saga);
  }

  public onCloseSagaPreview(): void {
    this.selectedSaga.set(null);
  }

  public onEscape(): void {
    if (this.selectedSaga()) {
      this.selectedSaga.set(null);
      return;
    }
    if (this.selectedPreviewBook()) {
      this.selectedPreviewBook.set(null);
      return;
    }
    this.close();
  }

  public onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  public close(): void {
    this.closeController.close(() => {
      this.closed.emit();
    });
  }

  public onPhotoError(): void {
    this.photoError.set(true);
  }

  public toggleBio(): void {
    this.isBioExpanded.update((expanded) => !expanded);
  }

  public toggleOriginalEditions(): void {
    this.originalEditionsOverride.set(!this.state.isOriginalEditionsExpanded());
  }

  public onSelectLocalBook(book: Book): void {
    this.closed.emit();
    void this.router.navigate(['/books'], { queryParams: { bookId: book.id } });
  }

  public onSelectDiscoveredBook(book: ExploreBookItem): void {
    const owned = this.findMatchingLocalBook(book);
    if (owned) {
      this.closed.emit();
      void this.router.navigate(['/books'], { queryParams: { bookId: owned.id } });
      return;
    }
    this.selectedPreviewBook.set(book);
  }

  public onClosePreviewBook(): void {
    this.selectedPreviewBook.set(null);
  }

  public onSelectAuthorFromPreview(nextAuthorName: string): void {
    this.selectedPreviewBook.set(null);
    const trimmed = nextAuthorName.trim();
    if (trimmed && normalizeSearchText(trimmed) !== normalizeSearchText(this.authorName())) {
      this.uiState.openAuthorModal(trimmed);
    }
  }

  private findMatchingLocalBook(item: ExploreBookItem): Book | undefined {
    const targetTitle = normalizeSearchText(item.title);
    return this.booksService.books().find((book) => {
      if (item.isbn && book.isbn && item.isbn === book.isbn) {
        return true;
      }
      return normalizeSearchText(book.title) === targetTitle;
    });
  }

  private async loadAuthor(name: string, language: ExploreResolvedLanguage): Promise<void> {
    const controller = new AbortController();
    this.abortController = controller;
    this.isLoading.set(true);

    try {
      const result = await this.authorProfileService.loadAuthorProfile(name, {
        scopeOverride: language,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        this.profileResult.set(result);
      }
    } catch {
      if (!controller.signal.aborted) {
        this.profileResult.set(null);
      }
    } finally {
      if (!controller.signal.aborted) {
        this.isLoading.set(false);
      }
    }
  }

  private async loadAuthorSagas(name: string): Promise<void> {
    const controller = new AbortController();
    this.sagasAbortController = controller;
    this.isLoadingSagas.set(true);

    try {
      const result = await this.exploreSagaService.loadAuthorSagas(name, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        this.authorSagas.set(result.items);
      }
    } catch {
      if (!controller.signal.aborted) {
        this.authorSagas.set([]);
      }
    } finally {
      if (!controller.signal.aborted) {
        this.isLoadingSagas.set(false);
      }
    }
  }
}
