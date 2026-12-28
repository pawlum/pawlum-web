# Task 35E.2 — Split Shared Components & Domain Services/Utils (`<= 400` Lines)

## Objective

Decompose all 7 non-static `.ts` files `> 400` lines in `src/app/shared/` and `src/app/domain/` into modular pure utilities and focused services/components (`<= 400` lines each), preserving 100% of public facades and unit tests.

---

## Target Files & Exact Decomposition Plan

| #   | Current File (Lines)                                                         | Extracted Helper Module(s)                                                                                                                                                                                                                                             |                   Target Lines |
| --- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -----------------------------: |
| 1   | `src/app/shared/components/entity-share-modal/entity-share-modal.ts` (`598`) | `src/app/shared/components/entity-share-modal/entity-share-modal.utils.ts` (spoiler-safe text summary builders for book/saga, JSON snapshot download/copy payload assembly, share card render options builder)                                                         |            `<= 360` / `<= 280` |
| 2   | `src/app/shared/components/reading-familiar/reading-familiar.ts` (`528`)     | `src/app/shared/components/reading-familiar/reading-familiar-position.utils.ts` (dock-aware default anchor positioning, overlay clearance offsets, viewport clamping & pointer drag coordinate helpers)                                                                |            `<= 340` / `<= 240` |
| 3   | `src/app/domain/books/services/books.service.ts` (`453`)                     | `src/app/domain/books/utils/books-hydration.utils.ts` (IndexedDB initial hydration, cover offload migration orchestration, remote tab-sync reload helpers — complementing existing `books-mutation.utils.ts` and `books-cascade.utils.ts`)                             |            `<= 340` / `<= 180` |
| 4   | `src/app/domain/books/services/reading-stats.service.ts` (`454`)             | `src/app/domain/books/utils/reading-stats-compute.utils.ts` (single-pass streak calculation including audio-only logs, hybrid annual pages/books progress, summary stats aggregation)                                                                                  |            `<= 260` / `<= 260` |
| 5   | `src/app/domain/series/services/series.service.ts` (`546`)                   | `src/app/domain/series/utils/series-filter-state.utils.ts` (pure filter-state normalization, active filter counting, available filter facets computation, metadata mutation helpers)                                                                                   |            `<= 360` / `<= 240` |
| 6   | `src/app/domain/series/utils/series.utils.ts` (`533`)                        | `src/app/domain/series/utils/series-sort.utils.ts` (10 `SagaSortOption` comparators using memoized `getLocaleCollator`) + `series-filter.utils.ts` (status/genre/author/format/year/search matchers) — keep `series.utils.ts` as clean re-export barrel + core helpers | `<= 220` / `<= 220` / `<= 180` |
| 7   | `src/app/domain/series/utils/series-aggregation.utils.ts` (`449`)            | `src/app/domain/series/utils/series-volume-gaps.utils.ts` (missing volume slot detection, cover fallback resolution, progress/rating rollups)                                                                                                                          |            `<= 280` / `<= 220` |

---

## Implementation Notes

- Keep `series.utils.ts` re-exporting every previously exported symbol so zero callers outside `domain/series/` break.
- Ensure `domain/` maintains zero imports from `@features/*`.
- Preserve `equal` comparators on `computed()` signals inside `ReadingStatsService` and `SeriesService`.

---

## Verification

- Verify all 7 target files and all extracted files are strictly `<= 400` lines via `wc -l`.
- Run existing unit specs for all 7 modules + `npm run verify:quiet`.
