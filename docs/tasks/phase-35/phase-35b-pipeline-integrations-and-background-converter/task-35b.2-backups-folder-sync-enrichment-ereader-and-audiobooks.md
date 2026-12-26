# Task 35B.2: Backups, Folder Sync, Enrichment, eReader & Audiobook Pipeline Wiring

## Objective

Integrate `BackgroundTaskService` across all remaining heavy Local-First pipelines so every long-running operation surfaces live progress, cancellability where supported, error/retry controls, and clean completion summaries without duplicating or breaking existing inline UI.

## Target Files & Line Pointers

- **Edit:** `src/app/features/settings/services/data-portability.service.ts` (lines 1–415: wire `.ZIP` export, encrypted backup export/import, JSON/CSV import, and structured eBook archive export)
- **Edit:** `src/app/features/settings/services/local-folder-sync.service.ts` (lines 1–475: wire manual & automatic folder sync snapshots + restore handoff with Retry callback)
- **Edit:** `src/app/features/settings/services/cover-enrichment.service.ts` (lines 1–488: wire `runStrictIsbnEnrichment`, `runTitleAuthorEnrichment`, and `runIntegralEnrichment` with live `processed/total` percentage and `onCancel: () => this.cancel()`)
- **Edit:** `src/app/features/settings/services/metadata-auto-sync.service.ts` (wire idle background auto-sync task with non-intrusive status)
- **Edit:** `src/app/features/settings/services/ereader-import.service.ts` (lines 1–466: wire `parseFiles(...)` [including `KoboReader.sqlite` WASM] and `commitImport(...)` with book/annotation count summary)
- **Edit:** `src/app/features/books/components/modals/audiobook-attach-modal/audiobook-attach-modal.ts` &/or `src/app/features/books/components/modals/book-detail-modal/book-detail-modal.ts` (wire multi-file audiobook metadata extraction & IndexedDB binary storage save into `BackgroundTaskService`)
- **Edit:** `src/app/core/i18n/i18n.types.ts`, `es.ts`, `en.ts` (task titles/subtitles for each pipeline category)
- **Edit / Add unit specs** for the wired services confirming `BackgroundTaskService` lifecycle calls (`startTask` → `update` → `complete` / `fail` / `cancel`).

## Detailed Specification

1. **`DataPortabilityService` (`category: 'backup'` / `'import'`):**
   - `exportZipBackup(...)`, `exportStructuredEbooksZip(...)`, `exportJsonBackup(...)` (when encrypted or full): start a task, forward worker progress percentages when available (otherwise indeterminate), complete with filename + size summary, fail with localized error + optional Retry.
   - `executeImport(...)` / `analyzeImportFile(...)` (for `.ZIP` or encrypted backups): track import progress and complete with imported books/logs/annotations summary.
2. **`LocalFolderSyncService` (`category: 'folder-sync'`):**
   - `syncNow(...)` / automatic idle sync: track snapshot generation & atomic write to the linked directory handle; on failure (excluding silent permission-needed banner), mark failed with Retry (`() => this.syncNow(...)`); on success, complete with snapshot filename & folder name.
3. **`CoverEnrichmentService` & `MetadataAutoSyncService` (`category: 'enrichment'`):**
   - When `beginQueue(...)` starts, register a cancellable background task (`onCancel: () => this.cancel()`).
   - Update progress (`Math.round((processed / total) * 100)`) and subtitle (`processed / total`) on each processed book.
   - Transition cleanly to `completed` (with updated count summary), `cancelled`, or `failed`.
4. **`EreaderImportService` (`category: 'ereader'`):**
   - Track heavy file parsing (especially `KoboReader.sqlite` WASM extraction) and `commitImport(...)` with final summary (`X books, Y annotations`).
5. **Audiobook Attach & Storage (`category: 'audiobook'`):**
   - Track multi-file audio tag/chapter extraction and IndexedDB `audiobookFiles` persistence (which can involve tens/hundreds of MB of MP3/M4B files) so users see clear progress if they attach a large multi-track audiobook.
6. **Guardrails:**
   - Never break existing unit tests in those services — `BackgroundTaskService` is `providedIn: 'root'` and zero-config in TestBed.
   - Avoid double-registering nested tasks (e.g., when `LocalFolderSyncService` calls `DataPortabilityService` internally to build the `.ZIP` payload, pass an optional `suppressBackgroundTask?: boolean` flag so only 1 clean `"Sincronización con carpeta local"` task appears instead of 2 overlapping tasks!).

## Acceptance Criteria

1. Every listed pipeline creates a single, non-duplicated task in `BackgroundTaskService` with accurate category, progress, and terminal state.
2. Cancelling an enrichment job from `<app-background-tasks-panel>` stops `CoverEnrichmentService` cleanly.
3. Retrying a failed backup/folder-sync task re-invokes the operation cleanly.
4. Existing unit tests + new lifecycle unit tests pass with `npm run verify:quiet`.
