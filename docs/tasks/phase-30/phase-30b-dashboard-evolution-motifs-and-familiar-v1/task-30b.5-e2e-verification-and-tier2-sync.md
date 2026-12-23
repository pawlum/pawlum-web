# Task 30B.5: Bilingual i18n Parity, Multi-Viewport E2E & `v3.6.0` Tier-2 Sync

## Objective

Verify all Phase 30B Dashboard enhancements and Reading Familiar v1 end-to-end across all 3 themes, `offlineMode`, `reducedMotion`, and `320px`/`375px`/`1280px` viewports, bump the version to `v3.6.0`, and complete the mandatory **Tier-2 Documentation Sync**.

---

## Target Files & Line Pointers

- `tests/e2e/dashboard-themes-and-familiar.spec.ts` (new) — Playwright E2E covering:
  1. Dashboard **Last 30 Days Activity** widget: square cells under `editorial`/`minimal`, cat-paw SVG cells under `feline`, accurate metrics after logging a reading session.
  2. **Currently Reading Hero**: top-edge ear accent and yarn-ball progress bar present in `feline`, absent in `editorial`/`minimal`.
  3. **Quick Discovery Shelf**: renders offline TBR fallback cleanly when `offlineMode` is enabled (zero external network calls) and hides when toggled off in `/settings`.
  4. **Orange Cat Reading Familiar v1**: hidden by default on `editorial`, appears cleanly on `feline`, collapses/minimizes and persists across reload, hides when `/settings` sets `readingFamiliarMode = 'hidden'`, and never renders inside `/reader/:id`.
  5. Multi-viewport zero-horizontal-overflow assertions (`320px`, `375px`, `1280px`) and `reducedMotion: 'reduce'` verification.
- `src/app/core/i18n/i18n.spec.ts` — Confirm 100% key parity between `es.ts` and lazy `en.ts`.
- `package.json` & `package-lock.json` — Bump version to `3.6.0` via `npm version minor --no-git-tag-version`.
- Tier-2 Docs:
  - `docs/DESIGN_SYSTEM.md` — Document theme-aware Dashboard motifs (paw activity grid, yarn progress bar, visual shelf) and `ReadingFamiliarComponent` overlay/collision rules.
  - `CONTEXT.md` — Add `monthly-activity-widget`, `discovery-shelf-widget`, `reading-familiar`, and `reading-familiar.model.ts` to the semantic source map.
  - `docs/TASKS.md`, `docs/ROADMAP.md`, `docs/tasks/phase-30/phase-30b-dashboard-evolution-motifs-and-familiar-v1/index.md` — Archive Phase 30B as Completed (`v3.6.0`).
  - `README.md` & `README.es.md` — Highlight Dashboard activity calendar, Discovery Shelf, and opt-in Orange Cat Familiar.

---

## Verification Gate

1. `npm run verify:quiet` (all 5 checks `[PASS]`: `check`, `lint`, `format`, `test`, `build`).
2. `npm run test:e2e` (all existing + new Playwright E2E specs green across viewports).
3. Clean semantic commit & branch hygiene on `develop`.
