# Task 32.5 — Multi-Viewport Playwright E2E Suite, `v3.6.0` Version Bump & Tier-2 Doc Sync

## Objective

Verify all Phase 32 changes end-to-end across desktop and mobile viewports (`320px`, `375px`, `412px`, `1280px`), update any legacy E2E selectors affected by the mobile switcher removal or `SagaDetailModal` Organize mode, bump Pawlum to `v3.6.0`, and complete Tier-2 documentation synchronization.

---

## Target Files

- `tests/e2e/phase-32-saga-showcase-and-detail-modal.spec.ts` (new)
- Any existing E2E specs referencing the removed mobile `Books | Sagas` header switcher or un-toggled `SagaDetailModal` `Unlink` / `Vol. #` controls (e.g. `tests/e2e/series-flow.spec.ts`, `tests/e2e/bottom-nav*.spec.ts`)
- `package.json` & `package-lock.json` (`3.5.2` → `3.6.0`)
- `docs/tasks/phase-32-saga-visual-showcase-overhaul/index.md`
- `docs/TASKS.md`
- `docs/ROADMAP.md`
- `docs/DESIGN_SYSTEM.md`
- `CONTEXT.md`
- `README.md` & `README.es.md`

---

## Implementation Requirements

1. **New Playwright E2E Suite (`tests/e2e/phase-32-saga-showcase-and-detail-modal.spec.ts`):**
   - **Mobile Dock & Switcher (`320px`, `375px`, `412px`):**
     - Verify `[data-testid="mobile-dock-series-link"]` is visible, `>= 44×44px`, navigates to `/series`, and is not duplicated in the overflow popover.
     - Verify `0px` horizontal overflow at `320px`, `375px`, and `412px` (including when Undo/Redo flank buttons are active).
     - Verify the old mobile `Books | Sagas` segmented header bar is absent on both `/books` and `/series`.
   - **`/series` Showcase & Compact Views (`375px`, `1280px`):**
     - Verify default `Showcase` mode renders uniform cards with fanned covers, shelf ledge, and `<app-saga-segmented-progress>`.
     - Verify toggling to `Compact` mode updates card layout and persists across page reload.
     - Verify Feline (`feline`) theme renders `[data-testid="saga-yarn-ball-indicator"]` and paw completion seals, while `editorial` does not.
     - Verify zero `z-index` overlap over `<app-reading-familiar>` and `<app-top-header>`.
   - **`SagaDetailModal` Redesign (`375px`, `1280px`):**
     - Verify hero with fanned covers, Continue CTA, KPIs, and segmented progress bar.
     - Verify volume cards display large covers (`>= 76px` width on mobile, `>= 90px` on desktop) and clicking a volume card opens `BookDetailModal`.
     - Verify `Vol. #` input and `Unlink` button are hidden by default and appear after clicking `[data-testid="saga-organize-toggle-btn"]`, allowing live volume number update and unlinking.
     - Verify ghost missing-volume card is integrated in the grid and triggers add-missing-volume flow.
2. **Existing E2E Compatibility Audit:**
   - Run the full `npm run test:e2e` suite and update any legacy test that clicked the old mobile header switcher or expected `SagaDetailModal` `Unlink` / `Vol. #` inputs to be visible without toggling `"Organize"`.
3. **Version Bump & Full Verification Gate:**
   - Run `npm version minor --no-git-tag-version` (`3.5.2` → `3.6.0`).
   - Run `npm run verify:quiet` (must pass 5/5: check, lint, format, test, build).
   - Run `npm run test:e2e` (must pass 100%).
4. **Tier-2 Doc Sync:**
   - Mark all tasks `[x]` and Phase 32 as `Completed (v3.6.0)` in `docs/tasks/phase-32-saga-visual-showcase-overhaul/index.md`.
   - Move Phase 32 to `Completed Phases` in `docs/TASKS.md` and prune it from `docs/ROADMAP.md`.
   - Sync `CONTEXT.md`, `docs/DESIGN_SYSTEM.md`, `README.md`, and `README.es.md`.

---

## Acceptance Criteria

- `package.json` and `package-lock.json` are at `3.6.0`.
- `npm run verify:quiet` and full `npm run test:e2e` pass with zero failures.
- All Tier-2 documentation files are accurately synchronized.
