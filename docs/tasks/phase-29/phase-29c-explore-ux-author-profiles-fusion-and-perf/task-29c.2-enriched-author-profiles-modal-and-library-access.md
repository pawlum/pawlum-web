# Task 29C.2: Reusable Enriched Author Detail Modal (Photo, Bio, Birth Year, Country), Author Cache & Library-Wide Access

## Goal

Introduce a reusable, Local-First **Author Detail Modal** (`AuthorDetailModal`) displaying an author's portrait photo (when available), expandable biography, birth/death year, country/nationality, top genres, and bibliography — cached for 14 days in IndexedDB (`metadataCache`) + in-memory session cache — accessible from `/explore` (including author search chips with portrait thumbnails when available), `/books` (catalog cards & `BookDetailModal`), and `/series`.

## Target Files & Line Pointers

- `src/app/core/models/metadata-cache.model.ts` & `src/app/core/services/metadata-cache.service.ts` (register `'author'` cache namespace, 14-day TTL)
- `src/app/core/services/ui-state.service.ts` (add global `selectedAuthorName` / `openAuthorModal(authorName)` / `closeAuthorModal()` signal state so any route can open the modal cleanly)
- `src/app/features/explore/models/explore.model.ts` (extend `ExploreAuthorSummary` with optional `photoUrl`, `bio`, `birthYear`, `deathYear`, `country`, `openLibraryAuthorKey`, `wikidataId`)
- `src/app/features/explore/schemas/explore-author.schema.ts` (new Zod schemas for Open Library `/search/authors.json`, `/authors/{key}.json`, and Wikidata/Wikipedia REST summary)
- `src/app/features/explore/services/author-profile.service.ts` (new `providedIn: 'root'` service with in-memory session map + 14-day IndexedDB `metadataCache` `'author'` persistence + `offlineMode()` guard + `AbortSignal`)
- `src/app/features/explore/components/author-detail-modal/author-detail-modal.{ts,html,spec.ts}` (new standalone `OnPush` `@defer`-loaded modal with graceful omission of missing photo/bio/birth/country, expandable bio, bibliography grid with library status badges & book preview/detail bridge)
- `src/app/app.html` / `src/app/app.ts` (mount `@defer (when uiState.selectedAuthorName())` `<app-author-detail-modal>` globally)
- `src/app/features/explore/pages/explore-page/explore-page.{ts,html}` & `explore-search-bar.html` (open `AuthorDetailModal` on author click; render small circular author avatar on author search chips when cached/resolved)
- `src/app/features/books/components/modals/book-detail-modal/book-detail-modal.html` (lines 106, 431: make author name clickable to open `AuthorDetailModal`)
- `src/app/features/books/components/cards/{book-grid-card,book-detailed-card,book-compact-row}/` (clickable author trigger opening `AuthorDetailModal` with `event.stopPropagation()`)

## Requirements

1. **Author Metadata Enrichment Pipeline (`AuthorProfileService`):**
   - Look up in-memory session cache first (`0ms`), then IndexedDB `metadataCache` (`'author'` namespace, 14-day TTL).
   - When uncached and online (`!appPreferences.offlineMode()`):
     - Query Open Library `/search/authors.json?q=<author>&limit=3` → `/authors/{key}.json` for bio, birth/death dates, and Open Library portrait (`https://covers.openlibrary.org/a/olid/{key}-M.jpg` or `photos[]`).
     - In parallel (or fallback when bio/photo/country missing), query Wikidata/Wikipedia REST summary (`https://<locale>.wikipedia.org/api/rest_v1/page/summary/<title>` or Wikidata entity) strictly gated on `!offlineMode()`, sanitized (plain text, bounded length), and CSP-safe (`img-src` verified in `src/index.html` for `upload.wikimedia.org` if used).
     - Fetch author bibliography via the hardened `fetchAuthorWorks()` from Task 29C.1.
   - Graceful degradation: if photo, bio, birth year, or country cannot be retrieved, omit those fields completely (no broken image icons, no "Unknown" clutter).
   - Offline behavior: serve cached 14-day author profile + bibliography if present; otherwise display offline hint plus local books by that author already in `BooksService.books()`.
2. **Author Detail Modal UX & A11y:**
   - Standalone `OnPush`, `host: { '(document:keydown.escape)': 'onClose()' }`, backdrop click guard, `UiStateService.acquireScrollLock()` / `releaseScrollLock()`, programmatic close-button focus, `100dvh` mobile-safe sheet (`320px–1280px`).
   - Header: optional rounded portrait (`loading="lazy" decoding="async"` with `(error)` graceful hide), author name, compact metadata pills (birth year / lifespan, country, work count, top genres).
   - Expandable biography (`> 260` chars collapsed with "Leer más / Leer menos").
   - Bibliography section: shows books already in the user's library clearly badged + discovered works; clicking a book opens `ExploreBookPreviewModal` (or `BookDetailModal` if owned).
3. **Author Search Chips with Thumbnails:**
   - In `/explore` author search results & "Tus autores" chips, display a small circular avatar (`h-6 w-6 rounded-full object-cover`) alongside the author's name whenever a cached/resolved portrait is available; fall back cleanly to text-only chip when unavailable.
4. **Library-Wide Author Access:**
   - Clicking the author name in `BookDetailModal` (mobile & desktop headers) or `/books` cards opens `AuthorDetailModal` directly without leaving the current page.

## Acceptance Criteria

- [ ] `AuthorProfileService` caches author profiles & bibliographies for 14 days in IndexedDB `metadataCache` + in-memory session cache and fires zero fetches when `offlineMode()` is `true`.
- [ ] `AuthorDetailModal` renders photo, expandable bio, birth year, country, and bibliography when available and omits missing fields gracefully.
- [ ] Clicking an author in `/explore`, `BookDetailModal`, or `/books` cards opens `AuthorDetailModal` cleanly with full keyboard/Escape/scroll-lock support.
- [ ] Author search chips show small portrait thumbnails when available without layout shift.
- [ ] Unit/component specs for `AuthorProfileService` and `AuthorDetailModal` pass.
