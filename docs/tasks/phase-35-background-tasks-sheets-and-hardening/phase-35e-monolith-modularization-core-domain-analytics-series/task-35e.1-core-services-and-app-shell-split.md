# Task 35E.1 — Split Core Services, IndexedDB Client & `App` Shell (`<= 400` Lines)

## Objective

Decompose all 8 non-static `.ts` files `> 400` lines in `src/app/core/` and `src/app/app.ts` into focused pure utilities and thin Angular facades (`<= 400` lines each), preserving 100% of public APIs and unit tests.

---

## Target Files & Exact Decomposition Plan

| #   | Current File (Lines)                                       | Extracted Helper Module(s)                                                                                                                                                                                                   |        Target Lines |
| --- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------: |
| 1   | `src/app/core/services/cover-color.service.ts` (`583`)     | `src/app/core/utils/cover-color-sampling.utils.ts` (editorial palette, FNV hash `getFallbackTint`, pixel luminance/chroma sampling, HSL editorial normalization, Zod cache parse/serialize helpers)                          | `<= 320` / `<= 280` |
| 2   | `src/app/core/services/storage-adapter.service.ts` (`497`) | `src/app/core/utils/storage-adapter-stores.utils.ts` (audiobook/settingsHandles/metadataCache wrapper delegates already partially in `storage-adapter-audiobook.utils.ts` — delegate remaining store facade methods cleanly) | `<= 360` / `<= 220` |
| 3   | `src/app/core/services/cover-blob.service.ts` (`482`)      | `src/app/core/utils/cover-blob-migration.utils.ts` (inline base64 offload/migration helpers & stats aggregation)                                                                                                             | `<= 330` / `<= 200` |
| 4   | `src/app/core/services/app-preferences.service.ts` (`441`) | `src/app/core/utils/app-preferences-mutations.utils.ts` (pure helpers for metadata provider reordering, analytics widget visibility/move/reorder/span mutations, shortcut patching)                                          | `<= 320` / `<= 180` |
| 5   | `src/app/core/services/metadata-cache.service.ts` (`440`)  | `src/app/core/utils/metadata-cache.utils.ts` (cache key normalization, TTL calculation, LRU eviction selection, stats computation)                                                                                           | `<= 300` / `<= 200` |
| 6   | `src/app/core/services/background-task.service.ts` (`437`) | `src/app/core/utils/background-task-lifecycle.utils.ts` (task creation defaults, history capping & `onDispose()` eviction, live-region announcement builder)                                                                 | `<= 310` / `<= 190` |
| 7   | `src/app/core/utils/indexeddb-client.utils.ts` (`418`)     | `src/app/core/utils/indexeddb-schema.utils.ts` (`openBookstackDatabase` upgrade/store/index creation v1→v10 separated from generic CRUD transaction primitives)                                                              | `<= 260` / `<= 210` |
| 8   | `src/app/app.ts` (`416`)                                   | `src/app/core/utils/app-shell-layout.utils.ts` (`mainOffsetClasses` computation, `ReadingFamiliarSnapshot` builder, route-transition fallback helpers)                                                                       | `<= 300` / `<= 170` |

---

## Implementation Notes

- Keep every extracted pure helper strictly inside `src/app/core/utils/` (zero imports from `@domain/*` or `@features/*`, except `app.ts` shell helper which may live in `src/app/app-shell.utils.ts` if it types `Book` / `ReadingLog`!).
  - **Boundary check:** Since `ReadingFamiliarSnapshot` builder in `app.ts` reads `Book` / `ReadingLog`, place `app-shell.utils.ts` next to `src/app/app.ts` (`src/app/app-shell.utils.ts`) rather than inside `src/app/core/utils/` so `@core/*` NEVER imports `@domain/*`!
- Re-export any constants/types previously exported by the original service/util file if external modules import them.
- Preserve `CoverColorService` scroll-pause integration from Task 35D.1.

---

## Verification

- Confirm all 8 target files and all new extracted files are strictly `<= 400` lines via `wc -l`.
- Run existing specs for all 8 modules via `npm run test:file`, then run `npm run verify:quiet`.
