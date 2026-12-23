# Phase 30D: Compact Interactive Activity, Draggable Familiar, Cozy Discovery Shelf, History Links & Explore Saga Covers

- **Status:** Planned (Follows Phase 30C — shared `v3.5.0` release across Phase 30A/30B/30C/30D)
- **Version Lock:** `3.5.0` (do NOT bump `package.json` / `package-lock.json` beyond `3.5.0`)
- **Branch:** `feat/phase-30d-activity-familiar-shelf-and-sagas` (from `develop` after Phase 30C is integrated)
- **Goal:** Refine Dashboard and `/stats` activity visuals (compact clickable 30-day grid, smaller day-detail modal, feline paw cells on the 365-day heatmap), make the Reading Familiar freely draggable with legible active-book display, upgrade the Discovery Shelf into a smooth scrollbar-free single-row shelf with warm ambiance, enable direct book navigation from full session history, and add first-book cover fallbacks for `/explore` recommended sagas.

---

## Locked Design Decisions

1. **Version Policy:** Remains strictly at **`3.5.0`** (final release for the Phase 30A–30D polish cycle).
2. **Compact 30-Day Activity & Shared Compact Day-Detail Modal:**
   - Bound `MonthlyActivityWidgetComponent` day cells to compact dimensions (e.g., `h-6 w-6` / `h-7 w-7` inside a constrained `max-w-[264px]` centered calendar grid) so cells never balloon into oversized squares on wide screens.
   - Clicking any day cell on the Dashboard opens a **compact** day-detail modal (`max-w-md`, tighter padding) showing that day's logged sessions, books read, and page totals — and apply the same compact sizing when clicking a day cell in `/stats` `ActivityHeatmapWidgetComponent`.
3. **Feline Paw Cells in `/stats` 365-Day Heatmap:**
   - When `themeService.themePack() === 'feline'`, render lightweight `<symbol>` micro-SVG cat paws (and paw legend) in `ActivityHeatmapWidgetComponent` matching Dashboard's `MonthlyActivityWidgetComponent`, keeping full keyboard/hover/click interactivity and `reducedMotion` compliance.
4. **Draggable Reading Familiar + Readable Active Book Title:**
   - Support smooth Pointer Events dragging on `<app-reading-familiar>` with `>= 6px` drag-vs-click threshold, clamped strictly inside viewport margins (accounting for safe-area insets and window resizes), persisted in `localStorage` / `AppPreferencesService` (reset on `factoryResetAllData()` + optional double-click/reset-position affordance).
   - Expand the Familiar card width (`max-w-[300px]` / `sm:max-w-[320px]`) and use `line-clamp-2` (or dedicated book title line) instead of harsh single-line `truncate` so the active book title reads cleanly without awkward `...` cutoff.
5. **Discovery Shelf — Single-Row Scaling, Scrollbar-Free Cues & Cozy Library Ambiance (Confirmed via Reference Visual):**
   - Keep all **5 books on a single horizontal row** across every viewport width (never wrapping to a second row): scale card widths smoothly via responsive `clamp()` / container widths, hide the native scrollbar (`.no-scrollbar`), and signal horizontal overflow via subtle edge fade gradients + unobtrusive desktop scroll chevron buttons (preserving smooth touch swipe on mobile).
   - **Cozy Library Ambiance (`feline` theme, pure CSS + lightweight inline SVGs ~5–8 KB, zero raster assets, 100% offline & CSP-safe):**
     - **Beveled wooden shelf plank:** Thick wooden shelf with sunlit top edge, warm grain front face, recessed under-shelf shadow, and grounded contact shadows beneath every book cover; driven by CSS custom properties so it adapts cleanly across Light (honey oak), Dark (warm walnut), and AMOLED (subtle dark walnut hairline).
     - **Horizontal cover + compact metadata slot:** Each book sits directly on the wood plank with cover on the left and category/reason pill, title, author, page count, and `+ Guardar` CTA aligned to the base of the shelf.
     - **Atmospheric SVG vignettes (`aria-hidden="true"`, `pointer-events-none`, desktop/tablet `sm:`+):** Top-right mini floating shelf holding a ceramic mug, pastel mini-books, and a trailing vine cascading along the right edge; subtle recessed lower shelf shadow cavity with soft book-spine silhouettes and corner botanicals beneath the main plank; plus 1–2 unobtrusive cozy ledge props (e.g., tiny sleeping ginger cat / small stacked book) on the plank without crowding mobile touch targets (`320px–412px`).
     - **Theme-pack parity:** `editorial` renders a refined architectural gallery ledge and `minimal` renders a crisp hairline ledge; all decorative motion honors `reducedMotion`.
