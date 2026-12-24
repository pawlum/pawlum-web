# Phase 30F: Mobile UX Polish, Stats Presets, Instant Explore Add & Scroll-Lock Hardening

- **Status:** Completed (`v3.5.1` patch release)
- **Version Target:** `3.5.1` (bump `package.json` + `package-lock.json` via `npm version patch --no-git-tag-version` in Task 30F.5)
- **Branch:** `feat/phase-30f-mobile-ux-polish-presets-and-instant-explore` (from `develop`)
- **Goal:** Deliver 11 high-impact mobile and cross-device UX polish improvements gathered from real mobile usage: concentric mobile dock active/hover shapes, full-width mobile header search bar, animated Reading Familiar card on mobile, styled `<app-ui-select>` language picker in `/explore`, hardened global mobile scroll-lock, instant optimistic "Add to library" with silent background cover/metadata hydration, localized daily activity dates across `/` and `/stats`, symmetric `/stats` edit toolbar without duplicate "Done" buttons, 2 new curated `/stats` layout presets, fixed Dashboard Discovery Shelf edge fade gradients, and unified Goodreads Import/Export inside one card.

---

## Locked Design Decisions

1. **Phase Numbering & Release Scope:**
   - Named **Phase 30F** (continuing directly after `Phase 30E` in `docs/tasks/phase-30/`).
   - Grouped into **1 cohesive patch phase (`v3.5.1`)** split into 5 atomic, independently verifiable tasks.
2. **Concentric Mobile Dock Active/Hover Geometry (`BottomNav`):**
   - Replace hardcoded `rounded-xl` on mobile dock items (`<a>` / `<button>`) inside `.dock-shell` with concentric edge-aware radii derived from `var(--radius-dock)` (e.g., `max(0.5rem, calc(var(--radius-dock) - 4px))` on outer left/right corners of `:first-child` and `:last-child`, and smooth pill/concentric radii on inner items).
   - Automatically matches all 3 theme packs (`feline` full pill, `editorial` rounded bar, `minimal` crisp rectangle) while preserving `>= 44x44px` hit targets and zero overflow down to `320px`.
3. **Expanded Mobile Top Header Search Bar (`TopHeader`):**
   - Replace the isolated mobile magnifying-glass icon button with a responsive `flex-1 min-w-0` interactive search bar trigger seated between the brand logo and the `[Streak Pill + Add Book]` cluster so mobile displays the same helpful placeholder text as desktop (`truncate` + `min-h-11`).
   - Keep `Ctrl K` `<kbd>` badge desktop-only (`lg:inline-block`) and verify zero horizontal overflow at `320px`, `375px`, and `412px` (Pixel 10).
4. **Animated Reading Familiar Card Parity on Mobile (`ReadingFamiliar`):**
   - Keep the mobile familiar collapsed by default as a `44x44px` floating chip (so it never obscures ~20% of mobile content unprompted), adding subtle mood animations to the chip (`z` sleep float, gentle ear twitch, breathing) honoring `reducedMotion`.
   - When expanded on mobile, render the **full desktop-grade card** including the complete animated cat SVG (breathing body, ear twitch, celebrating yarn ball, sleeping `z`), `moodLabel()`, `statusMessage()`, and `activeBookTitle()`.
5. **`/explore` Language Selector (`<app-ui-select>`):**
   - Replace the 4-button language scope segmented grid in `ExplorePage` with our theme-aware `<app-ui-select>` so language selection is visually distinct from the 4 search-type tabs (`All / Books / Authors / Sagas`) in `ExploreSearchBar`.
   - Maintain full-width symmetry on mobile (`320px–412px`) alongside Refresh and Settings controls.
6. **Hardened Global Mobile Modal Scroll-Lock (`UiStateService`):**
   - Upgrade `UiStateService.acquireScrollLock()` / `releaseScrollLock()` to lock both `document.documentElement` (`<html>`) and `document.body` (`overflow-hidden` + `overscroll-none`) so touch/wheel background scroll and overscroll chaining are blocked on mobile Chrome/Safari for **every** modal.
   - Add `overscroll-contain` to scrollable modal bodies (starting with `ExploreBookPreviewModal` and `ExploreSagaPreviewModal`) and ensure `ExploreAuthorPanel` also participates in scroll-lock when presented as a modal/sheet.
