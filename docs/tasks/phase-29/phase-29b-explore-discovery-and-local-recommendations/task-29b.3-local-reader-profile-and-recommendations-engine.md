# Task 29B.3: Local Reader Taste Profile, Author Cache & Extensible Recommendations Engine

## Goal

Create a lightweight, fast, 100% local reader taste profiler and an extensible `ExploreRecommendationsProvider` engine that powers personalized **"For You"** book recommendations and instant local author shortcuts — while cleanly excluding already-owned and `discarded` books.

## Target Files & Line Pointers

- `src/app/features/explore/models/explore-recommendations.model.ts` (new: `ReaderTasteProfile`, `ExploreRecommendationsProvider`, `ExploreRecommendationReason`, `LocalAuthorCacheEntry`)
- `src/app/features/explore/utils/reader-taste-profile.utils.ts` (new: pure $O(N)$ taste analyzer)
- `src/app/features/explore/services/local-recommendations.provider.ts` (new: `LocalHeuristicRecommendationsProvider` implementing `ExploreRecommendationsProvider`)
- `src/app/features/explore/utils/reader-taste-profile.utils.spec.ts`
- `src/app/features/explore/services/local-recommendations.provider.spec.ts`

## Requirements

1. **Pure Local Reader Taste Profile (`reader-taste-profile.utils.ts`):**
   - Single-pass $O(N)$ analysis over `BooksService.books()`:
     - **Top Genres:** weighted by completed/reading status and high ratings (`>= 4★`).
     - **Favorite Authors:** authors with `>= 4★` average rating or `>= 2` completed books.
     - **Local Author Cache:** deduplicated list of all library authors sorted by frequency & rating (used in `/explore` for instant zero-latency author quick-chips and search autocomplete).
     - **Exclusion Set:** normalized ISBNs and normalized `title::author` keys for ALL books already in the user's library — including `discarded` books — so owned or vetoed titles are never recommended.
2. **Extensible Provider Architecture (`ExploreRecommendationsProvider`):**
   - Define an injection token / interface `ExploreRecommendationsProvider` (`getRecommendations(profile, scope, signal): Promise<ExploreBookItem[]>`).
   - Implement `LocalHeuristicRecommendationsProvider` as the default Local-First provider:
     - Queries 2–3 targeted seed searches (top favorite author's unread works + top 2 favorite genres) via `explore-providers.utils.ts`.
     - Filters out every book in `profile.exclusionSet` and attaches a transparent `reason` badge (e.g., `"Because you enjoyed Brandon Sanderson"` / `"Because you read Fantasy"`).
     - Caches results in `metadataCache` respecting `exploreRefreshFrequency` and `offlineMode()`.
   - Architecture explicitly keeps future opt-in cloud/subscription AI recommenders decoupled behind the same `ExploreRecommendationsProvider` contract.
3. **Graceful Cold Start:**
   - If the user has `< 2` rated/completed books or disables `exploreRecommendationsEnabled`, hide or show a concise prompt explaining how recommendations unlock as they rate books.

## Acceptance Criteria

- [ ] Owned books and `discarded` books are 100% excluded from recommendations.
- [ ] Each recommended item carries a clear, localized reason tag (author or genre match).
- [ ] Local author cache computes in single-pass $O(N)$ without mutating signals or calling `Intl.*` in loops.
- [ ] Unit tests verify weighting, exclusion of owned/discarded books, cold-start handling, and caching.
