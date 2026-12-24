# Phase 31: Local Folder Auto-Backup Sync (File System Access API)

- **Status:** Planned (`v3.5.1` — Ready for Execution)
- **Version Target:** `3.5.1` (keep `package.json` + `package-lock.json` at `3.5.1`; do **NOT** bump version)
- **Branch:** `feat/phase-31-local-folder-sync` (from `develop`)
- **Goal:** Enable zero-cloud, 100% Local-First 1-click and periodic `.ZIP` backup synchronization directly into a user-selected local folder (e.g., Dropbox, Nextcloud, Syncthing, iCloud Drive, or Google Drive Desktop) using the browser's **File System Access API** (`window.showDirectoryPicker()`), with optional dated snapshot rotation, optional eBook inclusion, optional AES-GCM encryption, direct restore into the Import Workspace, and graceful `.ZIP` download fallback on unsupported browsers.

---

## Locked Design Decisions (Post-`/grill-me`)

1. **File Naming & Rotation Strategy (`folderSyncFileStrategy`):**
   - Support 3 configurable modes persisted in `AppPreferencesService`:
     - **`rolling`** _(default)_: Atomic in-place overwrite of `pawlum-backup.zip` (or `pawlum-backup.enc.json` when encrypted) — ideal for cloud-synced folders (Dropbox, Nextcloud, Syncthing) that handle version history natively.
     - **`dated`**: Daily dated snapshots `pawlum-backup-YYYY-MM-DD.zip` (or `.enc.json`) with automatic rotation pruning oldest Pawlum dated snapshots beyond `folderSyncMaxSnapshots` (clamped `2..30`, default `5`). Never delete or modify unrelated user files in the folder.
     - **`both`**: Writes both the rolling file and a dated snapshot, applying rotation strictly to dated snapshots.
2. **Sync Triggers & Permission Lifecycle (`folderSyncFrequency`):**
   - Always provide a 1-click **"Sync now"** button.
   - Configurable periodic frequency (`'off' | 'daily' | 'weekly'`, default `'off'`) evaluated on browser idle (`requestIdleCallback` + `setTimeout` fallback) after app startup:
     - If due, unencrypted, and `queryPermission({ mode: 'readwrite' }) === 'granted'`, execute a quiet background sync automatically.
     - If due but permission is `'prompt'` (browsers commonly require a user gesture after restart) or encryption requires a passphrase, do **not** trigger unsolicited OS dialogs; instead expose a 1-click **"Reauthorize & sync"** / **"Sync due"** prompt in the panel.
3. **Backup Content & Zero-Plaintext Encryption:**
   - Toggle **"Include eBooks"** (`folderSyncIncludeEbooks`, default `false` for fast syncs).
   - Toggle **"Encrypt backups (AES-GCM)"** (`folderSyncEncryptBackups`, default `false`). When enabled, prompt for the passphrase on each sync and pass it directly to `DataPortabilityService.exportEncryptedZipBackup()` (PBKDF2-SHA256 `>= 600_000` + AES-GCM AAD). **Never** store the passphrase in `localStorage`, `sessionStorage`, or IndexedDB.
   - Works 100% in `offlineMode` (strictly local disk I/O, zero network calls).
4. **UI Placement, Direct Restore & Graceful Fallback:**
   - Dedicated `<app-local-folder-sync-panel>` embedded inside `DataPortabilitySectionComponent` in `/settings?tab=data` (`data-setting-id="local-folder-sync"`), indexed in `SETTINGS_SEARCH_ENTRIES_DATA`.
   - Includes **Link / Change / Unlink folder**, live permission badge, last sync timestamp, **Sync now**, and **Restore from folder** (reads the newest Pawlum backup `.zip` or `.enc.json` from the linked directory and feeds it directly into `BackupImportPanelComponent.loadExternalFile()` so the existing `<app-import-workspace>` handles validation, decryption prompt, and merge/replace preview).
   - On browsers without `window.showDirectoryPicker` (Firefox, Safari, mobile browsers), render a concise informative card with a 1-click **"Download .ZIP backup now"** fallback button.
5. **IndexedDB v9 Persistence & Factory Reset:**
   - Bump `bookstackDB` from `v8` to `v9` adding the `settingsHandles` object store (`keyPath: 'id'`), storing the `FileSystemDirectoryHandle` under key `'backup-directory'` (never included in exported backups, and always cleared in `executeFactoryReset()`).
   - Update all existing Playwright E2E IndexedDB seed helpers from `v8` to `v9`.

---

## Atomic Tasks

- [x] **[Task 31.1 — IndexedDB v9 `settingsHandles` Store, Preferences Schema & File System Access Utilities](./task-31.1-idb-v9-handles-preferences-and-utils.md)**
- [x] **[Task 31.2 — `LocalFolderSyncService` Engine: Link, Permissions, Atomic Write, Rotation, Restore & Idle Auto-Sync](./task-31.2-local-folder-sync-service-and-auto-sync.md)**
- [ ] **[Task 31.3 — Local Folder Sync Panel UI, Restore-to-Workspace Handoff, i18n (`es`/`en`) & Settings Search](./task-31.3-folder-sync-panel-ui-restore-and-i18n.md)**
- [ ] **[Task 31.4 — E2E IDB v9 Alignment, Multi-Viewport Playwright E2E & `v3.5.1` Tier-2 Doc Sync](./task-31.4-e2e-idb-v9-verification-and-v360-release-sync.md)**
