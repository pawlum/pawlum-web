# Task 30F.5 — Multi-Viewport Playwright E2E, `v3.5.1` Version Bump & Tier-2 Doc Sync

- **Parent Phase:** [Phase 30F](./index.md)
- **Suggested Model Tier:** Tier 2 (`Gemini Neon` Medium)

## Objective

Verify all Phase 30F mobile/desktop polish improvements end-to-end with Playwright across `320px`, `375px`, `412px`, and `1280px`, bump the application version to `3.5.1`, and complete the Tier-2 documentation sync.

## Scope & Implementation Plan

1. **Multi-Viewport Playwright E2E Regression Suite:**
   - Add `tests/e2e/phase-30f-mobile-ux-polish-presets-and-explore.spec.ts` covering:
     - `320px`, `375px`, `412px` (Pixel 10), and `1280px` zero horizontal overflow (`scrollWidth <= clientWidth`).
     - Mobile `<app-top-header>` expanded search bar visibility & placeholder text + opening Command Palette.
     - Mobile `BottomNav` concentric dock active styling on Home and overflow menu.
     - Mobile `<app-reading-familiar>` expand revealing full-body animated cat SVG + active book title.
     - `/explore` `<app-ui-select>` language picker switching scopes, `ExploreBookPreviewModal` locking both `<html>` and `<body>` scroll, and instant optimistic add-to-library + Undo toast.
     - `/stats` localized heatmap drilldown date heading (no raw `YYYY-MM-DD`), single `"Listo"` / `"Done"` button in edit mode, symmetric mobile edit toolbar, and all 5 presets (`editorial`, `minimalist`, `habits-focus`, `collector`, `deep-data`) in `AnalyticsPresetsModal`.
     - Dashboard `DiscoveryShelfWidget` edge fade placement above the ledge and `/settings?tab=data` unified Goodreads Import & Export inside `[data-testid="external-source-goodreads"]`.
   - Update any existing E2E specs affected by the intentional UI changes (e.g., `top-header-search-mobile` selector, `/explore` language selector, or `/stats` `layout-done-btn` removal).

2. **Version Bump & Full Verification Gate:**
   - Bump `package.json` and `package-lock.json` to `3.5.1`:
     `npm version patch --no-git-tag-version`
   - Run `npm run verify:quiet` (format + lint + typecheck + unit tests + production build).
   - Run `npm run test:e2e` (full Playwright suite).

3. **Tier-2 Documentation Sync:**
   - Mark Phase 30F `index.md` as `Completed`.
   - Move Phase 30F into `Completed Phases` in `docs/TASKS.md` and clear `Active Phase`.
   - Sync `CONTEXT.md`, `docs/DESIGN_SYSTEM.md` (if tokens/shell patterns changed), `README.md`, and `README.es.md`.

## Acceptance Criteria & Verification

- `package.json` and `package-lock.json` are at version `3.5.1`.
- `npm run verify:quiet` exits 0 with zero errors or warnings.
- `npm run test:e2e` passes 100% across all specs.
- All Tier-2 documentation files are in sync and clean.
