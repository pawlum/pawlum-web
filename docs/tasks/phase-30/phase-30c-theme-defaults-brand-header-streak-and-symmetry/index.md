# Phase 30C: Theme Defaults, Brand Lock, Shell & Header Streak Modal, and Cross-Page Symmetry

- **Status:** Planned (Next Up — shared `v3.5.0` release across Phase 30A/30B/30C/30D)
- **Version Lock:** `3.5.0` (do NOT bump `package.json` / `package-lock.json` beyond `3.5.0`)
- **Branch:** `feat/phase-30c-defaults-shell-streak-and-symmetry` (from `develop` after Phase 30B is integrated)
- **Goal:** Establish `feline` as Pawlum's default visual identity with a consistent full-color brand emblem and universal Reading Familiar availability, deduplicate desktop shell controls, upgrade the TopHeader streak pill into a progressive flame modal (freeing Dashboard Bento space), and enforce full-width UI symmetry across `320px`, `375px`, `412px` (Pixel 10), `750px`, and `1280px`.

---

## Locked Design Decisions

1. **Version Policy:** All Phase 30 sub-phases (`30A`, `30B`, `30C`, `30D`) ship together under **`v3.5.0`**.
2. **`feline` Global Default & Universal Familiar:**
   - `DEFAULT_THEME_PACK` changes from `'editorial'` to `'feline'` across `theme-pack.model.ts`, `public/theme-init.js`, `AppPreferencesService`, Zod defaults, and `ThemeService.reset()`.
   - The Orange Cat Reading Familiar is visible across **all** theme packs by default (`readingFamiliarMode: 'auto'` shows in `feline`, `editorial`, and `minimal`), while preserving `/settings` `'hidden'` control and `/reader/:id` auto-hide.
3. **Permanent Full-Color Brand Emblem:** `<app-brand-logo>` always renders the full-color Cat-Reading-Book SVG across every theme pack (`editorial`, `minimal`, `feline`); `minimal` no longer switches it to monochrome.
4. **Desktop Shell Deduplication & Top-Dock Alignment:**
   - Hide the desktop `SidebarComponent` `+ Add Book` button when `<app-top-header>` is actively rendered on desktop (keep it visible on routes without `<app-top-header>` like `/settings`/`/about`, when `showTopHeader` is `false`, and on mobile `BottomNav`).
   - When `desktopPosition === 'top'`, align the `<app-top-header>` search bar flush to the left margin instead of centered.
5. **Header Progressive Flame + Streak Modal (Clean Layer Boundaries):**
   - Extract `streak-tier.utils.ts` and a reusable `<app-streak-flame-icon>` into `@shared/` so `@shared/components/top-header` and `@shared/components/reading-streak-modal` never import `@features/`.
   - Clicking the TopHeader streak pill opens `@defer` `<app-reading-streak-modal>` with the full visual richness of `ReadingStreakWidgetComponent`; remove `ReadingStreakWidgetComponent` from Dashboard (`/`) and rebalance the Bento grid.
6. **Pixel 10 (`412px`) & Cross-Page Symmetry:**
   - No orphan-wrapped buttons on mobile (`375px–412px`) in `CurrentlyReadingHero`, `QuoteRecallWidget`, `/about` Hero, or `/explore` Controls.
   - `/stats` `AnalyticsHeaderComponent` switches to stacked mobile layout below `~750px` (`min-[780px]:` or `@[750px]:`) before the 3 action buttons collide with the subtitle.

---

## Target Files & Line Pointers

- **Theme Defaults & Brand Logo:**
  - `src/app/core/models/theme-pack.model.ts` (L17 `DEFAULT_THEME_PACK`)
  - `public/theme-init.js` (L47–L50 fallback `'editorial'` -> `'feline'`)
  - `src/app/core/services/theme.service.ts` (L34, L92, L168)
  - `src/app/core/models/app-preferences.model.ts` & `src/app/core/schemas/app-preferences.schema.ts` (default `themePack`)
  - `src/app/core/models/reading-familiar.model.ts` (L40–L52 `isReadingFamiliarVisible`)
  - `src/app/core/components/brand-logo/brand-logo.ts` (L218–L226 `resolvedVariant`)
