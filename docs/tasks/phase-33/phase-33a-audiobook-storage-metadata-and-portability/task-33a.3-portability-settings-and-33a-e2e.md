# Task 33A.3 — `.ZIP`/JSON Portability, `/settings` Governance, Phase 33A E2E & Tier-2 Sync

- **Phase:** 33A (Audiobook Storage, Metadata Extractor, Attach UI, Portability & Settings)
- **Status:** Completed (v3.6.0)
- **Recommended Model:** Gemini 4 Neon (Medium) — `.ZIP`/worker portability, `/settings` + Zod + i18n governance, Playwright E2E, and Phase 33A Tier-2 sync.

---

## Objective

Complete Phase 33A by wiring audiobook metadata & opt-in audio binaries into JSON/`.ZIP` backups, exposing all audiobook preferences in `/settings?tab=catalog` with full search indexing and `es`/`en` i18n parity, validating the entire Phase 33A storage/attach/settings flow with multi-viewport Playwright E2E tests, and syncing Tier-2 docs while keeping version locked at **`v3.6.0`**.

---

## Target Files & Line Pointers

- **Portability (JSON & `.ZIP`):**
  - `src/app/features/settings/utils/data-portability-export.utils.ts`, `data-portability-import.utils.ts`, `zip-backup-export.utils.ts`, `zip-backup-import.utils.ts`, `zip-backup-restore.utils.ts`, `zip-backup-integrity.utils.ts` —
    - Always export/import `audiobookMetadata` (chapters, playback position, bookmarks) in JSON and `.ZIP` backups.
    - Binary `audiobookFiles` in `.ZIP` backups are **opt-in (`includeAudiobooks: false` by default)** to avoid multi-GB accidental archives, with SHA-256 `integrity.json` coverage and Web Worker (`portability.worker.ts`) parity.
    - Ensure Local Folder Sync (`LocalFolderSyncService`) also defaults to `includeAudiobooks: false`.
- **`/settings` Governance (`AGENTS.md` Rule 11):**
  - `src/app/core/models/app-preferences.model.ts` (`L75-L184`) & `src/app/core/schemas/app-preferences.schema.ts` (`L45-L317`) & `src/app/core/services/app-preferences.service.ts` — Add persisted, Zod-bounded fields:
    - `audiobookDefaultSpeed: number` (`0.5`–`3.0`, default `1.0`)
    - `audiobookSkipBackwardSeconds: 10 | 15 | 30` (default `15`)
    - `audiobookSkipForwardSeconds: 10 | 15 | 30` (default `30`)
    - `audiobookAutoRewindSeconds: number` (`0`–`30`, default `5`)
    - `audiobookAutoLogSessions: boolean` (default `true`)
    - `audiobookSyncWithEbook: boolean` (default `true`)
  - `src/app/features/settings/components/` (Catalog / Reading tab) — Add symmetric Audiobook Playback & Sync settings card (`id`/`name` on all inputs, `<app-ui-select>` for skip intervals).
  - `src/app/features/settings/models/settings-navigation-search-entries-core.ts` — Register bilingual search keywords (`audiobook`, `audiolibro`, `sleep timer`, `playback speed`, `media session`, etc.).
  - `src/app/core/i18n/` — Complete `es` and lazy `*.en.i18n.ts` parity.
- **Playwright E2E (`tests/e2e/phase-33a-audiobook-storage-and-portability.spec.ts`):**
  - Generate a tiny valid synthetic `.wav` buffer in-memory (no large binary committed) to test:
    1. Attaching a single-file and a multi-track audiobook via `<app-audiobook-attach-modal>` + track reordering + quota display + Headphones catalog badge.
    2. Verifying `BookDetailModal` & `BookEditModal` symmetric mobile buttons down to `320px` with `0px` horizontal overflow.
    3. Verifying `/settings?tab=catalog` audiobook preferences persistence & search discoverability.
    4. Verifying `/settings?tab=data` Storage Quota breakdown, **"Delete audio files only"** action, and `.ZIP` export option (`includeAudiobooks` off by default).
    5. Asserting zero console errors, zero uncaught page errors, and zero CSP violations across `320px`, `375px`, `412px`, and `1280px`.
- **Tier-2 Doc Sync (Phase 33A):**
  - `docs/tasks/phase-33/phase-33a-audiobook-storage-metadata-and-portability/index.md` — Mark all tasks `[x]` and status `Completed (v3.6.0)`.
  - `docs/TASKS.md` — Move Phase 33A to `Completed Phases` under `v3.6.0` and promote **Phase 33B** to `Active Phase`.
  - `CONTEXT.md` — Update IndexedDB `v9` → `v10`, store list (`audiobookFiles`, `audiobookMetadata`), and new services/schemas.

---

## Requirements & Invariants

1. **Safe Backup Defaults:** Quick `.ZIP` and Local Folder Sync backups MUST default to `includeAudiobooks: false` while preserving lightweight `audiobookMetadata`.
2. **Rule 11 Compliance:** Every new preference is Zod-validated, exposed in `/settings`, searchable via `SETTINGS_SEARCH_ENTRIES`, and translated in both `es` and lazy `en`.
3. **Version Lock:** Keep `package.json` and `package-lock.json` at **`3.6.0`** (Phase 32 + 33A + 33B share `v3.6.0`).

---

## Verification

- Unit tests: `app-preferences.schema.spec.ts`, `zip-backup.utils.spec.ts`.
- Full gates: `npm run verify:quiet` AND `npm run test:e2e`.
