# Task 29E.1: Instant Trending / Scope Switch Loading UX & Request Cancellation Guard

## Goal

Eliminate frozen stale book cards when switching genres or language scopes in `/explore` Trending (and New Releases) by aborting superseded network requests, immediately clearing stale items on network fetches, and rendering a modern, reduced-motion-safe editorial loading spinner + skeleton grid.

## Target Files & Line Pointers

- `src/app/features/explore/services/explore-discovery.service.ts` (L62–L290 — `loadTrending`, `loadNewReleases`, session/IDB cache checks, loading signals)
- `src/app/features/explore/services/explore-discovery.service.spec.ts` (unit tests for abort cancellation & immediate clear)
- `src/app/features/explore/pages/explore-page/explore-page.ts` (L114–L135, L254–L272 — `onScopeChange`, `onGenreSelect`, active genre label computed)
- `src/app/features/explore/pages/explore-page/explore-page.html` (L359–L375 New Releases loading, L449–L513 Trending genre pills & loading state)
- `src/app/features/explore/pages/explore-page/explore-page.spec.ts` (component tests for instant loading state & stale-item hiding)
- `src/app/core/i18n/domains/explore.i18n.ts` & `src/app/core/i18n/domains/explore.en.i18n.ts` (loading copy for genre/feed switches)

## Implementation Requirements

1. **Request Cancellation & Race-Condition Guard (`ExploreDiscoveryService`):**
   - Maintain private `trendingAbortController: AbortController | null`, `trendingRequestToken = 0`, `newReleasesAbortController: AbortController | null`, and `newReleasesRequestToken = 0`.
   - At the start of `loadTrending()` / `loadNewReleases()`, increment the token and abort any previous controller for that feed. Forward a linked `AbortSignal` (combining internal controller + optional `options.signal`) to `fetchOpenLibraryTrending` / `fetchNewReleases`.
   - Before writing results, errors, or `isLoading* = false`, verify `token === this.trendingRequestToken` (ignore superseded requests completely).
   - When a request misses session & IndexedDB cache (or `forceRefresh === true`) and proceeds to network, set `_trendingItems.set([])` / `_newReleasesItems.set([])` immediately BEFORE setting `_isLoadingTrending.set(true)` / `_isLoadingNewReleases.set(true)`. Keep any `cached` fallback in local scope so a network failure still restores cached data gracefully.
   - If the requested genre/scope hits session or IndexedDB cache, swap `_trendingItems` synchronously with zero spinner flicker and ensure `_isLoadingTrending.set(false)`.
2. **Modern Editorial Loading Stage (`explore-page.html` & `explore-page.ts`):**
   - Update Trending & New Releases templates so `@if (exploreDiscovery.isLoadingTrending())` (not gated on `items.length === 0`) always renders the loading stage whenever a network fetch is active.
   - Render a clean, modern loading stage with:
     - Top status pill (`role="status"`, `aria-live="polite"`, `data-testid="explore-trending-loading"`): smooth circular spinner (`LucideLoader2` with `motion-safe:animate-spin`) + contextual message (e.g., _"Buscando tendencias de {genre}…"_ / _"Searching {genre} trending…"_ when a genre is selected, or _"Buscando libros en tendencia…"_ otherwise).
     - Subtle responsive **skeleton card grid** (5–7 placeholder cards matching the exact `@container` grid columns: `aspect-[2/3]` rounded surface + 2 muted shimmer bars with `motion-safe:animate-pulse`) to eliminate CLS when books load.
   - Keep genre pills interactive during loading so the user can change their mind immediately (aborting the previous fetch cleanly), and mark the Trending section with `[attr.aria-busy]="exploreDiscovery.isLoadingTrending()"`.
3. **Reduced-Motion & Mobile Ergonomics:**
   - All spinner/skeleton animations MUST use `motion-safe:animate-spin` / `motion-safe:animate-pulse` and respect `html[data-reduced-motion='reduce']` (already enforced via `src/styles.css`).
   - Zero horizontal overflow down to `320px`.

## Verification

- `npm run test:file -- src/app/features/explore/services/explore-discovery.service.spec.ts`
- `npm run test:file -- src/app/features/explore/pages/explore-page/explore-page.spec.ts`
- `npm run verify:fast:quiet`
