# Task 32.3 — `/series` Uniform Visual Showcase & Compact Gallery Overhaul

## Objective

Replace `/series`'s variable-scale 12-column Bento layout with a high-impact **uniform responsive grid** supporting both **Showcase** (default) and **Compact** view modes, elevating cover presentation with an atmospheric `--book-tint` header, fanned 3D-feel cover stack, physical shelf ledge (warm wood in `feline`, hairline in `editorial`/`minimal`), feline paw completion seals, and the new `<app-saga-segmented-progress>` bar.

---

## Target Files

- `src/app/features/series/pages/series-page/series-page.html`
- `src/app/features/series/pages/series-page/series-page.ts`
- `src/app/features/series/pages/series-page/series-page.spec.ts`
- `src/app/features/series/components/saga-bento-card/saga-bento-card.ts`
- `src/app/features/series/components/saga-bento-card/saga-bento-card.html`
- `src/app/features/series/components/saga-bento-card/saga-bento-card.spec.ts`
- `src/styles/themes/feline.theme.css` (shared shelf ledge / paw motif classes if needed)

---

## Implementation Requirements

1. **Uniform Responsive Grid in `series-page.html`:**
   - Wire `[viewMode]="seriesService.viewMode()"` and `(viewModeChange)="seriesService.setViewMode($event)"` on `<app-series-toolbar>`.
   - Replace the `md:grid-cols-12` Bento host spans with clean uniform `@container` grids:
     - `showcase`: `grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3 @[1500px]:grid-cols-4`
     - `compact`: `grid min-w-0 grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`
   - Pass `[viewMode]="seriesService.viewMode()"` into `<app-saga-bento-card>`.
   - Remove variable `md:col-span-6` / `md:col-span-12` host bindings from `SagaBentoCardComponent` so every card has uniform geometry in the grid.
   - Preserve progressive `IntersectionObserver` windowing (`visibleSagas()`, `hasMoreSagas()`) and `.catalog-card-contain` / `content-visibility: auto`.
2. **`SagaBentoCardComponent` — Showcase Mode (`viewMode() === 'showcase'`):**
   - **Atmospheric Cover Stage (Top Band):**
     - Ambient `--book-tint` gradient backdrop honoring `AppPreferencesService.adaptiveCoverTint()` (clean neutral surface wash when disabled).
     - `isolate` stacking context on the cover stage container so internal cover `z-index` layers and corner badges NEVER paint over `<app-reading-familiar>` (`z-30`) or `<app-top-header>` (`z-30`).
     - **Fanned Cover Stack:** render up to 4 owned book covers (cascading with subtle depth/rotation/shadow, clickable individually to open that book, with a crisp `+N` pill when `ownedCount > 4`). Under `@media (hover: hover)` and non-reduced-motion, gently fan the covers out on card hover using discrete `transition-transform` (never `transition-all`).
     - **Physical Shelf Ledge:** anchored cleanly beneath the covers:
       - `feline`: warm beveled wooden shelf ledge with subtle contact shadow (matching `DiscoveryShelfWidget` visual language).
       - `editorial` / `minimal`: crisp architectural hairline ledge with soft contact shadow.
     - Top-right status ribbon/pill (e.g. `Discontinued`, `Publication status`, or `Missing N` amber badge).
   - **Editorial Body:**
     - `font-editorial` saga title (2-line clamp), author label, and compact inline KPI pills (`volumes`, `read/total pages`, `avg rating ★` if rated, `reading time` if > 0).
   - **Footer:**
     - Completion summary (`X/Y vols · Z%`) + `<app-saga-segmented-progress [slots]="saga().timelineSlots" [progressPercent]="saga().progressPercent" [isFeline]="isFeline()" />`.
     - Full-width `min-h-[44px]` smart CTA:
       - Next book to read → primary accent button (`Continue · Vol. X` / `Start · Vol. X`).
       - Discontinued → subtle muted pill.
       - Completed / Up to date → emerald completion banner featuring a **feline paw micro-SVG** (`data-testid="saga-card-feline-paw"`) when `isFeline()`, or `CheckCircle2` in `editorial`/`minimal`.
3. **`SagaBentoCardComponent` — Compact Mode (`viewMode() === 'compact'`):**
   - Clean horizontal layout with an isolated 2-cover stacked thumbnail (`w-16 h-24`), title + author + volume/missing pills, `<app-saga-segmented-progress size="sm" />`, and a compact `min-h-[44px]` continue/status footer.
4. **Memory, Cover Retention & Reduced Motion:**
   - Keep `ResolveCoverPipe` and `bindBookCoverRetention` so `CoverBlobService` LRU ref-counting remains intact for all displayed covers.
   - Strictly honor `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)` for all hover lifts and cover fan transitions.
5. **Tests:**
   - Update `saga-bento-card.spec.ts` to verify both `showcase` and `compact` modes, fanned covers + `+N` overflow badge, `isolate` stacking context, feline wooden ledge + paw badge + yarn progress bar, and click events (`openSaga`, `openBook`, `continueBook`).
   - Update `series-page.spec.ts` to verify view mode toggling and uniform grid classes.

---

## Acceptance Criteria

- `/series` displays uniform cards in both `Showcase` and `Compact` modes with zero horizontal overflow across `320px–1440px`.
- Feline theme renders wooden shelf ledge, yarn-ball segmented progress, and paw completion seal; `editorial`/`minimal` render clean architectural styling.
- Cover badges stay strictly isolated below `<app-reading-familiar>` and `<app-top-header>`.
- All unit specs and `npm run verify:fast:quiet` pass.
