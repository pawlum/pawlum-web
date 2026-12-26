# Phase 35B: Full Pipeline Integration & Backgroundable Format Converter

- **Status:** Completed (`v3.6.0` shared release — no version bump in `package.json` / `package-lock.json`)
- **Branch:** `feat/phase-35b-background-pipelines-and-converter`
- **Target Version:** `3.6.0` (locked; followed by a dedicated post-Phase 35 Performance & Hardening Sweep before public `v3.6.0` release on `main`)

---

## 1. Objective

Wire every heavy Local-First pipeline in Pawlum into `BackgroundTaskService` (built in Phase 35A) so users get live non-blocking progress, cancellation, retry, and actionable results across the entire app:

1. **Backgroundable Format Converter:** Add **"Minimize / Continue in background"** to `<app-ebook-converter-modal>` so users can close the modal while `ebook-converter.worker.ts` continues running, and expose **Download** + **Replace linked eBook** actions directly from the completed notification in `<app-background-tasks-panel>` (with safe Blob/memory cleanup on dismiss). Also wire `<app-ebook-converter-panel>` in `/settings?tab=data`.
2. **All Heavy Local-First Pipelines:**
   - **Data Portability (`.ZIP`/encrypted export & import, JSON/CSV import):** Live progress & error/retry reporting via `DataPortabilityService`.
   - **Local Folder Sync:** Manual & automatic `.ZIP` snapshot writes via `LocalFolderSyncService` with Retry on transient failure.
   - **Metadata & Cover Enrichment:** Batch ISBN/strict/integral enrichment (`CoverEnrichmentService`) & idle auto-sync (`MetadataAutoSyncService`) with live `X/Y` progress and **Cancel** support.
   - **eReader Import (Kobo SQLite WASM / KOReader):** Parsing & commit progress via `EreaderImportService`.
   - **Audiobook Attach & Processing:** Multi-file metadata extraction & IndexedDB storage via `AudiobookAttachModalComponent` / `AudiobookStorageService`.
3. **End-to-End Verification & Tier-2 Docs Closeout:** Multi-viewport Playwright E2E covering minimized background conversion, `.ZIP` backup progress, cancellation, error/retry, and full Tier-2 documentation sync (`TASKS.md`, `ROADMAP.md`, `CONTEXT.md`, `DESIGN_SYSTEM.md`, `README.md`, `README.es.md`).

---

## 2. Atomic Tasks

- [x] **[Task 35B.1: Backgroundable eBook Converter & Direct Result Actions](task-35b.1-backgroundable-ebook-converter-and-result-actions.md)**
- [x] **[Task 35B.2: Backups, Folder Sync, Enrichment, eReader & Audiobook Pipeline Wiring](task-35b.2-backups-folder-sync-enrichment-ereader-and-audiobooks.md)**
- [x] **[Task 35B.3: Phase 35B Multi-Viewport E2E Verification & Tier-2 Closeout](task-35b.3-e2e-verification-and-tier2-closeout.md)**