- **Shell, TopHeader & Command Palette:**
  - `src/app/core/components/sidebar/sidebar.ts` & `sidebar.html` (L51–L67 vertical CTA, L314–L323 horizontal CTA)
  - `src/app/shared/components/top-header/top-header.ts` & `top-header.html` (L32–L54 search alignment, L68–L91 streak pill)
  - `src/app/core/components/command-palette/command-palette.html` (L109–L115 footer shortcut hints)
  - `src/app/app.ts` & `src/app/app.html` (L33–L40 `<app-top-header>` wiring + `@defer` Streak Modal)
- **Streak Extraction & Dashboard Rebalance:**
  - `src/app/features/dashboard/utils/streak-tier.utils.ts` -> move/re-export from `src/app/shared/utils/streak-tier.utils.ts`
  - `src/app/shared/components/streak-flame-icon/` (new reusable SVG component)
  - `src/app/shared/components/reading-streak-modal/` (new `@defer` modal)
  - `src/app/features/dashboard/pages/dashboard-page/dashboard-page.html` (L60–L158 right column rebalance)
- **Cross-Page Symmetry Targets:**
  - `src/app/features/dashboard/components/currently-reading-hero/currently-reading-hero.html` (L332–L380 inline page update bar)
  - `src/app/features/dashboard/components/quote-recall-widget/quote-recall-widget.html` (L131–L163 action button row)
  - `src/app/features/analytics/components/layout/analytics-header/analytics-header.html` (L2–L62 header + 3-button cluster)
  - `src/app/features/about/pages/about-page/about-page.html` (L33–L62 tech pills + Install button)
  - `src/app/features/explore/pages/explore-page/explore-page.html` (L25–L77 language scope + Refresh + Settings controls)

---

## Atomic Tasks

- [x] **Task 30C.1 — `feline` Default Theme Pack, Universal Familiar Visibility & Permanent Color Brand Logo**
  - Switch `DEFAULT_THEME_PACK` to `'feline'` in `theme-pack.model.ts`, `public/theme-init.js`, `AppPreferencesService` / Zod schema defaults, and `ThemeService.reset()`.
  - Update `isReadingFamiliarVisible()` in `reading-familiar.model.ts` so `'auto'` renders the Reading Familiar across all theme packs (`feline`, `editorial`, `minimal`) while respecting `'hidden'` and `/reader/:id` auto-hide; update `/settings` bilingual copy (`es`/`en`) to match.
  - Update `BrandLogoComponent` so `variant: 'auto'` always renders the full-color Pawlum Cat-Reading-Book SVG regardless of active theme pack.
  - Update and expand Vitest unit specs (`theme.service.spec.ts`, `brand-logo.spec.ts`, `reading-familiar.model.spec.ts`).

- [x] **[Task 30C.2 — Desktop Dock `+ Add Book` Deduplication, Top-Dock Search Alignment & Command Palette `<kbd>` Keycap Polish](./task-30c.2-dock-deduplication-top-search-and-kbd-polish.md)**
  - Conditionally hide the desktop `SidebarComponent` `+ Add Book` button (both vertical and horizontal modes) whenever `<app-top-header>` is visible on the current route (`appPreferences.showTopHeader()` && `isPrimaryHeaderRoute(currentUrl)`), while keeping it visible on non-header routes (`/settings`, `/about`), when `showTopHeader` is disabled, and in mobile `BottomNavComponent`.
  - In `TopHeaderComponent`, when `dockPosition.desktopPosition() === 'top'`, align the desktop search trigger flush left next to the left margin (removing empty left spacer centering).
  - In `CommandPaletteComponent`, style footer shortcut hints with distinct `<kbd>` keycap chips (`border`, `bg-surface`, `font-mono`, subtle shadow) clearly separated from their action labels (`↑↓`, `Enter`, `Esc`).
  - Add unit tests for `SidebarComponent`, `TopHeaderComponent`, and `CommandPaletteComponent`.

