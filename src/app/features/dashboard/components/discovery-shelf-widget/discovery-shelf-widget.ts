import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideBookOpen,
  LucideCheck,
  LucideCompass,
  LucideDynamicIcon,
  LucidePlay,
  LucidePlus,
} from '@core/icons/lucide-icons';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ThemeService } from '@core/services/theme.service';
import { UiStateService } from '@core/services/ui-state.service';
import { UndoHistoryService } from '@core/services/undo-history.service';
import type { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import type { ExploreBookItem } from '@features/explore/models/explore.model';
import { LocalHeuristicRecommendationsProvider } from '@features/explore/services/local-recommendations.provider';
import { buildReaderTasteProfile } from '@features/explore/utils/reader-taste-profile.utils';
import { ResolveCoverPipe } from '@shared/pipes/resolve-cover.pipe';

const MAX_SHELF_ITEMS = 5;

@Component({
  selector: 'app-discovery-shelf-widget',
  standalone: true,
  imports: [RouterLink, LucideDynamicIcon, ResolveCoverPipe],
  templateUrl: './discovery-shelf-widget.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block min-w-0',
  },
})
export class DiscoveryShelfWidgetComponent {
  readonly books = input.required<readonly Book[]>();
  readonly explorePreview = output<ExploreBookItem>();
  readonly openBookDetail = output<Book>();
  readonly startReading = output<Book>();

  protected readonly i18n = inject(I18nService);
  private readonly themeService = inject(ThemeService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly booksService = inject(BooksService);
  private readonly recommendationsProvider = inject(LocalHeuristicRecommendationsProvider);
  private readonly uiState = inject(UiStateService);
  private readonly undoHistory = inject(UndoHistoryService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly PlusIcon = LucidePlus;
  protected readonly CheckIcon = LucideCheck;
  protected readonly PlayIcon = LucidePlay;
  protected readonly CompassIcon = LucideCompass;
  protected readonly BookOpenIcon = LucideBookOpen;

  private activeAbortController: AbortController | null = null;
  private lastLoadedSignature: string | null = null;

  protected readonly isFelineTheme = computed(() => this.themeService.themePack() === 'feline');
  protected readonly isOfflineMode = computed(() => this.appPreferences.offlineMode());

  protected readonly savingIds = signal<ReadonlySet<string>>(new Set());
  protected readonly savedIds = signal<ReadonlySet<string>>(new Set());
  protected readonly failedCoverIds = signal<ReadonlySet<string>>(new Set());

  protected readonly recommendationItems = computed<readonly ExploreBookItem[]>(() => {
    if (this.appPreferences.offlineMode() || !this.appPreferences.exploreRecommendationsEnabled()) {
      return [];
    }
    const items = this.recommendationsProvider.recommendations();
    return items.slice(0, MAX_SHELF_ITEMS);
  });

  protected readonly pendingShelfBooks = computed<readonly Book[]>(() =>
    this.books()
      .filter((book) => book.status === 'pending')
      .sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : b.updatedAt < a.updatedAt ? -1 : 0))
      .slice(0, MAX_SHELF_ITEMS)
  );

  protected readonly displayMode = computed<'recommendations' | 'tbr' | 'empty'>(() => {
    if (this.recommendationItems().length > 0) {
      return 'recommendations';
    }
    if (this.pendingShelfBooks().length > 0) {
      return 'tbr';
    }
    return 'empty';
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.activeAbortController?.abort();
      this.activeAbortController = null;
    });

    effect(() => {
      const offline = this.appPreferences.offlineMode();
      const enabled = this.appPreferences.exploreRecommendationsEnabled();
      const scope = this.appPreferences.exploreLanguageScope();
      const currentBooks = this.books();

      if (offline || !enabled) {
        this.activeAbortController?.abort();
        this.activeAbortController = null;
        this.lastLoadedSignature = null;
        return;
      }

      const profile = buildReaderTasteProfile(currentBooks);
      if (profile.isColdStart) {
        return;
      }

      const key = `${scope}:${profile.signature}`;
      if (this.lastLoadedSignature === key) {
        return;
      }
      this.lastLoadedSignature = key;

      this.activeAbortController?.abort();
      const controller = new AbortController();
      this.activeAbortController = controller;

      void this.recommendationsProvider
        .loadRecommendations(profile, scope, { signal: controller.signal })
        .catch(() => {
          // Graceful fallback to local pending shelf when discovery fetch fails.
        });
    });
  }

  protected markCoverFailed(id: string): void {
    this.failedCoverIds.update((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }

  protected isSaved(id: string): boolean {
    return this.savedIds().has(id);
  }

  protected isSaving(id: string): boolean {
    return this.savingIds().has(id);
  }

  protected hasRemoteCover(item: ExploreBookItem): boolean {
    return !this.isOfflineMode() && Boolean(item.coverUrl) && !this.failedCoverIds().has(item.id);
  }

  protected async saveRecommendation(item: ExploreBookItem): Promise<void> {
    if (this.isSaving(item.id) || this.isSaved(item.id)) {
      return;
    }

    this.savingIds.update((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      return next;
    });

    try {
      const now = new Date().toISOString();
      const totalPages =
        typeof item.totalPages === 'number' && Number.isFinite(item.totalPages)
          ? Math.max(0, Math.round(item.totalPages))
          : 0;

      const newBook: Book = {
        id: crypto.randomUUID(),
        title: item.title.trim(),
        author: item.author.trim(),
        ...(item.isbn ? { isbn: item.isbn } : {}),
        ...(item.publisher ? { publisher: item.publisher } : {}),
        ...(item.publicationYear ? { publicationYear: item.publicationYear } : {}),
        totalPages,
        currentPage: 0,
        status: 'pending',
        ...(!this.isOfflineMode() && item.coverUrl ? { coverUrl: item.coverUrl } : {}),
        ...(item.genres?.length ? { genre: [...item.genres] } : {}),
        ...(item.synopsis?.trim() ? { synopsis: item.synopsis.trim() } : {}),
        createdAt: now,
        updatedAt: now,
      };

      await this.booksService.add(newBook);

      this.savedIds.update((prev) => {
        const next = new Set(prev);
        next.add(item.id);
        return next;
      });

      const undoEntry = this.undoHistory.undoStack().at(-1);
      const toastText = this.i18n
        .t()
        .dashboard.discoveryShelf.savedToast.replace('{title}', newBook.title);

      this.uiState.showToast(toastText, {
        actionLabel: this.i18n.t().toast.undoAction,
        onAction: () => {
          this.savedIds.update((prev) => {
            const next = new Set(prev);
            next.delete(item.id);
            return next;
          });
          if (undoEntry) {
            return this.undoHistory.undoById(undoEntry.id).then(() => undefined);
          }
          return this.booksService.remove(newBook.id);
        },
        durationMs: 5000,
      });
    } finally {
      this.savingIds.update((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  }
}
