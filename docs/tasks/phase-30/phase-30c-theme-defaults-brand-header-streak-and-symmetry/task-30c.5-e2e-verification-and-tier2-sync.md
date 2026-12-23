# Task 30C.5: Phase 30C Verification Gate, Multi-Viewport Playwright E2E & Tier-2 Doc Sync (`v3.5.0`)

## Objective

Verify all Phase 30C changes end-to-end across `320px`, `375px`, `412px` (Pixel 10), `750px`, and `1280px` viewports with Playwright E2E regression tests, run the full verification gate, confirm the shared `v3.5.0` version lock, and complete Tier-2 documentation sync.

---

## Target Files & Line Pointers

- `tests/e2e/phase-30c-defaults-shell-streak-symmetry.spec.ts` (new) — Multi-viewport E2E regression suite for Phase 30C.
- `tests/e2e/` (existing theme/shell/dashboard specs) — Update any assertions that previously expected `'editorial'` as default theme pack, monochrome logo in `minimal`, or `<app-reading-streak-widget>` on Dashboard.
- Tier-2 Sync files (confirm `package.json` & `package-lock.json` remain strictly at **`3.5.0`**):
  - `docs/tasks/phase-30/phase-30c-theme-defaults-brand-header-streak-and-symmetry/index.md` (mark `Completed`)
  - `docs/TASKS.md` (move Phase 30C to `Completed Phases`)
  - `docs/ROADMAP.md` (prune Phase 30C)
  - `docs/DESIGN_SYSTEM.md` (sync `feline` default, permanent full-color logo, Header Streak Modal, Pixel 10 symmetry rules)
  - `CONTEXT.md` (add `header-route.utils.ts`, `streak-flame-icon`, `reading-streak-modal`, `shared/utils/streak-tier.utils.ts`)
  - `README.md` & `README.es.md` (briefly reflect universal familiar & Header Streak Modal if listed)

---

## Implementation Requirements

1. **Playwright E2E Suite (`tests/e2e/phase-30c-defaults-shell-streak-symmetry.spec.ts`):**
   - **Theme & Brand:** Fresh storage boots into `data-theme-pack="feline"`; switching to `minimal` keeps `<app-brand-logo>` full-color (`data-variant="color"`); Reading Familiar remains visible across `feline`, `editorial`, and `minimal` (and hides on `/reader/:id` or `'hidden'`).
   - **Shell Deduplication & Top-Dock:** At `1280x800`, desktop sidebar hides `+ Add Book` on `/` when TopHeader is enabled, and shows it on `/settings`; setting dock to `top` left-aligns `top-header-search-desktop`; Command Palette footer renders 3 `<kbd>` elements.
   - **Header Streak Flame & Modal:** Clicking `top-header-streak-pill` opens `<app-reading-streak-modal>`, closes cleanly with `Escape`, and Dashboard does not render `<app-reading-streak-widget>`.
   - **Pixel 10 (`412x915`), `320x568`, `375x812`, `750x900` Bounding-Box Symmetry:**
     - Assert `document.documentElement.scrollWidth <= window.innerWidth` on `/`, `/stats`, `/about`, and `/explore`.
     - Assert `CurrentlyReadingHero` page input & `Actualizar` button share the same horizontal row (`Math.abs(inputBox.y - btnBox.y) < 12`) at `412px`.
     - Assert `QuoteRecallWidget` has no half-width orphan button on line 2 at `412px`.
     - Assert `/stats` header buttons do not overlap the subtitle at `750px`.
2. **Full Verification Gate:**
   - Run `npm run verify:quiet` (must pass all 5 gates: `check`, `lint`, `format`, `test`, `build`).
   - Run `npm run test:e2e` (must pass 100%).
   - Verify `package.json` and `package-lock.json` remain at **`3.5.0`** (do NOT bump).
3. **Tier-2 Doc Sync:**
   - Update all Tier-2 docs listed above without touching unrelated pre-existing dirty files.

---

## Acceptance Criteria

- All Phase 30C Playwright E2E assertions pass across `320px`, `375px`, `412px`, `750px`, and `1280px`.
- `npm run verify:quiet` and `npm run test:e2e` pass with zero failures.
- Version remains locked at `3.5.0` and Tier-2 docs are synced.
