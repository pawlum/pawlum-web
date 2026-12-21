# Task 29C.5: Bilingual i18n Parity, Regression Tests, Multi-Viewport Playwright E2E & `v3.4.1` Tier-2 Sync

## Goal

Complete bilingual (`es` + lazy `en`) translations for all Phase 29C additions (Author Detail Modal, expandable Explore sections, Settings deep-link), verify multi-viewport responsive behavior and regressions via Playwright E2E, bump the version to `v3.4.1`, and execute the Tier-2 phase-end documentation sync.

## Target Files & Line Pointers

- `src/app/core/i18n/domains/explore.i18n.ts` (add `explore.actions.viewAll`, `explore.actions.showLess`, and `explore.authorModal.*` keys for bio expand/collapse, birth year, country, local library books, discovered works)
- `src/app/core/i18n/i18n-parity.spec.ts` (verify `es`/`en` parity & lazy `en.ts`)
- `tests/e2e/phase-29c-explore-polish-and-authors.spec.ts` (new multi-viewport E2E spec)
- `package.json` & `package-lock.json` (`npm version patch --no-git-tag-version` → `3.4.1`)
- `docs/TASKS.md`, `docs/ROADMAP.md`, `CONTEXT.md`, `README.md`, `README.es.md`, `docs/tasks/phase-29/phase-29c-explore-ux-author-profiles-fusion-and-perf/index.md`

## Requirements

1. **Bilingual i18n Audit (`es` & lazy `en`):**
   - Translate every new string (expand/collapse section buttons, Author Detail Modal labels, birth/country/bio controls, offline fallback copy) in both `es` and `en`.
   - Confirm zero hardcoded UI strings and `en.ts` remains lazy-loaded.
2. **Playwright E2E Suite (`phase-29c-explore-polish-and-authors.spec.ts`):**
   - Mock external Open Library / Google Books / Wikipedia routes deterministically.
   - Verify:
     - Oversized Open Library payload (e.g., Stephen King work with 150+ ISBNs/subjects) renders cleanly in Author Detail Modal with photo, expandable bio, birth year, country, and bibliography.
     - Clicking an author in `/books` (`BookDetailModal`) opens `AuthorDetailModal` cleanly.
     - Desktop `/explore` shows 5-book preview grids for **For You** & **New Releases** (zero horizontal scrollbar) and expands vertically on **"Ver todos"**; mobile `375px` uses `.no-scrollbar` carousel + **"Ver todos"**.
     - Clicking `/explore` Settings gear navigates to `/settings?tab=catalog&section=explore` and scrolls `#settings-explore-discovery` into view.
     - `BookCreateModal` cover preview Remove button sits below the thumbnail with zero right-edge overflow at `320px` and `1280px`.
     - `ExploreBookPreviewModal` 4 quick-add buttons have symmetric widths and `>= 44px` height.
     - Zero horizontal overflow across `320px`, `375px`, and `1280px`.
3. **Tier-2 Release Sync (`v3.4.1`):**
   - Run `npm version patch --no-git-tag-version` (`3.4.0` → `3.4.1`).
   - Move Phase 29C to `Completed Phases` in `docs/TASKS.md`, prune from `docs/ROADMAP.md`, sync `CONTEXT.md`, `README.md`, `README.es.md`, and mark Phase 29C `index.md` as `Completed`.

## Acceptance Criteria

- [ ] Both `es` and `en` locales have 100% key parity and `en.ts` remains lazy-loaded.
- [ ] `npm run verify:quiet` passes cleanly.
- [ ] `npm run test:e2e` passes cleanly including `phase-29c-explore-polish-and-authors.spec.ts`.
- [ ] `package.json` / `package-lock.json` bumped to `3.4.1` and Tier-2 docs synced.
