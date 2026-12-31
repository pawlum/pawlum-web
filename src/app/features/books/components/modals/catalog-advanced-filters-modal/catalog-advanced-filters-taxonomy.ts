import {
  activeSubgenreGroups,
  genreDisplayList,
  isSubgenreSelected,
  toggleGenre,
  toggleSubgenre,
} from './catalog-advanced-filters.utils';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { CatalogFilterCriteria } from '../../../models/catalog-filter.model';
import { normalizeGenreKey } from '@domain/books/utils/tag-normalization.utils';
import {
  parseRootGenreToken,
  resolveRootGenreId,
  RootGenreGroup,
  RootGenreSubgenre,
} from '@domain/books/utils/genre-taxonomy.utils';
import { GenreFrequencyItem } from './catalog-advanced-filters-modal';

const DEFAULT_GENRE_LIMIT = 8;
@Component({
  selector: 'app-catalog-advanced-filters-taxonomy',
  standalone: true,
  templateUrl: './catalog-advanced-filters-taxonomy.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogAdvancedFiltersTaxonomyComponent {
  protected readonly i18n = inject(I18nService);
  readonly criteria = input.required<CatalogFilterCriteria>();
  readonly genreFrequencyList = input<GenreFrequencyItem[]>([]);
  readonly rootGenreGroups = input<RootGenreGroup[]>([]);
  readonly criteriaChange = output<Partial<CatalogFilterCriteria>>();
  // Internal UI state
  protected readonly genreSearchQuery = signal<string>('');
  protected readonly showAllGenres = signal<boolean>(false);
  protected readonly genreViewMode = signal<'grouped' | 'raw'>('grouped');

  protected readonly hasRootGenreGroups = computed(() => this.rootGenreGroups().length > 0);

  protected readonly isGroupedGenreMode = computed(
    () => this.hasRootGenreGroups() && this.genreViewMode() === 'grouped'
  );

  protected readonly activeGenreDisplayList = computed(() =>
    genreDisplayList(this.isGroupedGenreMode(), this.rootGenreGroups(), this.genreFrequencyList())
  );

  protected readonly showGenreSearch = computed(
    () => this.activeGenreDisplayList().length > DEFAULT_GENRE_LIMIT
  );

  protected readonly visibleGenreItems = computed<
    Array<{ token: string; label: string; count: number }>
  >(() => {
    const all = this.activeGenreDisplayList();
    const query = normalizeGenreKey(this.genreSearchQuery());
    if (query) {
      return all.filter(
        (item) =>
          normalizeGenreKey(item.label).includes(query) ||
          normalizeGenreKey(item.token).includes(query)
      );
    }

    if (this.showAllGenres() || all.length <= DEFAULT_GENRE_LIMIT) {
      return all;
    }

    const top = all.slice(0, DEFAULT_GENRE_LIMIT);
    const topKeys = new Set(top.map((item) => normalizeGenreKey(item.token)));
    const selectedKeys = new Set(this.criteria().genres.map((g) => normalizeGenreKey(g)));
    const extraSelected = all.filter((item) => {
      const key = normalizeGenreKey(item.token);
      return selectedKeys.has(key) && !topKeys.has(key);
    });

    return [...top, ...extraSelected];
  });

  protected readonly activeSubgenreGroups = computed(() =>
    activeSubgenreGroups(this.isGroupedGenreMode(), this.criteria().genres, this.rootGenreGroups())
  );

  protected readonly showAllGenresToggle = computed(
    () =>
      this.activeGenreDisplayList().length > DEFAULT_GENRE_LIMIT && !this.genreSearchQuery().trim()
  );

  protected onGenreSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.genreSearchQuery.set(target.value);
  }

  protected clearGenreSearch(): void {
    this.genreSearchQuery.set('');
  }

  protected toggleShowAllGenres(): void {
    this.showAllGenres.update((expanded) => !expanded);
  }

  protected clearAllGenres(): void {
    this.criteriaChange.emit({ genres: [] });
  }

  protected setGenreViewMode(mode: 'grouped' | 'raw'): void {
    this.genreViewMode.set(mode);
    this.genreSearchQuery.set('');
  }

  protected onGenreToggle(genre: string): void {
    this.criteriaChange.emit({ genres: toggleGenre(this.criteria().genres, genre) });
  }

  protected onSubgenreToggle(group: RootGenreGroup, sub: RootGenreSubgenre): void {
    this.criteriaChange.emit({ genres: toggleSubgenre(this.criteria().genres, group, sub) });
  }

  protected isGenreSelected(genre: string): boolean {
    const normalizedTarget = normalizeGenreKey(genre);
    if (this.criteria().genres.some((g) => normalizeGenreKey(g) === normalizedTarget)) {
      return true;
    }
    const targetRootId = parseRootGenreToken(genre);
    if (targetRootId && this.isGroupedGenreMode()) {
      return this.criteria().genres.some((g) => {
        if (parseRootGenreToken(g) !== null) return false;
        return resolveRootGenreId(g) === targetRootId;
      });
    }
    return false;
  }

  protected isSubgenreSelected(sub: RootGenreSubgenre): boolean {
    return isSubgenreSelected(this.criteria().genres, sub);
  }

  protected getShowAllGenresLabel(): string {
    return this.i18n
      .t()
      .catalog.advancedModal.genresShowAll.replace(
        '{count}',
        String(this.activeGenreDisplayList().length)
      );
  }
}
