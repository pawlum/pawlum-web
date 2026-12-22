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
  untracked,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideChevronDown,
  LucideChevronUp,
  LucideDynamicIcon,
  LucideLoader2,
  LucideSearch,
  LucideX,
} from '@core/icons/lucide-icons';
import type { LocalAuthorCacheEntry } from '../../models/explore-recommendations.model';
import { getAuthorInitials } from '../../schemas/explore-author.schema';
import type { ExploreSearchMode } from '../../utils/explore-library-lookup.utils';

const DEBOUNCE_MS = 180;
const AUTHORS_PREVIEW_COUNT = 8;

@Component({
  selector: 'app-explore-search-bar',
  standalone: true,
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './explore-search-bar.html',
})
export class ExploreSearchBar {
  protected readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly Search = LucideSearch;
  protected readonly X = LucideX;
  protected readonly Loader = LucideLoader2;
  protected readonly ChevronDown = LucideChevronDown;
  protected readonly ChevronUp = LucideChevronUp;

  protected readonly authorsPreviewCount = AUTHORS_PREVIEW_COUNT;

  readonly query = input<string>('');
  readonly mode = input<ExploreSearchMode>('all');
  readonly offline = input<boolean>(false);
  readonly localAuthors = input<readonly LocalAuthorCacheEntry[]>([]);
  readonly authorPhotos = input<ReadonlyMap<string, string>>(new Map());
  readonly isSearching = input<boolean>(false);

  readonly queryChange = output<string>();
  readonly modeChange = output<ExploreSearchMode>();
  readonly clearSearch = output<void>();
  readonly selectAuthorChip = output<string>();
  readonly authorsExpandedChange = output<boolean>();

  protected readonly inputValue = signal('');
  protected readonly failedPhotoNames = signal<ReadonlySet<string>>(new Set());
  protected readonly isAuthorsExpanded = signal(false);
  protected readonly canExpandAuthors = computed(
    () => this.localAuthors().length > AUTHORS_PREVIEW_COUNT
  );
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly modes: readonly ExploreSearchMode[] = ['all', 'books', 'authors', 'sagas'];

  constructor() {
    effect(() => {
      const external = this.query();
      if (external !== untracked(() => this.inputValue())) {
        this.inputValue.set(external);
      }
    });

    this.destroyRef.onDestroy(() => {
      this.cancelDebounce();
    });
  }

  protected modeLabel(mode: ExploreSearchMode): string {
    const s = this.i18n.t().explore.search;
    switch (mode) {
      case 'all':
        return s.modeAll;
      case 'books':
        return s.modeBooks;
      case 'authors':
        return s.modeAuthors;
      case 'sagas':
        return s.modeSagas;
    }
  }

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.inputValue.set(value);
    this.cancelDebounce();
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      this.queryChange.emit(value.trim());
    }, DEBOUNCE_MS);
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    this.cancelDebounce();
    this.queryChange.emit(this.inputValue().trim());
  }

  protected onClear(): void {
    this.cancelDebounce();
    this.inputValue.set('');
    this.clearSearch.emit();
  }

  protected onSelectMode(mode: ExploreSearchMode): void {
    if (mode !== this.mode()) {
      this.modeChange.emit(mode);
    }
  }

  protected onAuthorChip(authorName: string): void {
    this.selectAuthorChip.emit(authorName);
  }

  protected onToggleAuthorsExpanded(): void {
    const next = !this.isAuthorsExpanded();
    this.isAuthorsExpanded.set(next);
    this.authorsExpandedChange.emit(next);
  }

  protected authorChipAriaLabel(author: LocalAuthorCacheEntry): string {
    return this.i18n
      .t()
      .explore.search.authorBooksCountAria.replace('{author}', author.name)
      .replace('{count}', String(author.bookCount));
  }

  protected getAuthorPhoto(normalizedName: string): string | null {
    if (this.failedPhotoNames().has(normalizedName)) return null;
    return this.authorPhotos().get(normalizedName) ?? null;
  }

  protected authorInitials(name: string): string {
    return getAuthorInitials(name);
  }

  protected onAuthorPhotoError(normalizedName: string): void {
    this.failedPhotoNames.update((current) => {
      const next = new Set(current);
      next.add(normalizedName);
      return next;
    });
  }

  private cancelDebounce(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }
}
