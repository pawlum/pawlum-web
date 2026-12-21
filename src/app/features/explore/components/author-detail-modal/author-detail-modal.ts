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
  LucideBookOpen,
  LucideDynamicIcon,
  LucideGlobe,
  LucideLoader2,
  LucideUser,
  LucideWifiOff,
  LucideX,
} from '@core/icons/lucide-icons';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { NetworkStatusService } from '@core/services/network-status.service';
import { UiStateService } from '@core/services/ui-state.service';
import type { Book, BookStatus } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import type { ExploreAuthorWorksResult, ExploreBookItem } from '../../models/explore.model';
import { AuthorProfileService } from '../../services/author-profile.service';
import {
  buildExploreLibraryIndex,
  lookupExploreBookStatus,
} from '../../utils/explore-library-lookup.utils';
import { ExploreBookCard } from '../explore-book-card/explore-book-card';
import { ExploreBookPreviewModal } from '../explore-book-preview-modal/explore-book-preview-modal';

const BIO_PREVIEW_LIMIT = 260;

@Component({
  selector: 'app-author-detail-modal',
  standalone: true,
  imports: [LucideDynamicIcon, ExploreBookCard, ExploreBookPreviewModal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './author-detail-modal.html',
})
export class AuthorDetailModal implements OnDestroy {
  readonly authorName = input.required<string>();
  readonly closed = output<void>();

  protected readonly i18n = inject(I18nService);
  private readonly authorProfileService = inject(AuthorProfileService);
  private readonly booksService = inject(BooksService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly uiState = inject(UiStateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  protected readonly CloseIcon = LucideX;
  protected readonly UserIcon = LucideUser;
  protected readonly GlobeIcon = LucideGlobe;
  protected readonly BookOpen = LucideBookOpen;
  protected readonly Loader = LucideLoader2;
  protected readonly WifiOff = LucideWifiOff;

  protected readonly profileResult = signal<ExploreAuthorWorksResult | null>(null);
  protected readonly isLoading = signal(false);
  protected readonly photoError = signal(false);
  protected readonly isBioExpanded = signal(false);
  protected readonly selectedPreviewBook = signal<ExploreBookItem | null>(null);

  private abortController: AbortController | null = null;

  protected readonly isOfflineEffective = computed(
    () => this.appPreferences.offlineMode() || this.networkStatus.isOffline()
  );

  protected readonly author = computed(() => this.profileResult()?.author ?? null);

  protected readonly displayName = computed(
    () => this.author()?.name?.trim() || this.authorName().trim()
  );

  protected readonly displayPhotoUrl = computed(() => {
    if (this.photoError()) return null;
    return this.author()?.photoUrl ?? null;
  });

  protected readonly lifespanLabel = computed(() => {
    const a = this.author();
    if (!a) return null;
    if (a.birthYear && a.deathYear) {
      return `${a.birthYear}–${a.deathYear}`;
    }
    if (a.birthYear) {
      return `${this.i18n.t().explore.authorModal.bornPrefix} ${a.birthYear}`;
    }
    return null;
  });

  protected readonly libraryIndex = computed<ReadonlyMap<string, BookStatus>>(() =>
    buildExploreLibraryIndex(this.booksService.books())
  );

  protected readonly localBooks = computed<readonly Book[]>(() => {
    const target = normalizeSearchText(this.authorName());
    if (!target) return [];
    return this.booksService.books().filter((book) => {
      const normalized = normalizeSearchText(book.author);
      return normalized === target || normalized.includes(target);
    });
  });

  protected readonly discoveredBooks = computed<readonly ExploreBookItem[]>(
    () => this.profileResult()?.books ?? []
  );

  protected readonly worksCountLabel = computed(() => {
    const count = this.discoveredBooks().length;
    if (count <= 0) return null;
    return this.i18n.t().explore.authorPanel.worksCount.replace('{count}', String(count));
  });

  protected readonly isBioCollapsible = computed(() => {
    const bio = this.author()?.bio?.trim() ?? '';
    return bio.length > BIO_PREVIEW_LIMIT;
  });

  protected readonly visibleBio = computed(() => {
    const bio = this.author()?.bio?.trim() ?? '';
    if (!bio) return '';
    if (this.isBioExpanded() || bio.length <= BIO_PREVIEW_LIMIT) {
      return bio;
    }
    return `${bio.slice(0, BIO_PREVIEW_LIMIT).trimEnd()}…`;
  });

  constructor() {
    this.uiState.acquireScrollLock();

    afterNextRender(() => {
      this.closeButton()?.nativeElement.focus();
    });

    effect(() => {
      const name = this.authorName().trim();
      this.abortController?.abort();
      this.abortController = null;

      this.photoError.set(false);
      this.isBioExpanded.set(false);
      this.selectedPreviewBook.set(null);
      this.profileResult.set(null);

      if (!name) {
        this.isLoading.set(false);
        return;
      }

      void this.loadAuthor(name);
    });

    this.destroyRef.onDestroy(() => {
      this.abortController?.abort();
      this.abortController = null;
    });
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected getLibraryStatus(book: ExploreBookItem): BookStatus | null {
    return lookupExploreBookStatus(book, this.libraryIndex());
  }

  protected onEscape(): void {
    if (this.selectedPreviewBook()) {
      this.selectedPreviewBook.set(null);
      return;
    }
    this.closed.emit();
  }

  protected onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) {
      this.closed.emit();
    }
  }

  protected onPhotoError(): void {
    this.photoError.set(true);
  }

  protected toggleBio(): void {
    this.isBioExpanded.update((expanded) => !expanded);
  }

  protected onSelectLocalBook(book: Book): void {
    this.closed.emit();
    void this.router.navigate(['/books'], { queryParams: { bookId: book.id } });
  }

  protected onSelectDiscoveredBook(book: ExploreBookItem): void {
    const owned = this.findMatchingLocalBook(book);
    if (owned) {
      this.closed.emit();
      void this.router.navigate(['/books'], { queryParams: { bookId: owned.id } });
      return;
    }
    this.selectedPreviewBook.set(book);
  }

  protected onClosePreviewBook(): void {
    this.selectedPreviewBook.set(null);
  }

  protected onSelectAuthorFromPreview(nextAuthorName: string): void {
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

  private async loadAuthor(name: string): Promise<void> {
    const controller = new AbortController();
    this.abortController = controller;
    this.isLoading.set(true);

    try {
      const result = await this.authorProfileService.loadAuthorProfile(name, {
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
}
