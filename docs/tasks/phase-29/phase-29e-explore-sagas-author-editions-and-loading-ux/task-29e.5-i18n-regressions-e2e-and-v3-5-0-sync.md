# Task 29E.5: Bilingual i18n Parity, Unit/Component Regressions, Multi-Viewport Playwright E2E & `v3.4.3` Tier-2 Sync

## Goal

Ensure 100% bilingual `es`/`en` i18n parity, comprehensive unit/component and multi-viewport Playwright E2E regression coverage across all Phase 29E features, bump the application version to `v3.4.3`, and execute the full Tier-2 documentation sync.

## Target Files & Line Pointers

- `src/app/core/i18n/domains/explore.i18n.ts` & `src/app/core/i18n/domains/explore.en.i18n.ts` (verify zero missing keys, lazy `en.ts` preserved)
- `src/app/core/i18n/domains/undo.i18n.ts` & `undo.en.i18n.ts` (batch saga import Undo label)
- `tests/e2e/phase-29e-explore-sagas-and-polish.spec.ts` (NEW — multi-viewport Playwright E2E at `320px`, `375px`, `1280px`, `1920px`)
- `package.json` & `package-lock.json` (`npm version patch --no-git-tag-version` → `3.4.3`)
- `docs/tasks/phase-29/phase-29e-explore-sagas-author-editions-and-loading-ux/index.md` (mark Completed)
- `docs/TASKS.md`, `docs/ROADMAP.md`, `CONTEXT.md`, `docs/DESIGN_SYSTEM.md`, `README.md`, `README.es.md` (Tier-2 sync)

## Implementation Requirements

1. **Bilingual i18n & Bundle Guardrails:**
   - Verify 100% key parity between `ES_EXPLORE` and `EN_EXPLORE` (and `ES_UNDO` / `EN_UNDO`).
   - Confirm `EN_*` dictionaries remain exclusively in `*.en.i18n.ts` (lazy-loaded) and every form control in `<app-explore-saga-preview-modal>` has explicit `id`/`name`.
   - Confirm all spinners/skeletons honor `data-reduced-motion='reduce'` and all network calls respect `offlineMode()`.
2. **Multi-Viewport Playwright E2E (`tests/e2e/phase-29e-explore-sagas-and-polish.spec.ts`):**
   - Mock external Open Library / Google Books / Wikidata SPARQL routes deterministically via `page.route()` for fast, flake-free execution.
   - Cover:
     - **Trending Genre Switch Loading UX:** Switching genre immediately hides previous cards and displays `[data-testid="explore-trending-loading"]` spinner + skeletons until the new genre resolves; rapid switching cancels stale response.
     - **Author Modal Language Separation:** Opening an author with `es` scope renders Spanish editions under `[data-testid="author-preferred-editions"]` and English/original editions under `[data-testid="author-original-editions"]` with language badge and working expand/collapse toggle.
     - **Explore Sagas Discovery & 1-Click Bulk Import:** Searching in `'sagas'` mode (and viewing Recommended Sagas + Author Sagas), opening `<app-explore-saga-preview-modal>`, verifying pre-owned book detection vs new books, clicking **"Añadir saga"**, navigating to `/series` and `/books`, and verifying the saga metadata + all imported books are persisted in `'pending'` status linked to the saga.
     - **Responsive Overflow Check:** Zero horizontal overflow (`scrollWidth <= clientWidth`) at `320px`, `375px`, `1280px`, and `1920px` on `/explore`, `AuthorDetailModal`, and `ExploreSagaPreviewModal`.
3. **Version Bump & Tier-2 Documentation Sync:**
   - Run `npm version patch --no-git-tag-version` (`3.4.2` → `3.4.3`).
   - Update `docs/TASKS.md` (move Phase 29E to Completed Phases), `docs/ROADMAP.md` (prune Phase 29E), `CONTEXT.md` (add new explore saga files & `BooksService.addMany`), `docs/DESIGN_SYSTEM.md` (if new loading/saga patterns introduced), `README.md`, and `README.es.md`.

## Verification

- `npm run verify:quiet`
- `npm run test:e2e`
