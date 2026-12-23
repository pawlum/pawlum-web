# Task 29F.5: Bilingual i18n Parity, Unit/Component Regressions, Multi-Viewport Playwright E2E & `v3.4.4` Tier-2 Sync

- **Parent Phase:** [Phase 29F](index.md)
- **Recommended Model:** Gemini 4 Neon (Medium) — Playwright E2E authoring, full verification & Tier-2 doc sync

---

## 1. Objective

Validate all Phase 29F features end-to-end with 100% bilingual `es`/`en` parity, multi-viewport Playwright E2E coverage (`320px`, `375px`, `1280px`), full `verify:quiet` green gate, semantic version bump to `v3.4.4`, and Tier-2 documentation synchronization.

---

## 2. Target Files & Line Pointers

- `src/app/core/i18n/domains/explore.i18n.ts` & `explore.en.i18n.ts`
- `src/app/core/i18n/domains/shell.i18n.ts` & `shell.en.i18n.ts` (prune unused `nav.github` only if unused across the entire app)
- `tests/e2e/phase-29f-saga-engine-localized-explore-and-polish.spec.ts` (new E2E spec)
- `tests/e2e/` (update any existing E2E spec that asserted the removed GitHub button in sidebar/bottom-nav or `bookstack-*` export filename)
- `package.json` & `package-lock.json` (`npm version patch --no-git-tag-version` → `3.4.4`)
- `docs/TASKS.md`, `docs/ROADMAP.md`, `CONTEXT.md`, `README.md`, `README.es.md`
- `docs/tasks/phase-29/phase-29f-saga-engine-localized-explore-and-polish/index.md`

---

## 3. Implementation Specification

1. **Bilingual i18n Parity Check:**
   - Ensure every new key (`explore.discoverNewTitle`, `explore.discoverNewSubtitle`, `explore.reasonDiscovery`, etc.) exists in both `explore.i18n.ts` (`es`) and `explore.en.i18n.ts` (`en`) with `en.ts` remaining strictly lazy-loaded.
2. **Playwright E2E Suite (`tests/e2e/phase-29f-saga-engine-localized-explore-and-polish.spec.ts`):**
   - Mock external endpoints (`wikidata.org`, `openlibrary.org`, `googleapis.com`, `itunes.apple.com`) deterministically via `page.route()`:
     1. **Saga Engine v2 & Recommended Sagas:** Verify `/explore` Recommended Sagas shows real sagas (never `"Misterio"`/`"Thriller"`), and `/series` `SagaDetailModal` lookup resolves `EntitySearch` + `^P179` ordered volumes cleanly.
     2. **Localized Trending & Discovery Section:** With Spanish (`es`) active, verify Trending and "For You" display Spanish books only (zero English leaks) and **"Descubre algo nuevo"** renders unread-genre recommendations with zero horizontal overflow at `320px`, `375px`, and `1280px`.
     3. **Export Filenames Rebrand:** Trigger JSON/ZIP/CSV export in `/settings?tab=data` and assert downloaded filename starts with `pawlum-` and does not contain `bookstack`.
     4. **Shell GitHub Removal:** Verify no GitHub button exists in desktop sidebar/dock or mobile overflow menu, while `/about` still renders the GitHub repository link.
   - Check existing E2E specs (`grep -rn "github\|bookstack-" tests/e2e/`) and update any outdated assertions.
3. **Full Verification Gate & Tier-2 Doc Sync:**
   - Bump version: `npm version patch --no-git-tag-version` (`3.4.3` → `3.4.4`).
   - Run `npm run verify:quiet` and `npm run test:e2e`.
   - Perform Tier-2 doc sync: mark Phase 29F completed in `docs/TASKS.md`, prune from `docs/ROADMAP.md`, update `CONTEXT.md` (with `curated-sagas-by-genre.data.ts`), and sync `README.md` / `README.es.md`.

---

## 4. Acceptance Criteria & Tests

- [ ] `npm run verify:quiet` passes with zero errors or warnings.
- [ ] `npm run test:e2e` passes 100% including `phase-29f-saga-engine-localized-explore-and-polish.spec.ts`.
- [x] `package.json` and `package-lock.json` are at `3.4.4`.
- [ ] All Tier-2 documentation files are synced and Phase 29F `index.md` is marked `Completed`.
