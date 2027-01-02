# Task 35G.5 — Split Settings Enrichment, Folder Sync, eReader Import & Converter (`<= 400` Lines)

## Objective

Decompose the final 6 non-static `.ts` files `> 400` lines in the entire codebase (`koreader-parser.utils.ts`, `ereader-import.service.ts`, `cover-enrichment.service.ts`, `cover-enrichment-merge.utils.ts`, `local-folder-sync.service.ts`, `ebook-converter.service.ts`) into modular units `<= 400` lines each, bringing the global non-static `.ts > 400 lines` count to **0**.

---

## Target Files & Exact Decomposition Plan

| #   | Current File (Lines)                                                      | Extracted Helper Module(s)                                                                                                                                                                                                                                                                          |        Target Lines |
| --- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------: |
| 1   | `src/app/features/settings/utils/koreader-parser.utils.ts` (`608`)        | Split into `koreader-lua-lexer.utils.ts` (CSP-safe recursive-descent Lua table tokenizer/parser with zero `eval`/`new Function`) and `koreader-mapper.utils.ts` (KOReader `.lua`/`.json` metadata, progress, highlights & bookmark mapping) — re-export from `koreader-parser.utils.ts`             | Each `<= 310` lines |
| 2   | `src/app/features/settings/services/ereader-import.service.ts` (`547`)    | Extract `src/app/features/settings/utils/ereader-import-commit.utils.ts` (staged highlight/annotation/progress deduplication & ACID batch commit orchestration)                                                                                                                                     | `<= 340` / `<= 250` |
| 3   | `src/app/features/settings/services/cover-enrichment.service.ts` (`574`)  | Extract `src/app/features/settings/utils/cover-enrichment-runner.utils.ts` (batch concurrency runner, `BackgroundTaskService` `X/Y` progress & cancel bridge, offline/CORS fallback retry helpers)                                                                                                  | `<= 340` / `<= 270` |
| 4   | `src/app/features/settings/utils/cover-enrichment-merge.utils.ts` (`585`) | Split into `cover-enrichment-score.utils.ts` (candidate scoring, cover resolution preference, language affinity) and `cover-enrichment-patch.utils.ts` (field-level diff & book patch application for cover/synopsis/genre/ISBN/publisher/pages) — re-export from `cover-enrichment-merge.utils.ts` | Each `<= 310` lines |
| 5   | `src/app/features/settings/services/local-folder-sync.service.ts` (`546`) | Extract `src/app/features/settings/utils/local-folder-sync-io.utils.ts` (File System Access API permission probing, rolling/dated snapshot filename generation, atomic file write & rotation pruning helpers)                                                                                       | `<= 340` / `<= 240` |
| 6   | `src/app/features/settings/services/ebook-converter.service.ts` (`457`)   | Extract `src/app/features/settings/utils/ebook-converter-worker-bridge.utils.ts` (lazy Web Worker lifecycle, message protocol, `AbortSignal` cancellation & main-thread fallback execution)                                                                                                         | `<= 310` / `<= 190` |

---

## Implementation Notes

- Preserve all `BackgroundTaskService` task integrations (`X/Y` progress, Cancel, Retry, Download/Replace result actions) from Phase 35B.
- Ensure `ebook-converter.worker.ts` and `kobo-sqlite.worker.ts` continue type-checking cleanly via `tsconfig.worker.json`.

---

## Verification

- Run the global `> 400 lines` check:
  ```bash
  find src -type f -name '*.ts' ! -name '*.spec.ts' ! -name '*.perf.ts' ! -name '*.i18n.ts' ! -name '*.data.ts' ! -name 'lucide-icons.ts' -exec wc -l {} + | awk '$1 > 400 && $2 != "total"'
  ```
  → MUST return **0 files**!
- Run `npm run test:file` on all 6 affected specs + `npm run verify:quiet`.
