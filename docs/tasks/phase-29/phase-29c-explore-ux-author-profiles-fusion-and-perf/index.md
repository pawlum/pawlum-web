# Phase 29C: Explore Resilience, Enriched Author Profiles, Cross-Edition Fusion, Modal Polish & `/books` Performance

- **Status:** Completed (`v3.4.1`)
- **Target Version:** `v3.4.1`
- **Scope:** Resolve real-world `/explore` provider/Zod bugs (Trending empty states, prolific authors like Stephen King, bilingual duplicate genre pills), add fast cross-edition metadata fusion, introduce a reusable cached **Author Detail Modal** (photo, expandable bio, birth year, country, bibliography) accessible across `/explore`, `/books`, and `/series`, upgrade `/explore` section layouts (desktop 5-book preview grid + vertical "View all" expansion; mobile `.no-scrollbar` carousel + "View all"), fix `/explore` Settings deep-link (`?tab=catalog&section=explore`), polish `CoverPicker` and `ExploreBookPreviewModal` symmetry, add instant in-memory + Service Worker cover caching, and reduce `/books` GPU/CPU hardware load.

---

## 1. Root-Cause Findings & Locked Decisions (via `/grill-me`)

1. **Root Cause — Trending & Prolific Authors Returning Empty (`[]`):**
   - `parseOpenLibraryTrendingResponse()` and `parseOpenLibraryExploreSearchResponse()` validate the entire API payload with `z.array(...).max(MAX_API_ARRAY)`. Prolific authors (e.g., Stephen King) and classic bestsellers in `/trending/daily.json` regularly contain 200–500 ISBNs, publishers, or subjects (`> MAX_API_ARRAY`), causing `safeParse(payload)` to fail and discard **all** items.
   - Multi-word and accented Spanish genre queries (`subject:science fiction`, `subject:fantasía`) break Open Library Solr syntax or miss English subject indices.
   - **Fix:** Parse works/docs **per-item** after bounding raw sub-arrays safely before Zod validation, add multi-source Trending fallback (Open Library daily → weekly → Google Books popular), normalize/deduplicate bilingual genre pills, and map localized genres cleanly to provider queries.
2. **Explore Section Layout (Desktop vs. Mobile):**
   - **Desktop (`>= 768px`):** Fixed 5-book preview grid (zero horizontal scrollbar) + **"Ver todos" / "Mostrar menos"** button that expands/collapses vertically.
   - **Mobile (`< 768px`):** Horizontal carousel with hidden scrollbar (`.no-scrollbar`) + **"Ver todos"** button to expand vertically into a 2-column grid.
3. **Reusable Enriched Author Modal (`AuthorDetailModal`):**
   - Accessible from `/explore` (cards, search author chips with avatar thumbnail when available), `/books` (cards & `BookDetailModal`), and `/series`.
   - Displays author portrait (hidden gracefully when unavailable), expandable biography, birth year, country/nationality, top genres, and bibliography — fetched via Open Library Authors API + Wikidata/Wikipedia fallback and cached for **14 days** in IndexedDB `metadataCache` + in-memory session cache.
4. **Instant Revisit Cache & Service Worker Cover Caching:**
   - Keep hydrated `(scope, genre)` feeds and `For You` recommendations warm in memory across route changes so returning to `/explore` renders in `0ms` without re-querying IDB/network.
   - Add bounded `ngsw-config.json` `dataGroups` runtime cache for remote cover & author portrait hosts (`covers.openlibrary.org`, `books.google.com/books/content`, `upload.wikimedia.org`) honoring `offlineMode()`.
5. **UI/Modal Fixes & `/books` Hardware Optimization:**
   - `/explore` gear icon navigates to `/settings?tab=catalog&section=explore` and scrolls smoothly with highlight directly to **Explorar y Descubrimiento**.
   - `CoverPickerComponent`: relocate the Remove cover button cleanly below the cover preview thumbnail so it never overflows the right edge.
   - `ExploreBookPreviewModal`: replace wrapping status pills with a symmetric `grid grid-cols-2 sm:grid-cols-4 gap-2` action bar (`min-h-11`).
   - `/books` GPU/CPU reduction: remove per-card `backdrop-blur-xs` compositor layers on `BookGridCard` (replace with crisp semi-opaque surfaces), add `contain-intrinsic-size` alongside `content-visibility: auto`, and minimize hover repaints while preserving full visual fidelity.

---

## 2. Atomic Tasks

- [x] **[Task 29C.1: Resilient Per-Item Explore Parsing, Trending Fallbacks, Bilingual Genre Normalization & Cross-Edition Fusion](task-29c.1-explore-providers-resilience-genres-and-cross-edition-fusion.md)**
- [x] **[Task 29C.2: Reusable Enriched Author Detail Modal (Photo, Bio, Birth Year, Country), Author Cache & Library-Wide Access](task-29c.2-enriched-author-profiles-modal-and-library-access.md)**
- [x] **[Task 29C.3: Explore Expandable Grid/Mobile Carousel, Settings Section Anchor, CoverPicker Fix & Preview Modal Symmetry](task-29c.3-explore-layout-expandable-grids-settings-anchor-and-modal-polish.md)**
- [x] **[Task 29C.4: Instant Session Cache, Service Worker Cover Caching & `/books` GPU/CPU Hardware Optimization](task-29c.4-explore-instant-cache-sw-covers-and-books-gpu-optimization.md)**
- [x] **[Task 29C.5: Bilingual i18n Parity, Regression Tests, Multi-Viewport Playwright E2E & `v3.4.1` Tier-2 Sync](task-29c.5-bilingual-i18n-regressions-and-e2e-v3-4-1.md)**

---

## 3. Verification Gate

- Unit/component specs via `npm run test:file -- <spec>`.
- Pre-commit gate: `npm run verify:quiet`.
- Multi-viewport E2E (`320px`, `375px`, `1280px`): `npm run test:e2e`.
