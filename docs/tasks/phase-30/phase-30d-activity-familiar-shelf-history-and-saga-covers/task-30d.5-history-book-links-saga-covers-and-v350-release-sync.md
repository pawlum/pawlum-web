# Task 30D.5: Full Session History Book Links, `/explore` Recommended Saga First-Book Covers & Phase 30D Final `v3.5.0` Release Verification

## Objective

Make every book row in the full reading sessions history modal clickable to open that book directly (matching Dashboard's recent activity feed), add a first-book cover fallback for `/explore` recommended/author sagas so they never render empty monograms when Volume 1 has a cover, and complete Phase 30D E2E verification + final Tier-2 doc sync under the locked **`v3.5.0`** release.

---

## Target Files & Line Pointers

- `src/app/shared/components/reading-sessions-history-modal/reading-sessions-history-modal.ts` & `reading-sessions-history-modal.html` (`L199-L258`) — Add `readonly bookSelected = output<string>()`; wrap the cover thumbnail + book title/author info in an accessible `<button type="button" (click)="onSelectBook(row.log.bookId)">` (only interactive when the book exists in `books()`).
- `src/app/features/dashboard/pages/dashboard-page/dashboard-page.html` & `src/app/features/analytics/pages/stats-page/stats-page.{ts,html}` — Wire `(bookSelected)` on `<app-reading-sessions-history-modal>` so Dashboard closes the history modal and opens the book detail modal, and `/stats` closes the history modal and navigates to `/books?bookId=<id>` (or opens detail modal).
- `src/app/features/explore/services/explore-saga.service.ts` (`L240-L360` `loadRecommendedSagas` / `loadAuthorSagas`) & `src/app/features/explore/utils/explore-saga-providers.utils.ts` — Add first-book cover backfill when a saga's `coverUrls` is empty.
- `src/app/features/explore/components/explore-saga-card/explore-saga-card.ts` — Verify `visibleCovers` displays the backfilled first-book cover cleanly (resolved through `ResolveCoverPipe` / local cover URL if sourced from local library!).
- Unit specs:
  - `reading-sessions-history-modal.spec.ts`
  - `explore-saga.service.spec.ts`
- E2E & Tier-2 Sync:
  - `tests/e2e/phase-30d-activity-familiar-shelf-history-sagas.spec.ts` (new)
  - `docs/tasks/phase-30/phase-30d-activity-familiar-shelf-history-and-saga-covers/index.md`, `docs/TASKS.md`, `docs/ROADMAP.md`, `docs/DESIGN_SYSTEM.md`, `CONTEXT.md`, `README.md`, `README.es.md` (confirm `package.json` & `package-lock.json` remain strictly at **`3.5.0`**).

---

## Implementation Requirements

1. **Clickable Book Rows in Full Session History:**
   - In `ReadingSessionsHistoryModalComponent`, add `readonly bookSelected = output<string>()` and check whether `row.log.bookId` resolves to an existing book (`row.hasBook: boolean`).
   - Make the cover + book title area a `<button type="button" data-testid="session-row-book-btn" (click)="onSelectBook(row.log.bookId)">` with hover highlight (`group-hover:text-accent`), `min-h-[44px]` touch ergonomics, and descriptive `aria-label` (keeping Edit/Delete action buttons separate siblings to avoid nested buttons).
   - Wire `(bookSelected)` in both `DashboardPageComponent` (close history modal + `handleSelectBook(bookId)`) and `StatsPageComponent` (close history modal + navigate to `['/books']` with `queryParams: { bookId }`).
2. **`/explore` Recommended Saga First-Book Cover Fallback:**
   - After merging recommended/author sagas in `ExploreSagaService`, identify sagas whose `coverUrls.length === 0`.
   - **Priority 1 (Zero Network — Local Library):** Match the saga's normalized series name or first volume title against `BooksService.books()` (or `SeriesService.sagas()`); if a matching local book has a valid `coverUrl` (HTTP/HTTPS or local cover key handled cleanly), use it as the saga's fallback cover.
   - **Priority 2 (`offlineMode`-Gated, Concurrency-2, `AbortSignal`-Aware Remote Lookup):** When `!appPreferences.offlineMode()` and still empty, resolve up to a bounded concurrency-2 batch looking up the saga's first volume (`volumes[0]?.title` + `author`, or `title` + `author`) via existing Open Library / Google Books cover helpers, storing the result in `metadataCache` so subsequent loads are instant and zero-network.
   - Never block or fail saga rendering if a cover lookup fails or aborts.
3. **Playwright E2E Suite (`tests/e2e/phase-30d-activity-familiar-shelf-history-sagas.spec.ts`):**
   - Verify compact 30-day activity cells + clicking a day opens compact day-detail modal; clicking a book inside it opens the book.
   - Verify `/stats` heatmap renders paw SVG cells in `feline` theme and opens compact `max-w-md` day drilldown.
   - Verify Reading Familiar can be dragged across the viewport, stays clamped within bounds, persists after reload, and displays readable active book title.
   - Verify Discovery Shelf stays single-row (all 5 cards share same `y`, zero wrapping) across `375px`, `412px`, and `1280px` with zero horizontal page overflow.
   - Verify clicking a book row in Full Session History opens the book from both Dashboard and `/stats`.
4. **Final `v3.5.0` Gate & Tier-2 Doc Sync:**
   - Run `npm run verify:quiet` and `npm run test:e2e`.
   - Confirm `package.json` & `package-lock.json` remain at **`3.5.0`**.
   - Complete Tier-2 Doc Sync across `TASKS.md`, `ROADMAP.md`, `DESIGN_SYSTEM.md`, `CONTEXT.md`, `README.md`, `README.es.md`, and mark Phase 30D `index.md` as `Completed`.

---

## Acceptance Criteria

- Clicking any book in Full Session History opens that book from both Dashboard and `/stats`.
- Recommended/author sagas in `/explore` fall back to Volume 1's cover (local first, then cached remote lookup respecting `offlineMode`).
- `npm run verify:quiet` and `npm run test:e2e` pass 100%, version remains **`3.5.0`**, and Tier-2 docs are synced.
