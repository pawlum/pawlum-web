# Task 30A.5: Bilingual i18n Parity, Multi-Viewport E2E & Tier-2 Documentation Sync

## Objective

Verify Phase 30A end-to-end across all 3 theme packs (`editorial`, `minimal`, `feline`), 4 color modes (`light`, `dark`, `amoled`, `system`), `reducedMotion`, `offlineMode`, and mobile/desktop viewports (`320px`, `375px`, `1280px`), bump the app version to `v3.5.0`, and perform the mandatory **Tier-2 Documentation Sync**.

---

## Target Files & Line Pointers

- `tests/e2e/theme-engine-and-shell.spec.ts` (new) — Playwright E2E covering:
  1. Switching between `Editorial`, `Minimal`, and `Felino` theme packs + `Pure AMOLED` mode in `/settings` and verifying persistence after full page reload (anti-FOUC attributes on `<html>`).
  2. Verifying zero external font network requests (`fonts.googleapis.com` / `fonts.gstatic.com`) while offline typography renders.
  3. Verifying `TopHeaderComponent` visibility on `/`, `/books`, `/stats` and automatic hiding on `/settings`, `/about`, and `/reader/:id`, plus `showTopHeader` opt-out toggle.
  4. Multi-viewport zero-horizontal-overflow assertions (`320px`, `375px`, `1280px`) across all 3 theme packs and `reducedMotion: 'reduce'`.
- `src/app/core/i18n/i18n.spec.ts` — Confirm 100% key parity between `es.ts` and lazy `en.ts`.
- `package.json` & `package-lock.json` — Bump version to `3.5.0` via `npm version minor --no-git-tag-version`.
- Tier-2 Docs:
  - `docs/DESIGN_SYSTEM.md` — Document the 3-Axis Theme Engine (`editorial`/`minimal`/`feline`), Pure AMOLED tokens, offline typography pairings, new Cat-Reading-Book brand mark, and `TopHeaderComponent` shell rules.
  - `CONTEXT.md` — Update ADR summary and semantic source map with `src/styles/themes/`, `theme-pack.model.ts`, and `top-header/`.
  - `docs/TASKS.md`, `docs/ROADMAP.md`, `docs/tasks/phase-30/phase-30a-theme-engine-typography-brand-and-shell/index.md` — Archive Phase 30A as Completed (`v3.5.0`).
  - `README.md` & `README.es.md` — Update feature highlights (Multi-Theme Engine, Pure AMOLED, offline typography, Pawlum identity).

---

## Verification Gate

1. `npm run verify:quiet` (all 5 checks `[PASS]`: `check`, `lint`, `format`, `test`, `build` within bundle budget).
2. `npm run test:e2e` (all existing + new Playwright E2E specs green across viewports).
3. Clean semantic commit & branch hygiene on `develop`.
