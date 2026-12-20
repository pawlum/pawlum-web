# Task 29B.2: Explore Discovery Providers (Trending Top 10/50, New Releases) & Daily Cache

## Goal

Build the client-side discovery data layer for `/explore`: CORS-safe public providers for **Trending** (Top 10 expandable to Top 50) and **New Releases** (language-aware), validated with strict Zod v4 schemas and cached in IndexedDB v8 `metadataCache` with configurable daily/weekly TTL and strict `offlineMode()` gating.

## Target Files & Line Pointers

- `src/app/features/explore/models/explore.model.ts` (new: `ExploreBookItem`, `ExploreAuthorSummary`, `ExploreSectionKey`, `ExploreFeedResult`, `ExploreLanguageScope`)
- `src/app/features/explore/schemas/explore.schema.ts` (new: strict Zod v4 schemas with `.min()`/`.max()` bounds)
- `src/app/features/explore/utils/explore-providers.utils.ts` (new: Open Library Trending `/trending/daily.json` & `/trending/weekly.json`, Google Books `orderBy=newest` + `langRestrict`, Open Library subject/author queries, with `AbortSignal` & tiered timeouts)
- `src/app/features/explore/services/explore-discovery.service.ts` (new: Signal-based orchestrator with `metadataCache` TTL management & `offlineMode()` guard)
- `src/app/core/services/metadata-cache.service.ts` (reuse or extend key namespace `explore:*` safely without breaking existing book/saga cache)

## Requirements

1. **Zero-Backend, CORS-Safe Public Providers:**
   - **Trending (Top 10 → Top 50):** Fetch up to 50 deduplicated items from Open Library Trending (`/trending/daily.json?limit=50` with fallback to `/trending/weekly.json`), enriched/filtered by `exploreLanguageScope` (`es` / `en` / `global`) and optional genre chip.
   - **New Releases:** Query Google Books (`orderBy=newest`, current/recent publication year, `langRestrict` when scope is `es`/`en`) merged with Open Library recent works, deduplicated by normalized ISBN / title+author.
   - **Author Works Lookup:** Query Open Library `/search.json?author=...` + Google Books `inauthor:...` for author profile inspection.
2. **Strict Guardrails:**
   - Gate every `fetch()` on `!appPreferences.offlineMode()`.
   - Enforce `AbortSignal` cancellation and tiered timeouts (`4500ms` / `3500ms`).
   - Validate all external payloads via Zod v4 with explicit `.min()`/`.max()` bounds and safe HTTPS cover URL normalization.
3. **Configurable Auto-Refresh & Daily Cache:**
   - Cache each feed (`trending`, `new-releases`, `for-you`) in `metadataCache` keyed by `explore:<section>:<scope>:<genre>` with TTL derived from `exploreRefreshFrequency` (`daily` = 24h, `weekly` = 7d).
   - When `exploreRefreshFrequency === 'manual'` or `'off'`, never auto-fetch on page load — only serve existing cache or fetch on explicit user refresh (for `'manual'`).
   - Expose `lastUpdatedAt` signal and `clearExploreCache()` method for `/settings`.

## Acceptance Criteria

- [ ] Trending returns up to 50 deduplicated, Zod-validated books (UI shows Top 10 initially with "Show Top 50" expansion).
- [ ] Zero network requests fire when `offlineMode()` is `true` or `exploreRefreshFrequency === 'off'`.
- [ ] Cached feeds load instantaneously from IndexedDB without redundant network calls within TTL.
- [ ] Unit tests cover providers, deduplication, Zod bounds, TTL expiration, and `offlineMode` gating.
