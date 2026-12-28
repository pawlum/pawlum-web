# Task 35H.1 — Upgrade Opt-In Performance Benchmarks (IDB v10 + CDP Scroll FPS Suite)

## Objective

Modernize the opt-in performance test suites so they permanently guard against scroll jank, layout storms, DOM explosion, and algorithmic regressions across `v3.6.0` domains (IndexedDB v10 with WebP `bookCovers`, `/books` Grid/Detailed/Compact wheel scroll down & up, `/series` showcase, genre taxonomy, and audiobook hybrid sync).

---

## Target Files & Line Pointers

- **Edit:** `tests/perf/large-scale.perf.spec.ts` (`L1-L225`)
- **New:** `tests/perf/catalog-scroll.perf.spec.ts` (dedicated Chromium CDP 4×-CPU mouse-wheel scroll FPS, LayoutCount, RecalcStyleCount & hover recovery benchmark for `/books` Grid, Detailed, Compact & `/series`)
- **Edit:** `src/app/perf/large-scale.perf.ts` (add Vitest micro-benchmarks for `buildRootGenreTree` on 5,000 books, `computeHybridSyncDelta` batch, and `compareLexicographic` / `getLocaleCollator` sorting)

---

## Implementation Plan

### 1. Upgrade `tests/perf/large-scale.perf.spec.ts` to IndexedDB v10

- Replace legacy `indexedDB.open('bookstackDB', 6)` (`L115`) with full `bookstackDB` **v10** schema (`books` + `by_status`, `readingLogs` + `by_bookId`/`by_date`, `seriesMetadata`, `ebookFiles`, `ebookMetadata`, `bookCovers`, `readingAnnotations` + `by_bookId`/`by_type`, `metadataCache` + `by_expiresAt`/`by_lastAccessedAt`, `settingsHandles`, `audiobookFiles` + `by_bookId`, `audiobookMetadata`).
- Assert bounded initial DOM nodes on both `/books` (`<= 4,500`) and `/series` (`<= 12,000`, down from `16,456`!) with `0` console/page errors.

### 2. Add `tests/perf/catalog-scroll.perf.spec.ts` (CDP Scroll Telemetry)

- Seed 240 books with real generated WebP `bookCovers` blobs in IndexedDB v10.
- Enable CDP `Performance.enable` and `Emulation.setCPUThrottlingRate({ rate: 4 })`.
- Position mouse cursor over the catalog cards (`page.mouse.move(640, 420)`) and perform real mouse-wheel passes **DOWN** and **UP** in:
  1. `/books` **Grid** view (`pawlum-scrolling` active during wheel, removed after ~150 ms idle).
  2. `/books` **Detailed** view.
  3. `/books` **Compact** view.
  4. `/series` **Showcase** view.
- Log and assert clear performance ceilings on already-mounted scroll passes (down & up):
  - `avgFrameMs <= 20` (target `~16.8 ms`)
  - `layoutCount <= 5` (down from `58` on Grid and `153/106` on Compact!)
  - `recalcStyleDurationMs <= 45` (down from `245 ms`!)
  - Post-scroll idle hover check: verify `html.pawlum-scrolling` is removed within `250 ms` and hovering a card applies hover styles normally.

### 3. Expand `src/app/perf/large-scale.perf.ts`

- Add synthetic 5,000-book micro-benchmarks for:
  - `buildRootGenreTree(books)` (Smart Genre Taxonomy)
  - `aggregateSagas(books, metadata)` (Series aggregation on 150 sagas)
  - `sortBooks` with `title-asc` and `author-asc` confirming zero regression after collator hygiene.

---

## Verification

- Run `npm run test:perf` (all micro-benchmarks green and logged).
- Run `npm run test:e2e:perf` (all single-worker browser stress + CDP scroll benchmarks green and logged).
- Confirm neither benchmark runs inside `npm run verify:quiet` (`AGENTS.md` Section 6 guardrail preserved).
