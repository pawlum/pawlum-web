# Task 30F.2 — Explore `<app-ui-select>` Language Picker, Global Mobile Scroll-Lock & Instant Background Add

- **Parent Phase:** [Phase 30F](./index.md)
- **Suggested Model Tier:** Tier 2 (`Gemini Neon` Medium) — involves async background hydration, service lifecycle, and mobile scroll-lock hardening.

## Objective

Differentiate the `/explore` language selector from the search-mode pills, lock background scroll reliably on mobile for every modal, and make adding books from `/explore` and Dashboard Discovery Shelf instantaneous with silent background cover/metadata optimization.

## Scope & Implementation Plan

1. **Styled `<app-ui-select>` Language Selector in `/explore`:**
   - Files: `src/app/features/explore/pages/explore-page/explore-page.html`, `src/app/features/explore/pages/explore-page.ts`.
   - Replace the 4-button `languageScopes` segmented pill grid in `explore-controls-bar` with `<app-ui-select>` bound to `languageScopeOptions` (`app`, `es`, `en`, `global`) and `currentScope()`, calling `onScopeChange($event)`.
   - Ensure full-width mobile symmetry (`320px–412px`): language select + Refresh + Settings align cleanly with zero orphan wraps and `>= 44px` height.
   - Verify keyboard navigation, ARIA label (`i18n.t().explore.languageScope.label`), and theme-pack styling.

2. **Global Mobile Modal Scroll-Lock Hardening:**
   - Files: `src/app/core/services/ui-state.service.ts`, `src/app/features/explore/components/explore-book-preview-modal/explore-book-preview-modal.html`, `src/app/features/explore/components/explore-saga-preview-modal/explore-saga-preview-modal.html`, `src/app/features/explore/components/explore-author-panel/explore-author-panel.ts`.
   - Update `UiStateService.acquireScrollLock()` / `releaseScrollLock()` so when `scrollLockCount` transitions `0 -> 1` and `1 -> 0`, it toggles `overflow-hidden` and `overscroll-none` on **both** `this.document.documentElement` (`<html>`) AND `this.document.body`.
   - Add `overscroll-contain` on scrollable modal content containers (especially `ExploreBookPreviewModal` and `ExploreSagaPreviewModal`) so reaching the end of a modal never chains scroll to the background page on touch devices.
   - Audit `ExploreAuthorPanel` (if displayed as an overlay/drawer) and wire `acquireScrollLock()` / `releaseScrollLock()` if needed.
   - Add regression assertions in `ui-state.service.spec.ts` verifying both `document.documentElement` and `document.body` classes and reference-counting balance.

3. **Instant Optimistic "Add to Library" + Silent Background Cover/Metadata Hydration:**
   - New root-scoped service: `src/app/features/explore/services/explore-background-enrichment.service.ts` (+ `.spec.ts`).
   - Files to update: `src/app/features/explore/components/explore-book-preview-modal/explore-book-preview-modal.ts`, `src/app/features/dashboard/components/discovery-shelf-widget/discovery-shelf-widget.ts`.
   - In `ExploreBookPreviewModal.onQuickAdd(status)` and `DiscoveryShelfWidget.saveRecommendation(item)`:
     1. Build `newBook` immediately from already-available `ExploreBookItem` fields (without awaiting `imageOptimizer.optimizeRemoteUrl()` or remote metadata).
     2. Call `await this.booksService.add(newBook)` immediately so IndexedDB persistence, library status badge, and the 5s Undo toast appear almost instantaneously.
     3. Call `this.backgroundEnrichment.enqueueBookHydration(newBook.id, current)` (fire-and-forget, survives modal close).
   - Inside `ExploreBackgroundEnrichmentService`:
     - Strictly gate on `!this.appPreferences.offlineMode()` and `!this.networkStatus.isOffline()`.
     - Run cover download + optimization (`imageOptimizer.optimizeRemoteUrl()`) and—if `workKey` exists and `synopsis` or `totalPages` is missing—`bookMetadata.enrichCandidateOnApply()`.
     - Before writing back, re-fetch the latest book from `booksService.books()` by `bookId`: if the book was deleted (e.g., user clicked Undo) abort silently; otherwise patch **only still-missing fields** (never overwrite a cover, synopsis, or page count the user already edited), and update silently without pushing a noisy second entry to `UndoHistoryService` (or use silent/internal update path if available; verify `BooksService` update behavior).
     - Catch and swallow all background network/optimization errors gracefully.

## Acceptance Criteria & Verification

- `/explore` language selector renders as `<app-ui-select>`, visually distinct from the 4 search-type tabs below the search input.
- Opening `ExploreBookPreviewModal` (or any modal) locks both `<html>` and `<body>` with `overflow-hidden overscroll-none`, and closing releases both cleanly when ref-count reaches 0.
- Clicking any quick-add status button in `ExploreBookPreviewModal` or `+ Guardar` in `DiscoveryShelfWidget` adds the book immediately without waiting on remote cover fetches, while hydrating cover & missing metadata in the background when online and making zero network requests when `offlineMode` is active.
- Unit/component specs pass via `npm run test:file` and `npm run verify:fast:quiet`.
- Mark Task 30F.2 `[x]` in `docs/tasks/phase-30/phase-30f-mobile-ux-polish-presets-and-instant-explore/index.md` and update `CONTEXT.md` with `ExploreBackgroundEnrichmentService`.