7. **Instant Optimistic "Add to Library" from `/explore` & Discovery Shelf:**
   - Stop blocking `ExploreBookPreviewModal.onQuickAdd()` and `DiscoveryShelfWidget.saveRecommendation()` on `imageOptimizer.optimizeRemoteUrl()` or remote metadata calls.
   - Immediately persist the `Book` locally via `BooksService.add(newBook)` (UI updates and Undo toast appear in `< 50ms`), then fire a root-scoped background enrichment task (`ExploreBackgroundEnrichmentService`) that—when `!offlineMode()`—downloads/optimizes the cover and fills any still-missing `synopsis`/`totalPages`/`publisher`/`isbn` silently without creating extra Undo entries or overwriting user edits.
8. **Localized Daily Activity Dates (`/` & `/stats`):**
   - Fix `AnalyticsDrilldownModalComponent` (`case 'date'`) which currently renders raw ISO `YYYY-MM-DD` instead of a localized date via `I18nService.intlLocale()`.
   - Normalize month axis labels in `ActivityHeatmapWidgetComponent` to use capitalized `formatShortMonth` (matching `date-formatter.ts`) and ensure consistent localized date formatting across `ActivityHeatmapWidget`, `MonthlyActivityWidget`, `DayActivityModal`, and `AnalyticsDrilldownModal`.
9. **Symmetric `/stats` Edit Toolbar & 2 New Layout Presets:**
   - Remove the duplicate `"Done"` / `"Listo"` button from `analytics-layout-toolbar` in `AnalyticsHeaderComponent` (keeping the single primary `"Done"` toggle in the header), and lay out the toolbar's remaining controls (`Presets` + `Reset`) in a symmetric full-width `grid-cols-2` strip on mobile (`sm:flex` on desktop).
   - Add 2 new distinct built-in presets in `analytics-layout.model.ts` + Zod schema + `es`/`en` i18n (total 5 built-in presets):
     - **`habits-focus`** (_Hábitos y ritmo_ / _Habits & Pace_, 7 widgets): `kpi-grid`, `activity-heatmap`, `reading-velocity`, `goal-projection`, `reading-habits`, `personal-records`, `length-longevity`.
     - **`collector`** (_Colección y sagas_ / _Collection & Sagas_, 8 widgets): `kpi-grid`, `library-composition`, `ownership-spending`, `saga-analytics`, `backlog-publishers`, `genre-distribution`, `top-authors`, `top-rated-books`.
10. **Discovery Shelf Edge Fade Gradient Alignment (`DiscoveryShelfWidget`):**
    - Wrap only `#shelfTrack`, `.shelf-fade-left/right`, and desktop chevrons inside their own `relative` track container **above** the wooden shelf ledge (`-mx-3 sm:-mx-4`), so edge fades cleanly mask the scrolling books without cutting awkwardly across the stationary wooden tabletop.
11. **Unified Goodreads Import & Export Card (`ExternalMigrationPanel`):**
    - Move the Goodreads CSV Export action directly inside the Goodreads card in `ExternalMigrationPanelComponent` alongside Goodreads Import (symmetric action stack at the bottom of the card), and remove the separate bottom Goodreads export strip while noting Goodreads-compatible CSV interoperability in the card copy.

---

## Atomic Tasks

- [x] **[Task 30F.1 — Mobile Shell Polish: Concentric Dock, Full-Width Header Search & Animated Mobile Familiar](./task-30f.1-mobile-shell-dock-header-and-familiar.md)**
- [x] **[Task 30F.2 — Explore `<app-ui-select>` Language Picker, Global Mobile Scroll-Lock & Instant Background Add](./task-30f.2-explore-select-scroll-lock-and-instant-add.md)**
- [x] **[Task 30F.3 — Localized Daily Activity Dates, Symmetric `/stats` Edit Toolbar & 2 New Presets](./task-30f.3-localized-activity-dates-stats-toolbar-and-presets.md)**
- [x] **[Task 30F.4 — Discovery Shelf Edge Gradient Fix & Unified Goodreads Import/Export Card](./task-30f.4-discovery-shelf-gradients-and-goodreads-card.md)**
- [x] **[Task 30F.5 — Multi-Viewport Playwright E2E, `v3.5.1` Version Bump & Tier-2 Doc Sync](./task-30f.5-e2e-verification-and-v351-release-sync.md)**
