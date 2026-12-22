# Phase 29D: Wide Desktop Layout, Explore Authors Polish, Proactive Avatars & Smart Genre Taxonomy

- **Status:** Completed (`v3.4.2`)
- **Target Version:** `v3.4.2`
- **Scope:** Unlock wide desktop screen utilization across Pawlum (unifying `/explore` container width, adding ultrawide `@container` column breakpoints across `/`, `/books`, `/explore`, `/series`, and `/stats`, plus a persisted **Content Width** setting in `/settings` [`standard` / `wide` / `fluid`]); eliminate horizontal scrollbars on desktop `/explore` **"Your Authors"** with an expandable grid/wrap layout showing per-author library book counts; add a lightweight, offline-gated, concurrency-capped proactive author portrait prefetcher with initials monogram fallback; shorten the **"For You"** author recommendation badge on `ExploreBookCard`; and promote a shared, non-destructive multilingual **Smart Genre Taxonomy** engine (`@domain/books/utils/genre-taxonomy.utils.ts`) powering hierarchical **Root Genre → Subgenre** filtering in `/books`, deduplicated genre charts in `/stats`, and unified taste/genre pills in `/explore`.

---

## 1. Locked Decisions (Confirmed with User)

1. **Wide Desktop Layout & Content Width Preference:**
   - Unify `/explore` (`explore-page.html`, currently `max-w-6xl`) with `/`, `/books`, `/series`, and `/stats` via a shared CSS custom property `--page-max-width`.
   - Add `contentWidth: 'standard' | 'wide' | 'fluid'` (default `'standard'` = `1720px`, `'wide'` = `2048px`, `'fluid'` = `100%`) to `AppPreferencesService`, persisted via Zod v4, anti-FOUC initialized in `public/theme-init.js`, exposed in `/settings?tab=general`, and indexed in `SETTINGS_SEARCH_ENTRIES`.
   - Add ultrawide `@container` column breakpoints on `/explore`, `/books`, `/dashboard`, and `/series` so wide monitors display richer layouts without stretched cards or excessive side margins.
2. **Explore Authors Section & "For You" Card Badge:**
   - Replace the visible desktop horizontal scrollbar on **"Your Authors"** (`ExploreSearchBar`) with a clean desktop wrapping layout + **"View all" / "Show less"** toggle (matching _For You_ and _New Releases_), while keeping `.no-scrollbar` + `snap-x` horizontal scrolling on mobile (`< md`).
   - Show each author's **library book count** (e.g., `3`) subtly inside the author chip — never a reading status label.
   - Apply `.no-scrollbar md:flex-wrap` to the _Trending_ genre pills row in `/explore`.
   - On `ExploreBookCard` inside **"For You"**, shorten `reasonAuthor` from `"Por leer a {seed}"` to **`"Por leer"`** (`en`: `"From your reads"`) so the author's name is not duplicated above the clickable author footer.
3. **Proactive Author Avatar Preloading:**
   - Add a lightweight background `prefetchAuthorPhotos()` method in `AuthorProfileService` that queries Wikipedia REST `page/summary` (`es` → `en` fallback, Open Library fallback only if needed) without fetching full bibliographies.
   - Strictly gated on `!appPreferences.offlineMode()` and online network status; runs after idle with concurrency `2`, `AbortController` cleanup on route destroy, 14-day IndexedDB `metadataCache` hits, and 7-day negative cache for misses.
   - Display circular initials monograms while loading or when unavailable to guarantee zero CLS.
4. **Smart Genre Unification & Root-Genre Hierarchy (All 3 Views):**
   - Build a deterministic, 100% local, **non-destructive** taxonomy engine in `@domain/books/utils/genre-taxonomy.utils.ts` (~19 bilingual `es`/`en` Root Genres, multilingual alias dictionary, compound separator parser for `/`, `--`, `&`, `:`, and lossless fallback for custom tags).
   - `Book.genre` in IndexedDB is never overwritten; raw subgenres remain intact.
   - Integrate across `/books` (Root Genres first with unique book counts + contextual Subgenre drill-down row + optional raw tags toggle), `/stats` (deduplicated Root Genre distribution + matching drill-down), and `/explore` (unified taste profile, genre pills, and localized `reasonGenre` badges).

---

## 2. Atomic Tasks

- [x] **[Task 29D.1: Wide Desktop Layout, Ultrawide `@container` Breakpoints & Content Width Preference](task-29d.1-wide-desktop-layout-and-content-width-setting.md)**
- [x] **[Task 29D.2: Explore Expandable Desktop Authors (with Book Counts), Scrollbar Cleanup & Short "For You" Badge](task-29d.2-explore-authors-expandable-grid-and-for-you-badge.md)**
- [x] **[Task 29D.3: Lightweight Proactive Author Avatar Prefetcher, Negative Cache & Initials Monograms](task-29d.3-proactive-author-avatar-prefetch-and-monograms.md)**
- [x] **[Task 29D.4: Smart Multilingual Genre Taxonomy Engine & Root → Subgenre Filtering (`/books`, `/stats`, `/explore`)](task-29d.4-smart-genre-taxonomy-engine-and-hierarchical-filtering.md)**
- [x] **[Task 29D.5: Bilingual i18n Parity, Unit/Component Regressions, Multi-Viewport Playwright E2E & `v3.4.2` Tier-2 Sync](task-29d.5-i18n-regressions-e2e-and-v3-4-2-sync.md)**

---

## 3. Verification Gate

- Iterate per task with `npm run test:file -- <spec-path>`.
- Pre-commit gate: `npm run verify:quiet`.
- Multi-viewport Playwright E2E (`320px`, `375px`, `1280px`, `1920px`): `npm run test:e2e`.
