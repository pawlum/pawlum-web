# Task 34B.3: Phase 34B Multi-Viewport E2E & Tier-2 Closeout (`v3.6.0`)

## Objective

Validate the complete Phase 34B local converter flows across desktop (`1280×800`) and mobile (`375×812`, `320×568`) via Playwright E2E, confirm zero console/CSP/overflow regressions, and perform Tier-2 documentation synchronization across the repository while keeping `package.json` locked at **`3.6.0`**.

---

## Target Files & Line Pointers

- `tests/e2e/phase-34b-local-format-converter.spec.ts` _(NEW)_ — multi-viewport Playwright E2E covering:
  1. **Book Detail Modal Converter:** Seed a book with `sample-book.md` attached and physical `totalPages: 250`; open Book Detail → click **Convert format** → convert `.MD → .EPUB` → **Replace linked eBook** → verify format badge updates to `EPUB`, `Book.totalPages` stays `250`, and the newly converted `.EPUB` opens cleanly in `/reader/:id`.
  2. **Settings Standalone Converter:** Navigate to `/settings?tab=data` (and verify Settings Search finds `"conversor"` / `"converter"`) → upload `sample-book.txt` → convert `.TXT → .PDF` → verify download triggers with `.pdf` filename and non-empty blob.
  3. **PDF Exclusion & Mobile Symmetry:** Verify `.PDF` shows the informative exclusion notice (no `PDF → EPUB` option) and verify zero horizontal overflow at `375px` and `320px`.
- `docs/tasks/phase-34/phase-34a-extended-formats-and-pdf-reader/index.md` & `docs/tasks/phase-34/phase-34b-local-format-converter/index.md` — mark all tasks `[x]` and status `Completed (v3.6.0)`.
- `docs/TASKS.md` — move Phase 34A & Phase 34B to `Completed Phases` under `v3.6.0` (final release across Phases 32, 33A, 33B, 34A & 34B) and set Active Phase to ready for Phase 35.
- `docs/ROADMAP.md` — prune Phase 34 from upcoming phases (now Phases 35–37).
- `CONTEXT.md` — update Semantic Source Map (new reader/PDF & converter files, worker, E2E count).
- `docs/DESIGN_SYSTEM.md` — document PDF reader theme filter & converter modal/panel patterns if applicable.
- `README.md` & `README.es.md` — update supported eBook formats list (`.EPUB`, `.PDF`, `.MOBI`, `.AZW3`, `.KF8`, `.AZW`, `.FB2`, `.CBZ`, `.TXT`, `.MD`, `.HTML`) and mention the 100% local format converter.

---

## Acceptance Criteria

1. `package.json` and `package-lock.json` remain locked at **`3.6.0`**.
2. `npm run verify:quiet` passes 100% (check, lint, format, unit tests, production build with initial bundle `<= 985 kB`).
3. Full Playwright E2E suite (`npm run test:e2e:quiet`) passes 100% with zero failures or flakes.
4. All Tier-2 documentation files (`TASKS.md`, `ROADMAP.md`, `CONTEXT.md`, `DESIGN_SYSTEM.md`, `README.md`, `README.es.md`, and Phase 34 `index.md` files) are synchronized and consistent.
