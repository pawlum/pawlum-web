# Phase 32: Saga Visual Showcase, Detail Modal Overhaul & Mobile Dock Navigation

- **Status:** Completed (`v3.6.0`)
- **Version Target:** `3.6.0` (bumped in `package.json` + `package-lock.json` via `npm version minor --no-git-tag-version`)
- **Branch:** `feat/phase-32-saga-visual-showcase-overhaul` (from `develop`)
- **Target Scope:** 100% Open-Source Local-First Web (`AGPL-3.0`)
- **Primary Goal:** Elevate how sagas and series are presented and navigated across Pawlum: add a dedicated Sagas icon to the mobile dock (removing the redundant mobile header switcher), replace `/series` variable-scale Bento cards with a high-impact uniform visual showcase grid (+ persisted `Showcase | Compact` density switcher), introduce a segmented per-volume progress bar with Feline yarn-ball styling, and completely redesign `SagaDetailModal` into a spacious `max-w-5xl` editorial showcase with large book covers and a clean toggleable Organize mode.

---

## Locked Design Decisions (Post-`/grill-me`)

1. **Dedicated Mobile Dock Icon & Switcher Cleanup:**
   - Add `/series` (`LucideLayers`, matching desktop `SidebarComponent`) directly into `BottomNavComponent` right next to `/books` (`Home · Books · Series · Stats · Explore · BrandMenu` = 6 items).
   - Keep `>= 44×44px` touch targets and `0px` horizontal overflow down to `320px`; lift flanked Undo/Redo buttons cleanly above/below the dock at `< 400px` when `showUndoRedo()` is active.
   - Remove the duplicate `/series` item from the mobile overflow popover menu and remove the now-redundant mobile `md:hidden` `Books | Sagas` segmented `<nav>` from `/books` (`books-page.html`) and `/series` (`series-page.html`).
2. **Uniform `/series` Grid + Persisted View Mode (`Showcase | Compact`):**
   - Replace the variable-scale 12-column Bento grid with a uniform responsive card grid (`Showcase` default + `Compact` mode) persisted via `StorageAdapterService` (`bookstack_saga_view_mode`, cleared in `factoryResetAllData()`).
   - **Showcase cards** feature an atmospheric `--book-tint` header wash (respecting `adaptiveCoverTint`), a fanned 3D-feel cover stack (up to 4 covers + `+N` badge, `isolate` stacking context), a physical shelf ledge beneath the covers, segmented progress bar, compact KPI strip, and smart Continue CTA.
   - **Compact cards** offer a denser horizontal layout for large saga libraries while keeping the segmented progress bar and quick continue action.
3. **Segmented Per-Volume Progress Bar + Cohesive Feline (`feline`) Motifs:**
   - Build `<app-saga-segmented-progress>` rendering one proportional segment per volume slot (colored by reading status, partial fill for `reading`, dashed amber for `missing`).
   - Strictly when `ThemeService.themePack() === 'feline'` (and fully honoring `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)`):
     - **Yarn-Ball Segmented Progress:** completed/active segments render with `feline-yarn-thread` and the rolling yarn-ball SVG sits at the saga's progress point.
     - **Warm Wooden Shelf Ledge:** beveled wooden shelf beneath the fanned covers in `/series` Showcase cards and `SagaDetailModal` hero (vs. architectural hairline in `editorial`/`minimal`).
     - **Feline Paw Completion Seals:** micro-paw SVG icon on `"Up to date / Completed"` saga badges and completed volume badges inside `SagaDetailModal`.
     - **Subtle Hero Ears:** border-matched `feline-hero-ears` top-edge accent on the `SagaDetailModal` hero (matching `CurrentlyReadingHero`).
4. **`SagaDetailModal` Editorial Overhaul (`max-w-5xl`):**
   - Widen from `max-w-3xl` to `max-w-5xl` (matching `BookDetailModal`).
   - **Atmospheric Hero:** `--book-tint` ambient wash, fanned cover stack on shelf ledge, `font-editorial` title, clickable authors, publication/discontinued badges, primary **"Continue reading · Vol. X"** CTA right in the hero, and clean header utilities (Share, Lookup, Edit Metadata, Close).
   - **Large-Cover Volume Cards (`grid-cols-1 md:grid-cols-2`):** increase volume covers from `40×56px` to `aspect-[2/3]` (`80×120px` mobile / `96×144px` desktop), make the whole card clickable to open `BookDetailModal` (removing the repetitive `"View details"` button), display `Vol. X` corner pill, 2-line title, status, rating, eBook pill, and per-book mini progress bar.
   - **Integrated Ghost Missing-Volume Cards:** missing volumes render as matching `aspect-[2/3]` dashed cover cards inside the same grid (`+ Vol. X`) for 1-click creation.
   - **Toggleable "Organize" Mode:** hide the inline `Vol. #` number input and `Unlink` button by default so the modal stays a clean reading showcase; clicking **"Organize"** in the volumes header reveals volume number editing and unlinking controls.
   - **Polished Secondary Panels:** add mini cover thumbnails to "Link existing standalone books" candidates and keep Discontinue/Resume cleanly tucked at the bottom.

---

## Atomic Tasks

- [x] **[Task 32.1 — Mobile Dock Dedicated Saga Icon & Header Switcher Cleanup](./task-32.1-mobile-dock-saga-icon-and-switcher-cleanup.md)**
- [x] **[Task 32.2 — Segmented Saga Progress Bar (Editorial + Feline Yarn Mode) & View Mode Persistence](./task-32.2-segmented-saga-progress-and-view-mode.md)**
- [x] **[Task 32.3 — `/series` Uniform Visual Showcase & Compact Gallery Overhaul](./task-32.3-series-uniform-showcase-and-compact-gallery.md)**
- [x] **[Task 32.4 — `SagaDetailModal` Editorial Redesign, Large Volume Cards & Organize Mode](./task-32.4-saga-detail-modal-editorial-redesign.md)**
- [x] **[Task 32.5 — Multi-Viewport Playwright E2E Suite, `v3.6.0` Version Bump & Tier-2 Doc Sync](./task-32.5-e2e-verification-and-v360-release-sync.md)**
