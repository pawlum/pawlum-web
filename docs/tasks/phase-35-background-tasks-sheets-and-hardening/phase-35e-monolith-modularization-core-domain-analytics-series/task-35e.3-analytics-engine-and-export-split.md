# Task 35E.3 — Split Analytics Engine & Reading Card Export Utils (`<= 400` Lines)

## Objective

Decompose all 6 non-static `.ts` files `> 400` lines in `src/app/features/analytics/` into cohesive, single-pass pure modules (`<= 400` lines each), preserving every public export and signal contract in `AnalyticsService`.

---

## Target Files & Exact Decomposition Plan

| #   | Current File (Lines)                                                        | Extracted Helper Module(s)                                                                                                                                                                                   |        Target Lines |
| --- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------: |
| 1   | `src/app/features/analytics/services/analytics.service.ts` (`454`)          | `src/app/features/analytics/utils/analytics-drilldown.utils.ts` (drill-down modal dataset builder for date/month/genre/author/format/rating/status/year)                                                     | `<= 340` / `<= 190` |
| 2   | `src/app/features/analytics/utils/analytics-period.utils.ts` (`486`)        | `src/app/features/analytics/utils/analytics-period-comparison.utils.ts` (period-over-period delta/percentage comparison & streak/pace projection helpers separated from period bounds/bucketing)             | `<= 290` / `<= 240` |
| 3   | `src/app/features/analytics/utils/analytics-distributions.utils.ts` (`458`) | `src/app/features/analytics/utils/analytics-author-genre-dist.utils.ts` (genre taxonomy & author distribution builders separated from format/rating/length/heatmap distributions)                            | `<= 280` / `<= 240` |
| 4   | `src/app/features/analytics/utils/analytics-records.utils.ts` (`432`)       | `src/app/features/analytics/utils/analytics-hall-of-fame.utils.ts` (Hall of Fame / Top Rated / Most Reread rankings separated from Personal Records & tie resolution)                                        | `<= 260` / `<= 230` |
| 5   | `src/app/features/analytics/utils/analytics-kpi.utils.ts` (`413`)           | `src/app/features/analytics/utils/analytics-tbr-eta.utils.ts` (TBR backlog / WPM / reading pace ETA helpers separated from core KPI rollups)                                                                 | `<= 270` / `<= 190` |
| 6   | `src/app/features/analytics/utils/reading-card-export.utils.ts` (`476`)     | `src/app/features/analytics/utils/reading-card-canvas.utils.ts` (low-level Canvas 2D rounded rect, typography wrapping, palette/intensity strip drawing primitives separated from card layout orchestration) | `<= 280` / `<= 250` |

---

## Implementation Notes

- Re-export extracted helpers from the original `analytics-*.utils.ts` files where external callers import them directly.
- Maintain single-pass $O(N)$ loops, zero un-memoized `Intl.*` or `.localeCompare()` calls, and strict exclusion of `discarded` books from `/stats` metrics.

---

## Verification

- Verify all 6 target files and all extracted files are strictly `<= 400` lines via `wc -l`.
- Run `src/app/features/analytics/**/*.spec.ts` + `npm run test:perf` (verify `buildHybridReadingEntries` stays within budget) + `npm run verify:quiet`.
