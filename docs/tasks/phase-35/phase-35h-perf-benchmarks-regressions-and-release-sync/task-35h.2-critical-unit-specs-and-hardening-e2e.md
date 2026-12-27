# Task 35H.2 — Critical Direct Unit Specs & Hardening E2E Regression Suite

## Objective

Close the highest-risk unit test coverage gaps identified in the audit (10 core/domain/shared/settings utilities currently without direct `.spec.ts` files) and add a dedicated multi-viewport Playwright E2E regression spec (`tests/e2e/phase-35-hardening-sweep.spec.ts`) locking in every `Phase 35D–35G` hardening guarantee.

---

## Target Files

### 1. New Direct Unit Specs (10 high-value modules)

1. `src/app/shared/pipes/resolve-cover.pipe.spec.ts` (verifies `idb-cover://` resolution, `retainCover` / `releaseCover` ref-counting on input change & destroy, and passthrough URLs)
2. `src/app/domain/books/utils/ebook-sync.utils.spec.ts` (verifies physical `totalPages` preservation & proportional progress sync)
3. `src/app/domain/books/utils/hybrid-reading.utils.spec.ts` (verifies hybrid log/book annual page unification across Dashboard & `/stats`)
4. `src/app/domain/books/utils/rating-reminder.utils.spec.ts` (verifies reminder due calculation, Zod parsing, snooze/dismiss persistence)
5. `src/app/domain/books/utils/books-cascade.utils.spec.ts` (verifies cascade deletion of logs, annotations, covers, eBooks & audiobooks + Undo restoration)
6. `src/app/core/utils/audiobook-session.utils.spec.ts` (verifies persisted session detection & change event helpers)
7. `src/app/shared/utils/streak-tier.utils.spec.ts` (verifies all 8 progressive flame tiers & thresholds)
8. `src/app/features/books/services/command-palette-data.service.spec.ts` (verifies lazy `preload()` of `SETTINGS_SEARCH_ENTRIES`, book/series indexing, and locale switching)
9. `src/app/features/settings/utils/data-portability-reset.utils.spec.ts` (verifies `executeFactoryReset()` clears EVERY IndexedDB store, `localStorage` key including `pawlum_audiobook_player_state_v1`, session caches, and `BackgroundTaskService`)
10. `src/app/core/i18n/lazy-i18n.resolver.spec.ts` (verifies route resolver preloads lazy ES/EN domains before activation and handles concurrent loads safely)

### 2. New Playwright E2E Hardening Regression Spec

- **New:** `tests/e2e/phase-35-hardening-sweep.spec.ts`
  - **Test 1 (Zero Console / CSP / DevTools Form Warnings across all routes):** Visit `/`, `/books`, `/series`, `/explore`, `/stats`, `/settings`, `/about` on desktop (`1280×800`) and mobile (`375×812`) verifying `0` console errors, `0` page errors, `0` CSP violations, `0` horizontal overflow (`scrollWidth <= clientWidth`), and `0` `<input>`/`<select>`/`<textarea>` elements missing `id`/`name`.
  - **Test 2 (Lazy Route i18n Switching & Zero Untranslated Flash):** Navigate directly to `/settings`, `/stats`, `/series`, `/explore`, switch language `es` → `en` → `es`, open `Ctrl+K` Command Palette and search a Settings entry (verifying lazy `SETTINGS_SEARCH_ENTRIES` loads and navigates to highlight the exact `data-setting-id` row!).
  - **Test 3 (`/books` Scroll-Guard & Animation Recovery):** Seed books on `/books`, perform mouse-wheel scroll down & up, verify `html.pawlum-scrolling` releases cleanly after scroll stops, hover animations remain active, and clicking a card immediately after scroll opens `BookDetailModal` without missing the click.
  - **Test 4 (Factory Reset Audiobook Cleanup & `/about` `v3.6.0` Parity):** Seed `pawlum_audiobook_player_state_v1` in `localStorage`, execute Factory Reset in `/settings`, confirm key is removed and mini-player unmounts; visit `/about` in both `es` and `en` and assert `v3.6.0`, `pdfjs-dist`, `sql.js`, audiobooks, and local converter mentions render accurately.

---

## Verification

- Run `npm run test:file` on all 10 new unit specs.
- Run `npx playwright test tests/e2e/phase-35-hardening-sweep.spec.ts`.
- Run `npm run verify:quiet`.
