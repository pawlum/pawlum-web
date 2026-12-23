# Task 30E.6: Phase 30E Playwright E2E Suite & Final `v3.5.0` Tier-2 Release Sync

## Objective

Add comprehensive multi-viewport Playwright E2E regression coverage for all Phase 30E workflows, validate full unit/lint/build/E2E gates while keeping `package.json` / `package-lock.json` locked at **`3.5.0`**, and complete the Tier-2 documentation sync for the `v3.5.0` release.

---

## Target Files & Line Pointers

- `tests/e2e/phase-30e-metadata-spending-and-ereader-import.spec.ts` (new) — End-to-end Playwright suite across `320px`, `375px`, `412px` (Pixel 10), and `1280px`.
- `docs/tasks/phase-30/phase-30e-metadata-sheet-ownership-spending-and-ereader-import/index.md` — Mark all 6 tasks `[x]` and update phase status to `Completed`.
- `docs/TASKS.md` — Move Phase 30E to `Completed Phases` and update `Active Phase`.
- `docs/ROADMAP.md` — Prune completed Phase 30E from upcoming milestones.
- `CONTEXT.md` — Add new Phase 30E files (`analytics-spending.utils`, `ownership-spending-widget`, `ereader-import-*`, `kobo-sqlite.worker`, `sql-wasm.wasm`).
- `docs/DESIGN_SYSTEM.md` — Document the 3-tab Book Metadata Sheet pattern and Ownership & Spending widget conventions.
- `README.md` & `README.es.md` — Update feature highlights for the 3-tab metadata sheet, ownership/spending analytics, and local KOReader/Kobo eReader import.

---

## Implementation Requirements

1. **Playwright E2E Coverage (`phase-30e-metadata-spending-and-ereader-import.spec.ts`):**
   - **3-Tab Metadata Sheet & Detail View:** Open Create Book modal, fill **About** (title, author, pages, chapters), switch to **Publishing** (publisher, language, translator chip, ASIN), switch to **Advanced** (Fiction, `owned`, `24.50 EUR`, `purchaseDate`), save, reload, open `BookDetailModal`, and assert all fields persist and render cleanly. Also test tab error badge when submitting with missing title while on **Advanced**.
   - **Ownership & Spending Analytics (`/stats`):** Navigate to `/stats`, verify `<app-ownership-spending-widget>` renders owned count, period & all-time spend (`24,50 €` / `€24.50`), average cost per book/page, and zero horizontal overflow at `320px`, `375px`, `412px`, and `1280px`.
   - **Local KOReader & Kobo Import (`/settings?tab=data`):** Open eReader import modal, upload synthetic KOReader `.lua` fixture (matching an existing book + 2 highlights), verify dry-run preview matches the book, commit import, confirm highlights appear in `BookDetailModal`, then re-import the same `.lua` file and verify `0` new / `2` duplicate highlights skipped. Also verify Kobo `.txt` highlights import and zero console/CSP errors.
   - **Responsive Overflow Audit:** Assert `document.documentElement.scrollWidth <= window.innerWidth` across `320px`, `375px`, `412px`, and `1280px` on modified modals and `/stats`.
2. **Version Lock & Verification Gates:**
   - Verify `package.json` and `package-lock.json` remain at **`3.5.0`** (do NOT bump version).
   - Run `npm run verify:quiet` and confirm `check`, `lint`, `format`, `test`, and `build` all pass cleanly (and initial bundle size budget is unaffected by lazy `sql.js`).
   - Run `npm run test:e2e` and confirm 100% passing suite.
3. **Tier-2 Doc Sync:**
   - Update `index.md`, `docs/TASKS.md`, `docs/ROADMAP.md`, `CONTEXT.md`, `docs/DESIGN_SYSTEM.md`, `README.md`, and `README.es.md`.
   - Do NOT touch unrelated pre-existing dirty files (`phase-29a`, `phase-35`, `phase-36` `index.md`).

---

## Acceptance Criteria

- All Phase 30E E2E tests and full Playwright suite pass with zero console/CSP errors.
- `npm run verify:quiet` passes with version locked at `3.5.0`.
- Tier-2 documentation is fully synchronized and ready to integrate into `develop` (and release `v3.5.0` when requested).
