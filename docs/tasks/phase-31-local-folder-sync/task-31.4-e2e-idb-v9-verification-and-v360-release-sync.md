# Task 31.4 — E2E IDB v9 Alignment, Multi-Viewport Playwright E2E & `v3.5.1` Tier-2 Doc Sync

## Objective

Update existing Playwright E2E IndexedDB seed helpers to `v9`, add comprehensive multi-viewport Playwright E2E coverage for Phase 31 (both mocked File System Access API flow and unsupported-browser fallback), keep Pawlum at `v3.5.1` (no version bump), pass the full verification gate (`verify:quiet` + `test:e2e`), and complete Tier-2 documentation synchronization.

---

## Target Files & Line Pointers

- **Existing E2E IDB v8 → v9 Seed Updates** (every `indexedDB.open('bookstackDB', 8)` in `tests/e2e/` — verify with `grep -rn "indexedDB.open('bookstackDB', 8)" tests/e2e/`):
  - Update all occurrences from `8` to `9` (and ensure `settingsHandles` store creation where relevant if specs inspect all stores).
- **New:** `tests/e2e/phase-31-local-folder-sync.spec.ts`
  - **Scenario 1 (Supported Desktop Browser — Mocked `showDirectoryPicker`):**
    - Inject an in-page mock `window.showDirectoryPicker` returning a virtual `FileSystemDirectoryHandle` storing written files in `window.__mockFolderFiles`.
    - Seed 2 books in `bookstackDB` (v9), navigate to `/settings?tab=data`.
    - Link folder via `[data-testid="folder-sync-link-btn"]` → verify folder name & `'granted'` badge render.
    - Switch strategy to `'both'`, click `[data-testid="folder-sync-now-btn"]` → verify both `pawlum-backup.zip` and `pawlum-backup-YYYY-MM-DD.zip` are written to `window.__mockFolderFiles` and status banner + last-sync timestamp update.
    - Click `[data-testid="folder-sync-restore-btn"]` → verify `<app-import-workspace>` opens with the parsed backup preview showing the 2 books.
    - Unlink folder via `[data-testid="folder-sync-unlink-btn"]` → verify unlinked state returns.
  - **Scenario 2 (Unsupported Browser Fallback):**
    - `page.addInitScript(() => { delete (window as any).showDirectoryPicker; })` (or `Object.defineProperty(window, 'showDirectoryPicker', { value: undefined })`).
    - Navigate to `/settings?tab=data` → verify unsupported notice renders and `[data-testid="folder-sync-fallback-download-btn"]` is visible and clickable.
  - **Scenario 3 (Settings Search & Highlight):**
    - Search `"carpeta"` in `[data-testid="settings-search-input"]` → click result `local-folder-sync` → verify `[data-setting-id="local-folder-sync"]` is visible.
  - **Scenario 4 (Multi-Viewport Responsive Symmetry & Zero Overflow):**
    - Verify `scrollWidth <= clientWidth` across `320×667`, `375×812`, `412×915`, and `1280×800` on `/settings?tab=data` with the Local Folder Sync panel expanded.
- **Version Alignment:**
  - Keep `package.json` + `package-lock.json` at `3.5.1` (do **NOT** run `npm version`).
- **Tier-2 Documentation Sync (`AGENTS.md` Rule 3):**
  - `docs/tasks/phase-31-local-folder-sync/index.md` — mark all tasks `[x]` and status `Completed (v3.5.1)`.
  - `docs/TASKS.md` — move Phase 31 to `Completed Phases (Archive & Changelog)` with concise summary, clear `Active Phase`.
  - `docs/ROADMAP.md` — prune Phase 31 from Upcoming Phases and update the Mermaid flow (`P32` becomes the first upcoming node).
  - `CONTEXT.md` — update Persistence line (`IndexedDB v9`), ADR 5 (`settingsHandles` store), and Semantic Source Map (new folder sync model/utils/service/panel/i18n).
  - `README.md` & `README.es.md` — add Local Folder Auto-Backup Sync highlight and update version badge/references if shown.

---

## Verification Gate

1. Confirm Tasks 31.1–31.3 are `[x]` in `docs/tasks/phase-31-local-folder-sync/index.md`.
2. Run `npm run verify:quiet` (must pass `check` + `lint` + `format` + `test` + `build`).
3. Run `npm run test:e2e` (specifically verify `phase-31-local-folder-sync.spec.ts` and full suite pass; never run `test:perf` or `test:e2e:perf`).
4. Commit with Conventional Commit (`chore(release): complete phase 31 local folder sync for v3.5.1`).
