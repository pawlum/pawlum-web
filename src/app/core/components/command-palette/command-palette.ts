import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { I18nService } from '../../i18n/i18n.service';
import {
  LucideBookOpen,
  LucideDynamicIcon,
  LucideKeyboard,
  LucideLayers,
  LucideSearch,
  LucideSettings,
  LucideX,
} from '../../icons/lucide-icons';
import {
  COMMAND_PALETTE_SOURCES,
  CommandPaletteCategory,
  CommandPaletteItem,
  CommandPaletteSource,
} from '../../models/command-palette.model';
import { DEFAULT_SHORTCUT_BINDINGS } from '../../models/keyboard-shortcuts.model';
import { formatShortcutBinding } from '../../models/keyboard-shortcuts-capture.utils';
import { AppPreferencesService } from '../../services/app-preferences.service';
import { KeyboardShortcutsService } from '../../services/keyboard-shortcuts.service';

const MAX_RESULTS_WITH_QUERY = 20;
const MAX_RESULTS_EMPTY_QUERY = 10;
export const COMMAND_PALETTE_SEARCH_DEBOUNCE_MS = 85;

interface IndexedCommandPaletteItem {
  readonly item: CommandPaletteItem;
  readonly searchableText: string;
}

@Component({
  selector: 'app-command-palette',
  imports: [LucideDynamicIcon],
  templateUrl: './command-palette.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandPaletteComponent {
  protected readonly shortcuts = inject(KeyboardShortcutsService);
  protected readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sources = inject<readonly CommandPaletteSource[]>(COMMAND_PALETTE_SOURCES, {
    optional: true,
  });

  private searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly SearchIcon = LucideSearch;
  protected readonly CloseIcon = LucideX;
  protected readonly BookOpenIcon = LucideBookOpen;
  protected readonly LayersIcon = LucideLayers;
  protected readonly SettingsIcon = LucideSettings;
  protected readonly KeyboardIcon = LucideKeyboard;

  private readonly searchInputRef = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  protected readonly query = signal('');
  protected readonly debouncedQuery = signal('');
  protected readonly activeIndex = signal(0);

  private readonly routeItems = computed<readonly CommandPaletteItem[]>(() => {
    const titles = this.i18n.t().routeTitles;
    return [
      {
        id: 'route:dashboard',
        category: 'routes',
        title: titles.dashboard,
        route: '/',
        keywords: ['inicio', 'home', 'dashboard'],
      },
      {
        id: 'route:books',
        category: 'routes',
        title: titles.books,
        route: '/books',
        keywords: ['libros', 'books', 'library', 'biblioteca', 'catalogo'],
      },
      {
        id: 'route:series',
        category: 'routes',
        title: titles.series,
        route: '/series',
        keywords: ['sagas', 'series'],
      },
      {
        id: 'route:stats',
        category: 'routes',
        title: titles.stats,
        route: '/stats',
        keywords: ['estadisticas', 'stats', 'analytics'],
      },
      {
        id: 'route:settings',
        category: 'routes',
        title: titles.settings,
        route: '/settings',
        keywords: ['ajustes', 'settings', 'configuracion'],
      },
      {
        id: 'route:about',
        category: 'routes',
        title: titles.about,
        route: '/about',
        keywords: ['acerca', 'about', 'version'],
      },
    ];
  });

  protected readonly allItems = computed<readonly CommandPaletteItem[]>(() => {
    const external = (this.sources ?? []).flatMap((source) => source.getItems());
    return [...this.routeItems(), ...external];
  });

  private readonly indexedItems = computed<readonly IndexedCommandPaletteItem[]>(() => {
    return this.allItems().map((item) => ({
      item,
      searchableText: [item.title, item.subtitle ?? '', ...(item.keywords ?? [])]
        .join(' ')
        .toLocaleLowerCase(),
    }));
  });

  protected readonly filteredItems = computed<readonly CommandPaletteItem[]>(() => {
    const rawQuery = this.debouncedQuery().trim().toLocaleLowerCase();
    const indexed = this.indexedItems();

    if (!rawQuery) {
      return indexed.slice(0, MAX_RESULTS_EMPTY_QUERY).map((entry) => entry.item);
    }

    const tokens = rawQuery.split(/\s+/).filter(Boolean);
    const matches: CommandPaletteItem[] = [];
    for (const entry of indexed) {
      if (tokens.every((token) => entry.searchableText.includes(token))) {
        matches.push(entry.item);
        if (matches.length >= MAX_RESULTS_WITH_QUERY) {
          break;
        }
      }
    }
    return matches;
  });

  protected readonly shortcutRows = computed(() => {
    const cp = this.i18n.t().commandPalette;
    const bindings =
      typeof this.appPreferences?.effectiveKeyboardShortcuts === 'function'
        ? this.appPreferences.effectiveKeyboardShortcuts()
        : DEFAULT_SHORTCUT_BINDINGS;
    return [
      {
        id: 'commandPalette',
        keys: formatShortcutBinding(bindings.commandPalette),
        label: cp.shortcutCommandPalette,
      },
      { id: 'undo', keys: 'Ctrl/Cmd + Z', label: cp.shortcutUndo },
      { id: 'redo', keys: 'Ctrl/Cmd + Shift + Z', label: cp.shortcutRedo },
      { id: 'newBook', keys: formatShortcutBinding(bindings.newBook), label: cp.shortcutNewBook },
      {
        id: 'focusSearch',
        keys: formatShortcutBinding(bindings.focusSearch),
        label: cp.shortcutSearchCatalog,
      },
      {
        id: 'shortcutsHelp',
        keys: formatShortcutBinding(bindings.shortcutsHelp),
        label: cp.shortcutHelp,
      },
      { id: 'escape', keys: 'Esc', label: cp.shortcutEscape },
    ] as const;
  });

  constructor() {
    for (const source of this.sources ?? []) {
      void source.preload?.().catch((error: unknown) => {
        console.warn('[CommandPalette] Failed to preload source:', error);
      });
    }

    this.destroyRef.onDestroy(() => {
      this.cancelSearchDebounce();
    });

    effect(() => {
      const mode = this.shortcuts.commandPaletteMode();
      const inputEl = this.searchInputRef()?.nativeElement;
      if (mode === 'search' && inputEl) {
        untracked(() => {
          this.activeIndex.set(0);
          queueMicrotask(() => inputEl.focus());
        });
      }
    });
  }

  protected onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    const value = target?.value ?? '';
    this.query.set(value);
    this.activeIndex.set(0);
    this.cancelSearchDebounce();

    if (!value.trim()) {
      this.debouncedQuery.set('');
      return;
    }

    this.searchDebounceTimer = setTimeout(() => {
      this.searchDebounceTimer = null;
      this.debouncedQuery.set(value);
      this.activeIndex.set(0);
    }, COMMAND_PALETTE_SEARCH_DEBOUNCE_MS);
  }

  protected onSearchKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && this.searchDebounceTimer !== null) {
      this.cancelSearchDebounce();
      this.debouncedQuery.set(this.query());
      this.activeIndex.set(0);
    }

    const items = this.filteredItems();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (items.length > 0) {
        this.activeIndex.update((index) => (index + 1) % items.length);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (items.length > 0) {
        this.activeIndex.update((index) => (index - 1 + items.length) % items.length);
      }
      return;
    }

    if (event.key === 'Enter') {
      const selected = items[this.activeIndex()];
      if (selected) {
        event.preventDefault();
        this.selectItem(selected);
      }
    }
  }

  protected selectItem(item: CommandPaletteItem): void {
    this.shortcuts.closeCommandPalette();
    if (item.action) {
      item.action();
      return;
    }
    if (item.route) {
      void this.router.navigate([item.route], {
        queryParams: item.queryParams,
      });
    }
  }

  private cancelSearchDebounce(): void {
    if (this.searchDebounceTimer !== null) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
  }

  protected switchToMode(mode: 'search' | 'shortcuts'): void {
    this.shortcuts.commandPaletteMode.set(mode);
  }

  protected getCategoryLabel(category: CommandPaletteCategory): string {
    const cp = this.i18n.t().commandPalette;
    switch (category) {
      case 'books':
        return cp.sectionBooks;
      case 'series':
        return cp.sectionSeries;
      case 'routes':
        return cp.sectionRoutes;
      case 'settings':
        return cp.sectionSettings;
    }
  }

  protected getCategoryIcon(category: CommandPaletteCategory) {
    switch (category) {
      case 'books':
        return this.BookOpenIcon;
      case 'series':
        return this.LayersIcon;
      case 'settings':
        return this.SettingsIcon;
      case 'routes':
        return this.SearchIcon;
    }
  }
}
