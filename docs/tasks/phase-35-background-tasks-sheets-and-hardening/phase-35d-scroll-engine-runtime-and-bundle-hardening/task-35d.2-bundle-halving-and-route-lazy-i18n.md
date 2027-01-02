# Task 35D.2 — Initial Bundle Reduction (`< 850 kB`, 0 Warnings) & Route-Scoped Lazy i18n

## Objective

Reduce the initial production bundle from **`1,024.67 kB`** (`+174.67 kB` over budget) to **strictly `< 850 kB` raw with 0 Angular build warnings**, by eliminating eager leaks into `main.js` and lazy-loading route-specific Spanish & English i18n domains on navigation without any flash of untranslated text.

---

## Measured Bundle Leaks (`dist/pawlum/browser-stats.json`)

| Leak in `main-*.js`                                                                      | Current Raw Size | Root Cause                                                                                                           | Fix                                                              |
| ---------------------------------------------------------------------------------------- | ---------------: | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `settings-search-entries-{core,data}.data.ts`                                            |     **27.53 kB** | Eagerly imported by `CommandPaletteDataService` (provided in `app.config.ts`)                                        | Dynamic `await import(...)` only when Command Palette opens      |
| `CommonModule` (`@angular/common`)                                                       |     **~8.94 kB** | Unused `CommonModule` in `SidebarComponent`, `BottomNavComponent`, `CatalogAdvancedFiltersModal`                     | Remove `CommonModule` imports                                    |
| 4 co-exported `EN_*` in ES i18n files                                                    |      **~6.0 kB** | `reading-speed`, `sessions-history`, `settings-metadata-cache`, `settings-shortcuts` export `EN_*` inside ES modules | Split into dedicated `*.en.i18n.ts` files                        |
| Route-only ES i18n in `main.js` (`settings`, `analytics`, `reader`, `explore`, `series`) |  **~110–120 kB** | `ES_TRANSLATIONS` eagerly imports every feature dictionary at boot                                                   | Route-scoped lazy i18n domain loader + `app.routes.ts` resolvers |

**Projected Savings:** Removing `~150–165 kB` from `main.js` would leave the full initial bundle at `~860–875 kB` if the other initial chunks stay the same. The production build must show whether the changes reach the `< 850 kB` target or further reductions are needed.

---

## Target Files & Line Pointers

- **Remove `CommonModule`:**
  - `src/app/core/components/sidebar/sidebar.ts` (`L9`, `L45`)
  - `src/app/core/components/bottom-nav/bottom-nav.ts` (`L9`, `L40`)
  - `src/app/features/books/components/modals/catalog-advanced-filters-modal/catalog-advanced-filters-modal.ts` (`L14`, `L77`)
- **Lazy `SETTINGS_SEARCH_ENTRIES` in Command Palette:**
  - `src/app/core/models/command-palette.model.ts` (`L1-L22`)
  - `src/app/features/books/services/command-palette-data.service.ts` (`L1-L71`)
  - `src/app/core/components/command-palette/command-palette.ts` (`L115-L185`)
- **Split 4 Co-Exported `EN_*` Files:**
  - `src/app/core/i18n/domains/reading-speed.i18n.ts` (`L69-L102`) → new `reading-speed.en.i18n.ts`
  - `src/app/core/i18n/domains/sessions-history.i18n.ts` (`L69-L101`) → new `sessions-history.en.i18n.ts`
  - `src/app/core/i18n/domains/settings/settings-metadata-cache.i18n.ts` (`L29-L42`) → new `settings-metadata-cache.en.i18n.ts`
  - `src/app/core/i18n/domains/settings/settings-shortcuts.i18n.ts` (`L1-L92`) → split `ES_SETTINGS_SHORTCUTS` + new `settings-shortcuts.en.i18n.ts`
  - Update `src/app/core/i18n/en.ts` and `src/app/core/i18n/domains/settings.en.i18n.ts` & `settings-shortcuts-panel.ts`
- **Route-Scoped Lazy i18n Architecture:**
  - `src/app/core/i18n/i18n.service.ts` (`L1-L93`)
  - `src/app/core/i18n/es.ts` (`L1-L24`) & `src/app/core/i18n/en.ts`
  - `src/app/core/i18n/domains/shell.i18n.ts` & `shell.en.i18n.ts` (hoist 4 tiny cross-feature strings!)
  - `src/app/app.routes.ts` (`L1-L66`)
  - Cross-feature callers of those 4 tiny strings:
    - `book-grid-card.html` (`L134`, `L211-L212`), `book-detailed-card.html` (`L96`, `L201-L202`), `book-compact-row.html` (`L95`, `L182-L183`), `book-detail-modal.html` (`L247-L250`), `currently-reading-hero.html` (`L210`, `L226`), `saga-detail-modal.html` (`L252`), `book-form-fields.html` (`L596`), `entity-share-modal.ts` (`L200`, `L512`), `author-detail-modal.ts` (`ensureDomain('explore')`).

---

## Implementation Plan

### 1. Remove Unused `CommonModule` Imports

- Delete `import { CommonModule } from '@angular/common';` and remove `CommonModule` from `@Component({ imports: [...] })` in `sidebar.ts`, `bottom-nav.ts`, and `catalog-advanced-filters-modal.ts`.
- Verify none of their templates use legacy `*ngIf`/`*ngFor`/`ngClass`/`ngStyle`/pipes (all already use Angular 22 control flow).

