# Task 29D.4: Smart Multilingual Genre Taxonomy Engine & Root → Subgenre Filtering (`/books`, `/stats`, `/explore`)

## Objective

Eliminate fragmented, duplicate, and multilingual genre clutter in large libraries by introducing a shared, 100% local, **non-destructive** Smart Genre Taxonomy engine (`@domain/books/utils/genre-taxonomy.utils.ts`) that unifies raw tags into ~19 canonical bilingual **Root Genres** while preserving granular **Subgenres** — integrated consistently across `/books` hierarchical filters, `/stats` genre analytics/drill-downs, and `/explore` taste profiles & pills.

---

## Target Files & Line Pointers

- **New Domain SSOT:** `src/app/domain/books/utils/genre-taxonomy.utils.ts` + `genre-taxonomy.utils.spec.ts`:
  - Define ~19 canonical Root Genres (`RootGenreId`) with bilingual `es` / `en` display labels and Open Library/Google Books provider query keys:
    `fantasy`, `science-fiction`, `mystery`, `thriller`, `horror`, `romance`, `history`, `historical-fiction`, `classics`, `contemporary-fiction`, `adventure`, `young-adult`, `biography`, `nonfiction`, `science-tech`, `philosophy-psychology`, `poetry`, `comics-manga`, `self-help` (plus lossless custom/fallback handling).
  - Implement a 3-tier deterministic resolver (`resolveGenreTaxonomy(rawTag, locale)`):
    1. **Multilingual exact alias table** (ES, EN, FR, DE, IT, PT + well-known subgenres: e.g., `sci-fi`, `space opera`, `cyberpunk`, `steampunk`, `distopia`, `dystopian`, `epic fantasy`, `urban fantasy`, `grimdark`, `romantasy`, `novela negra`, `policiaca`, `crime`, `cozy mystery`, `psychological thriller`, `true crime`, `memoir`, `manga`, `graphic novel`, `bande dessinee`, `divulgacion`, etc.).
    2. **Compound tag parser**: split Open Library / Google Books hierarchical paths (`/` , `--`, `&`, `|`, `:`) such as `"Fiction / Science Fiction / Space Opera"` or `"Fantasy -- Epic"` to resolve the primary Root Genre while extracting the specific subgenre label (`"Space Opera"`, `"Epic"`).
    3. **Keyword/stem rule matcher + lossless fallback**: detect common stems (`fantas*`, `scifi`, `ciencia ficc*`, `histor*`, `mister*`, `terror*`, `horr*`, `roman*`, `poes*`, `poet*`, `biograf*`, `psicolog*`, `filosof*`, `comic*`, `manga*`, `juvenil*`, `autoayuda*`); unknown custom user tags remain intact as standalone custom entries so nothing is ever lost.
  - Export helpers:
    - `resolveRootGenreId(rawTag): RootGenreId | null`
    - `resolveRootGenreLabel(rootId, locale): string`
    - `resolveGenreEntry(rawTag, locale): { rootId: RootGenreId | null; rootLabel: string; rawTag: string; normalizedRawKey: string }`
    - `buildRootGenreTree(books, locale): RootGenreGroup[]` (each group has `rootId`, `label`, `bookCount` [unique books], and sorted `subgenres: { tag: string; key: string; count: number }[]`).
    - `matchesGenreToken(bookGenres, selectedToken): boolean` supporting both Root Genre tokens (e.g. `root:science-fiction`) and exact raw subgenre tags seamlessly.
- **Books Catalog Filtering:**
  - `src/app/features/books/utils/catalog-filter.utils.ts` (L49–L62): Update `matchesGenres()` to support both `root:<id>` root-genre selections (matching any book whose raw tags resolve to that root genre) and raw subgenre/tag selections (preserving full backward compatibility with `?genre=` deep-links).
  - `src/app/features/books/services/catalog-filter.service.ts` (L149–L181): Add `readonly rootGenreGroups = computed(() => buildRootGenreTree(this.booksService.books(), this.i18n.locale()))` while keeping `genreFrequencyList` intact for raw mode and backwards compatibility.
  - `src/app/features/books/components/modals/catalog-advanced-filters-modal/catalog-advanced-filters-modal.ts` & `.html` (L135–L235):
    - Display **Root Genres first** with deduplicated unique book counts (`root:<id>`).
    - When one or more Root Genres are selected (and have multiple subgenres in the user's library), reveal a compact secondary **"Subgéneros"** refinement strip underneath so users can optionally narrow down (e.g., _Ciencia ficción_ → _Space Opera_, _Cyberpunk_).
    - Include a compact mode toggle (**"Agrupados"** / **"Todas las etiquetas"**) so power users can still inspect raw literal tags anytime.
- **Analytics (`/stats`):**
  - `src/app/features/analytics/utils/analytics-distributions.utils.ts` (L40–L100): Group books by localized canonical Root Genre (deduplicating per book so a book tagged `["Sci-Fi", "Space Opera"]` counts once under _Ciencia ficción_ / _Science Fiction_, and falling back to normalized custom label for unmapped tags).
  - `src/app/features/analytics/utils/analytics-drilldown.utils.ts` (L51–L58): Match drill-down `filter.kind === 'genre'` using the same `resolveGenreEntry` logic so clicking any bar in the `/stats` Genre Distribution chart opens the exact matching books.
- **Explore (`/explore`):**
  - `src/app/features/explore/utils/explore-genre-normalization.utils.ts`: Delegate canonical resolution & bilingual formatting to `@domain/books/utils/genre-taxonomy.utils.ts` (single source of truth; no duplicate alias tables).
  - `src/app/features/explore/utils/reader-taste-profile.utils.ts`: Aggregate `topGenres` by canonical Root Genre so Spanish + English + subgenre tags combine their taste weights accurately, and `reasonGenre` (`Porque te gusta {seed}`) displays clean localized Root Genre names.

---

## Acceptance Criteria

1. `Book.genre` stored in IndexedDB is **never mutated**; all unification is computed non-destructively at read/filter/analytics time.
2. Books tagged `"Sci-Fi"`, `"Science Fiction"`, `"Ciencia ficción"`, `"Space Opera"`, and `"Fiction / Science Fiction / Cyberpunk"` all unify under a single **Ciencia ficción** (`es`) / **Science Fiction** (`en`) root genre with accurate unique book counts.
3. Custom user tags that don't match any root genre are preserved without loss.
4. In `/books` Advanced Filters, Root Genres appear first; selecting a Root Genre filters all matching books and reveals its concrete subgenres present in the library; users can also switch to **"Todas las etiquetas"** (raw mode).
5. `/stats` Genre Distribution and its Drill-Down Modal display unified localized Root Genres with 100% count parity.
6. `/explore` taste profile, Trending genre pills, and `"Porque te gusta {seed}"` badges share the same `@domain/books` taxonomy engine.
7. Architecture boundary check: `core`/`shared` never import `domain`/`features`, and `domain` never imports `features` (ESLint `no-restricted-imports` passes cleanly).
