# Task 35F.3 — Decompose `CatalogAdvancedFiltersModal`, `EbookAttachModal`, `CatalogToolbar` & `catalog-filter.utils.ts`

## Objective

Decompose the remaining large catalog UI & filtering files in `src/app/features/books/` — `CatalogAdvancedFiltersModal` (`522` TS / `681` HTML), `EbookAttachModal` (`409` TS), `CatalogToolbar` (`408` TS), and `catalog-filter.utils.ts` (`509` TS) — into focused modules strictly `<= 400` lines (`<= 420` HTML).

---

## Target Files & Exact Decomposition Plan

| #   | Current File (Lines)                                               | Extracted Module(s)                                                                                                                                                                                                                                           |                                                        Target Lines |
| --- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------: |
| 1   | `catalog-advanced-filters-modal.{ts,html}` (`522` TS / `681` HTML) | Extract `catalog-advanced-filters-taxonomy/` subcomponent (Root Genre → Subgenre tree picker + raw-tags toggle, ~250 lines HTML) and `catalog-advanced-filters.utils.ts` (select option builders, range validation, active filter chip summaries)             | Host `<= 330` TS / `<= 380` HTML; child `<= 160` TS / `<= 280` HTML |
| 2   | `ebook-attach-modal/ebook-attach-modal.ts` (`409`)                 | Extract `ebook-attach-modal.utils.ts` (format validation, file size/quota pre-flight messages, metadata merge selection state helpers)                                                                                                                        |                                                 `<= 310` / `<= 160` |
| 3   | `catalog-toolbar/catalog-toolbar.ts` (`408`)                       | Extract `catalog-toolbar.utils.ts` (sort/status `<app-ui-select>` option builders, active filter pill descriptor list generator)                                                                                                                              |                                                 `<= 290` / `<= 170` |
| 4   | `catalog-filter.utils.ts` (`509`)                                  | Split into `catalog-filter-matchers.utils.ts` (all `matches*` predicates & `filterSecondaryIndexedBooks`) + `catalog-sort.utils.ts` (`sortBooks` + `computeStatusCounts` + `buildBookSearchIndex`) — keep `catalog-filter.utils.ts` as clean re-export barrel |                                                 Each `<= 270` lines |

---

## Implementation Notes

- Re-export all existing symbols from `catalog-filter.utils.ts` so `CatalogFilterService` and `large-scale.perf.ts` remain 100% compatible.
- Keep `md:grid-cols-2` symmetry in `CatalogAdvancedFiltersModal` and zero horizontal overflow down to `320px`.

---

## Verification

- Verify all `.ts` files `<= 400` lines and `.html` files `<= 420` lines.
- Run `npm run test:file -- src/app/features/books/services/catalog-filter.service.spec.ts` + affected modal specs + `npm run test:perf` + `npm run verify:quiet`.