### 2. Lazy-Load `SETTINGS_SEARCH_ENTRIES` in `CommandPaletteDataService`

- Extend `CommandPaletteSource` in `command-palette.model.ts`:
  ```ts
  export interface CommandPaletteSource {
    getItems(): readonly CommandPaletteItem[];
    preload?(): Promise<void>;
  }
  ```
- In `CommandPaletteDataService`:
  - Remove static `import { SETTINGS_SEARCH_ENTRIES } from '../../settings/models/settings-navigation.model';`.
  - Keep a private `readonly settingsEntries = signal<readonly SettingsSearchEntry[]>([]);` and `private preloadPromise: Promise<void> | null = null;`.
  - Implement `async preload(): Promise<void>` using `import('../../settings/models/settings-navigation.model')` (idempotent, cached once loaded, populates `this.settingsEntries.set(SETTINGS_SEARCH_ENTRIES)`).
  - Read `this.settingsEntries()` reactively inside `getItems()` so `CommandPaletteComponent.allItems()` automatically updates the moment the chunk resolves (typically < 10 ms local cache).
- In `CommandPaletteComponent` constructor: call `for (const source of this.sources ?? []) { void source.preload?.(); }` (component itself is already `@defer`-loaded when the user opens Ctrl+K!).

### 3. Eliminate All 4 Co-Exported `EN_*` i18n Violations

- Extract `EN_READING_SPEED` → `src/app/core/i18n/domains/reading-speed.en.i18n.ts`.
- Extract `EN_SESSIONS_HISTORY` → `src/app/core/i18n/domains/sessions-history.en.i18n.ts`.
- Extract `EN_SETTINGS_METADATA_CACHE` → `src/app/core/i18n/domains/settings/settings-metadata-cache.en.i18n.ts`.
- Extract English copy out of `settings-shortcuts.i18n.ts` into `settings-shortcuts.en.i18n.ts` and route `settings-shortcuts-panel.ts` through the Settings i18n dictionary (or lazy import).
- Add a fast static unit test in `i18n.service.spec.ts` verifying no `*.i18n.ts` (non-`.en.`) file co-exports `EN_`.

### 4. Route-Scoped Lazy ES/EN i18n Domains (`I18nService.ensureDomain()`)

- **Core (eager in `main.js` — only ~45 kB):** `shell`, `dashboard`, `books` (core catalog/status/actions), `background-tasks`, `entity-share` (or lazy on share modal), plus 4 tiny hoisted keys (`books.readNowAction`, `books.readNowAria`, `books.openAuthorAria`, `books.volumeShort`).
- **Lazy Feature Domains (`type LazyI18nDomain = 'settings' | 'analytics' | 'reader' | 'explore' | 'series'`):**
  - Instead of breaking `i18n.t().settings...` across 150+ templates and 80+ existing unit specs, design a **zero-breaking-change signal overlay**:
    1. Keep `TranslationDictionary` typed identically, with `I18nService` holding `private readonly loadedDomains = signal<Partial<Record<SupportedLocale, Partial<TranslationDictionary>>>>({})`.
    2. Add `async ensureDomain(domain: LazyI18nDomain): Promise<void>` on `I18nService` that dynamically imports the requested domain for the active locale (`es` or `en`), caches it in `loadedDomains`, and automatically re-fetches all already-activated domains when `setLocale('en' | 'es')` switches languages!
    3. Add a tiny reusable route resolver helper `provideLazyI18nDomain(...domains: LazyI18nDomain[])` in `src/app/core/i18n/lazy-i18n.resolver.ts` and attach it via `resolve: { i18n: lazyI18nResolver('settings') }` on `/settings`, `/stats` (`'analytics'`), `/reader/:id` (`'reader'`), `/explore` (`'explore'`), and `/series` (`'series'`) in `app.routes.ts` — guaranteeing the dictionary is 100% loaded **before** the route component renders (zero FOUC!).
    4. For `@defer` modals invoked from other routes (e.g. `AuthorDetailModal` using `explore.authorModal`, `EntityShareModal` using `series.publicationStatus`), either hoist the 1–2 tiny keys or call `i18n.ensureDomain(...)` in the modal's constructor with an `@if (i18n.isDomainReady('explore'))` guard.
    5. **TestBed Compatibility (`src/test-setup.ts`):** Provide a synchronous test preloader helper (or preload all domains once in `src/test-setup.ts` via a global test hook on `I18nService`) so all 200+ existing Vitest component/service specs continue passing immediately without modifying every spec, while production builds strictly tree-shake all 5 lazy domains out of `main.js`!

---

## Verification

- Run `npx ng build --configuration production --stats-json` with visible output.
  - Record the raw `Initial total` from the build output and confirm it is strictly below `850 kB` with zero build warnings.
  - Use `dist/pawlum/browser-stats.json` to confirm `settings-search-entries-*`, `settings-*.i18n`, `analytics-*.i18n`, `reader.i18n`, `explore.i18n`, `series.i18n`, and `CommonModule` are **absent** from `main-*.js`.
- Unit tests:
  - `src/app/core/i18n/i18n.service.spec.ts` (lazy domain load, locale switch reloads active domains, idempotent concurrent `ensureDomain` calls).
  - `src/app/features/books/services/command-palette-data.service.spec.ts` (async `preload()` populates settings entries).
- Run `npm run verify:quiet`.