6. **Direct Book Navigation from Full Session History:**
   - Clicking a session row's cover/title in `ReadingSessionsHistoryModalComponent` navigates/opens that book's detail modal (matching Dashboard `RecentActivityFeedComponent`), wired cleanly in both Dashboard (`/`) and `/stats`.
7. **`/explore` Recommended Saga First-Book Cover Fallback:**
   - When a recommended/author saga has no `coverUrls` or hydrated volume covers, resolve a cover from: (1) any matching book already in the user's local library (zero network), or (2) a concurrency-2, `offlineMode`-gated, `AbortSignal`-aware cover lookup for the saga's first book (cached in `metadataCache`), so `ExploreSagaCard` renders the first book's cover instead of an empty monogram.

---

## Target Files & Line Pointers

- **Compact Monthly Activity & Day-Detail Modal:**
  - `src/app/features/dashboard/components/monthly-activity-widget/monthly-activity-widget.html` (L78–L148 grid sizing + clickable day buttons)
  - `src/app/features/dashboard/components/monthly-activity-widget/monthly-activity-widget.ts` (`daySelected` output)
  - `src/app/features/dashboard/pages/dashboard-page/dashboard-page.{ts,html}` (day-detail modal wiring)
  - `src/app/features/analytics/components/modals/analytics-drilldown-modal/analytics-drilldown-modal.html` (L11–L92 compact `max-w-md` sizing for `date` mode)
- **Stats 365-Day Paw Heatmap:**
  - `src/app/features/analytics/components/widgets/activity-heatmap-widget/activity-heatmap-widget.{ts,html}` (L65–L97 cell rendering, L167–L177 legend)
- **Draggable Familiar & Book Title:**
  - `src/app/shared/components/reading-familiar/reading-familiar.{ts,html,css}` (L71–L203 desktop card, L207–L288 mobile chip/popover, drag controller & viewport clamp)
  - `src/app/core/services/data-portability.service.ts` / `factoryResetAllData` (clear persisted familiar coordinates)
- **Discovery Shelf:**
  - `src/app/features/dashboard/components/discovery-shelf-widget/discovery-shelf-widget.{ts,html,css}` (L36–L268 single-row flex + `.no-scrollbar` + edge fade/chevrons + warm shelf ambiance)
- **Full Session History Clickable Rows:**
  - `src/app/shared/components/reading-sessions-history-modal/reading-sessions-history-modal.{ts,html}` (L199–L258 clickable book target + `bookSelected` output)
  - `src/app/features/dashboard/pages/dashboard-page/dashboard-page.{ts,html}` & `src/app/features/analytics/pages/stats-page/stats-page.{ts,html}` (handle `bookSelected`)
- **Explore Recommended Saga Cover Fallback:**
  - `src/app/features/explore/services/explore-saga.service.ts` (L240–L360 `loadRecommendedSagas` / `loadAuthorSagas` cover backfill)
  - `src/app/features/explore/utils/explore-saga-providers.utils.ts` (first-book cover helper)
  - `src/app/features/explore/components/explore-saga-card/explore-saga-card.ts` (verify `visibleCovers` priority)

---

## Atomic Tasks

- [ ] **[Task 30D.1 — Compact Dashboard 30-Day Activity Grid, Clickable Day-Detail Modal & Compact Drilldown Modal](./task-30d.1-compact-monthly-activity-and-day-detail-modal.md)**
  - Shrink `MonthlyActivityWidgetComponent` cells to a crisp compact calendar (`max-w-[264px]`, compact cell size) so days look balanced on all viewports.
  - Convert in-window day cells into accessible `<button type="button">` controls emitting `daySelected(dateIso)` to `DashboardPageComponent`, opening a compact day-detail modal displaying that day's sessions, books, and page totals (plus direct book click).
  - Compact `AnalyticsDrilldownModalComponent` when inspecting a specific day (`filter().kind === 'date'`) to `max-w-md` with tighter header/body padding.
  - Add Vitest unit/component specs for clickable day cells, empty-day vs. active-day modal display, and compact drilldown layout.