- [ ] **[Task 30C.3 — Header Progressive Streak Flame, `@defer` Reading Streak Modal & Dashboard Space Rebalance](./task-30c.3-header-streak-flame-modal-and-dashboard-rebalance.md)**
  - Move `streak-tier.utils.ts` into `@shared/utils/` (keeping backward-compatible re-export if needed) and create `<app-streak-flame-icon>` in `@shared/components/` rendering all 8 progressive flame SVG tiers (`ember` -> `eternal`) with `reducedMotion` compliance.
  - Upgrade `<app-top-header>` streak pill to a `<button type="button">` rendering `<app-streak-flame-icon>` + streak day count and emitting `openStreakModal`.
  - Create `@defer` `<app-reading-streak-modal>` in `@shared/components/reading-streak-modal/` preserving the full visual design, tier badge, longest streak, motivational copy, keep-alive nudge, and Mon–Sun weekly activity pills, wired in `App` with full modal a11y (Escape, backdrop click guard, `acquireScrollLock()`/`releaseScrollLock()`, programmatic focus).
  - Remove `<app-reading-streak-widget>` from `DashboardPageComponent` and rebalance the right-column Bento grid (`AnnualGoalCard`, `MonthlyActivityWidget`, Quick Metrics, Status Distribution) cleanly across all container widths.
  - Add unit/component tests for `<app-streak-flame-icon>`, `<app-reading-streak-modal>`, `<app-top-header>`, and `DashboardPageComponent`.

- [ ] **[Task 30C.4 — Pixel 10 (`412px`) & Cross-Page UI Symmetry Polish (Dashboard, `/stats`, `/about`, `/explore`)](./task-30c.4-pixel10-and-cross-page-ui-symmetry.md)**
  - **Currently Reading Hero:** Keep `Página actual` label, numeric input, and `Actualizar` button on a single clean row across `>= 360px` (including Pixel 10 `412px`), with a symmetrical 2-row fallback only on ultra-narrow `< 360px` (`320px`).
  - **Quote Recall Widget:** Convert the footer action button bar (`Abrir libro`, optional `Leer en lector`, `Compartir tarjeta`) to a symmetric equal-width responsive row/grid so `Compartir tarjeta` never wraps as an orphan onto a second line on Pixel 10 (`412px`) or `375px`.
  - **`/stats` Header:** Raise the horizontal layout breakpoint of `AnalyticsHeaderComponent` from `sm:` (`640px`) to `min-[780px]:` (or `@[750px]:`) so the 3 action buttons stack cleanly before colliding with the subtitle around `750px`.
  - **`/about` First Card:** Apply full-width symmetry to the tech pills and `Instalar Pawlum` CTA across mobile and desktop viewports.
  - **`/explore` Controls Bar:** Apply full-width symmetry to the language scope segmented control (`Español`, `Inglés`, `Global`), `Actualizar`, and `Ajustes` buttons across mobile, tablet, and desktop.
  - Add component regression tests verifying layout classes and zero-orphan structure.

- [ ] **[Task 30C.5 — Phase 30C Verification Gate, Multi-Viewport Playwright E2E (`320px`, `375px`, `412px`, `750px`, `1280px`) & Tier-2 Sync (`v3.5.0`)](./task-30c.5-e2e-verification-and-tier2-sync.md)**
  - Create/update Playwright E2E coverage verifying: `feline` default, permanent color logo in `minimal`, universal Familiar, dock `+ Add Book` deduplication + `/settings` visibility, top-dock left-aligned search, `<kbd>` shortcut badges, TopHeader flame + Streak Modal open/close, and bounding-box symmetry/non-collision at `320px`, `375px`, `412px` (Pixel 10), `750px`, and `1280px`.
  - Run `npm run verify:quiet` and `npm run test:e2e`.
  - Confirm `package.json` & `package-lock.json` remain at **`3.5.0`** and complete Tier-2 Doc Sync (`TASKS.md`, `ROADMAP.md`, `DESIGN_SYSTEM.md`, `CONTEXT.md`, `README.md`, `README.es.md`).
