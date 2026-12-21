# Task 29C.4: Instant Session Cache, Service Worker Cover Caching & `/books` GPU/CPU Hardware Optimization

## Goal

Make revisiting `/explore` feel instantaneous (both book lists and cover images) via an in-memory session cache + bounded Service Worker runtime cache for remote covers, and reduce GPU/CPU hardware load (fan spin) while scrolling and interacting with `/books` without sacrificing visual quality or fluidity.

## Target Files & Line Pointers

- `src/app/features/explore/services/explore-discovery.service.ts` (add in-memory session cache keyed by `${section}:${language}:${genre}` so `loadTrending`/`loadNewReleases` return synchronously from RAM when valid and skip redundant IDB reads on route revisit)
- `src/app/features/explore/services/local-recommendations.provider.ts` (persist hydrated `recommendations` signal + in-memory session cache keyed by `${scope}:${librarySignature}` in the root provider instead of ephemeral `ExplorePage` component state)
- `src/app/features/explore/pages/explore-page/explore-page.ts` (read recommendations directly from the root provider signal so returning to `/explore` renders immediately with zero flicker)
- `ngsw-config.json` (add bounded `dataGroups` runtime cache for remote cover & author portrait CDNs)
- `src/app/features/books/components/cards/book-grid-card/book-grid-card.html` (lines 47, 75, 84, 96: eliminate per-card `backdrop-blur-xs` GPU compositor surfaces)
- `src/app/features/books/components/cards/book-detailed-card/book-detailed-card.html` & `src/styles.css` (audit `.catalog-card-contain`, `contain-intrinsic-size`, `.card-lift`, and `--book-tint` hover transitions for minimal GPU layer promotion)

## Requirements

1. **Instant In-Memory Session Cache for `/explore`:**
   - In `ExploreDiscoveryService`, maintain an in-memory `Map<string, ExploreFeedResult>` (bounded, cleared on `clearCache()` and `factoryResetAllData()`). When `loadTrending()` or `loadNewReleases()` is called without `forceRefresh` and a valid non-expired entry exists in memory, update signals synchronously without waiting on IndexedDB.
   - Move `recommendations` signal state into `LocalHeuristicRecommendationsProvider` (keyed by `${scope}:${libraryFingerprint}`) so navigating away from `/explore` and back renders **For You**, **New Releases**, and **Trending** in the very first frame (`0ms`).
2. **Bounded Service Worker Runtime Cache for Remote Covers:**
   - Add a `dataGroups` entry in `ngsw-config.json` (`name: "explore-remote-covers"`, `strategy: "performance"`, `maxSize: 150`, `maxAge: "14d"`) matching `https://covers.openlibrary.org/**`, `https://books.google.com/books/content**`, and `https://upload.wikimedia.org/wikipedia/commons/thumb/**`.
   - Ensure `offlineMode()` still blocks any `fetch()` initiated by app code; cached images served by the browser/SW load instantaneously on repeat visits without heavy IndexedDB binary bloat.
3. **`/books` GPU/CPU Hardware Load Reduction:**
   - Remove per-card `backdrop-blur-xs` from `book-grid-card.html` (progress bar track, selection checkbox, top badges) and replace with crisp semi-opaque surfaces (`bg-stone-950/75`, `bg-black/55`) that look virtually identical without creating 36+ simultaneous `backdrop-filter` GPU compositing layers during scroll/hover.
   - Pair `.catalog-card-contain` in `src/styles.css` with `content-visibility: auto; contain-intrinsic-size: auto 340px;` (or grid/detailed-appropriate intrinsic height) so off-screen cards skip layout/paint completely during scroll without scrollbar jitter.
   - Ensure `.card-lift` hover transitions animate only compositor-friendly `transform` (never `box-shadow` repaints across large grids when avoidable, or use lightweight border/tint transition) and strictly honor `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)`.
   - Verify no redundant `computed()` recalculations or `CoverColorService` work runs while scrolling `/books`.

## Acceptance Criteria

- [ ] Navigating away from `/explore` and returning renders cached **For You**, **New Releases**, and **Trending** immediately from memory with zero loading spinner flicker.
- [ ] `ngsw-config.json` passes Angular production build (`npm run build`) with bounded `explore-remote-covers` `dataGroups` cache.
- [ ] Zero `backdrop-blur-*` classes remain inside repeated `/books` catalog card templates (`book-grid-card`, `book-detailed-card`, `book-compact-row`).
- [ ] Existing `/books` and `/explore` unit & component specs pass with zero visual/a11y regressions.