- [ ] **[Task 30D.2 — Feline Paw Cells in `/stats` 365-Day Activity Heatmap](./task-30d.2-stats-heatmap-feline-paw-cells.md)**
  - Inject `ThemeService` into `ActivityHeatmapWidgetComponent` and render lightweight `<symbol>` cat-paw SVG cells (and paw legend items) when `themePack() === 'feline'`, falling back to crisp squares in `editorial`/`minimal`.
  - Ensure all 5 intensity levels (`0..4`), `data-level`, keyboard focus rings, hover/click day selection, and `reducedMotion` remain 100% functional.
  - Add Vitest component tests covering `feline` paw rendering vs. `editorial`/`minimal` square rendering.

- [ ] **[Task 30D.3 — Draggable Viewport-Clamped Reading Familiar & Legible Active Book Display](./task-30d.3-draggable-familiar-and-readable-active-book.md)**
  - Implement smooth Pointer Events dragging on `<app-reading-familiar>` with `>= 6px` drag threshold (preserving click-to-act and collapse/expand), strict viewport margin clamping on move and window resize, and persistence in `localStorage` (cleared on `factoryResetAllData()`).
  - Widen the expanded desktop card (`max-w-[300px]` / `sm:max-w-[320px]`) and switch the active book title / status text from single-line `truncate` to clean wrapping (`line-clamp-2` with dedicated book title emphasis) so titles are clearly readable without harsh ellipsis cutoff.
  - Add unit tests for clamping math, drag-vs-click separation, persistence, and readable book title rendering.

- [ ] **[Task 30D.4 — Discovery Shelf Single-Row Scaling, Scrollbar-Free Visual Cues & Cozy Wooden Bookshelf Ambiance](./task-30d.4-discovery-shelf-single-row-and-cozy-ambiance.md)**
  - Refactor `DiscoveryShelfWidgetComponent` from a wrapping `md:grid-cols-4 lg:grid-cols-5` into a single-row flex track that smoothly scales card widths while keeping all 5 books on 1 horizontal line at every viewport width (zero second-line wrapping).
  - Apply `.no-scrollbar` to hide the native scrollbar and add reactive edge-fade gradients + subtle left/right chevron buttons on desktop/tablet when horizontal overflow exists (keeping native mobile swipe untouched and honoring `reducedMotion`).
  - Upgrade the `feline` shelf into a cozy illustrated-style wooden library showcase using pure CSS + lightweight inline SVGs (`~5–8 KB`, zero raster images, full Light/Dark/AMOLED token support): beveled wooden plank with grounded under-book contact shadows, horizontal cover+metadata book cards resting on the ledge, top-right mini floating shelf vignette (mug + pastel books + trailing plant), subtle recessed lower-shelf book-spine & botanical cavity beneath the plank, and 1–2 unobtrusive desktop ledge props (sleeping cat / mini book) kept out of mobile (`320px–412px`) touch zones.
  - Add unit/component tests for overflow detection, single-row layout, theme-pack shelf variants, and `offlineMode` TBR fallback.

- [ ] **[Task 30D.5 — Full Session History Book Links, `/explore` Recommended Saga First-Book Covers & Phase 30D Final `v3.5.0` Release Verification](./task-30d.5-history-book-links-saga-covers-and-v350-release-sync.md)**
  - Make each row's cover + book title in `ReadingSessionsHistoryModalComponent` an accessible clickable button emitting `bookSelected(bookId)`, wired in both Dashboard (`/`) and `/stats` to open the book detail modal (or `/books?bookId=`).
  - Add lightweight, `offlineMode`-gated, concurrency-2 first-book cover fallback resolution in `ExploreSagaService` (checking local library matches first, then Open Library / Google Books first-volume thumbnail with `metadataCache` caching) so recommended/author sagas display Volume 1's cover instead of an empty monogram.
  - Add Vitest unit tests + Playwright E2E regression suite covering all Phase 30D flows across `320px`, `375px`, `412px`, and `1280px`.
  - Run `npm run verify:quiet` + `npm run test:e2e`, verify version remains **`3.5.0`**, and complete Tier-2 Doc Sync (`TASKS.md`, `ROADMAP.md`, `DESIGN_SYSTEM.md`, `CONTEXT.md`, `README.md`, `README.es.md`).
